import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Pause, Play, RotateCcw } from 'lucide-react';
import type { ClothModelSpec } from '../data/catalog';

interface ModelShowcaseSectionProps {
  models: ClothModelSpec[];
}

/**
 * Exact projective sizing constants:
 * Camera FOV = 34 deg, Distance = 4.6 -> visible world height = 2.813 units.
 * Canvas container is locked to 1.18x the blue circle's square diameter,
 * so the blue circle covers 2.813 / 1.18 = 2.384 world units across.
 * Fitting each garment's max dimension to 1.84 units (~77% of circle)
 * centers every tee, polo, and hoodie with a balanced blue halo on all devices.
 */
const CAMERA_FOV = 34;
const CAMERA_DISTANCE = 4.6;
const TARGET_MODEL_SIZE = 1.84;

/**
 * Normalizes a loaded GLB scene so its world-space bounding box center sits
 * strictly at (0, 0, 0) regardless of export unit scale (mm, cm, m) or pivot offset.
 */
function normalizeModel(scene: THREE.Group, targetSize = TARGET_MODEL_SIZE): THREE.Group {
  // 1. Apply material tweaks for realistic double-sided cloth rendering
  scene.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if (!m) return;
        const std = m as THREE.MeshStandardMaterial;
        std.side = THREE.DoubleSide;
        if (typeof std.roughness === 'number' && std.roughness < 0.25) {
          std.roughness = 0.65;
        }
        std.envMapIntensity = 0.88;
      });
    }
  });

  // 2. Measure raw world-space bounds inside an identity parent
  const centerGroup = new THREE.Group();
  centerGroup.add(scene);
  centerGroup.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(centerGroup);
  const rawCenter = new THREE.Vector3();
  const rawSize = new THREE.Vector3();
  rawBox.getCenter(rawCenter);
  rawBox.getSize(rawSize);

  // Shift scene BEFORE scaling so its center lands dead-on (0, 0, 0)
  scene.position.x -= rawCenter.x;
  scene.position.y -= rawCenter.y;
  scene.position.z -= rawCenter.z;

  // 3. Wrap inside a scale group so uniform scaling happens symmetrically about (0, 0, 0)
  const scaleGroup = new THREE.Group();
  scaleGroup.add(centerGroup);
  scaleGroup.updateMatrixWorld(true);

  const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.001);
  const scale = targetSize / maxDim;
  scaleGroup.scale.setScalar(scale);
  scaleGroup.updateMatrixWorld(true);

  // 4. Residual recenter pass to eliminate any floating-point drift from nested matrices
  const finalBox = new THREE.Box3().setFromObject(scaleGroup);
  const finalCenter = new THREE.Vector3();
  finalBox.getCenter(finalCenter);
  scaleGroup.position.sub(finalCenter);

  const wrapper = new THREE.Group();
  wrapper.add(scaleGroup);
  return wrapper;
}

export function ModelShowcaseSection({ models }: ModelShowcaseSectionProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [activeIndex, setActiveIndex] = useState(1); // Start on Azure Polo (fast crisp load)
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [autoRotate, setAutoRotate] = useState(true);

  const activeModel = models[activeIndex];

  const modelCacheRef = useRef<Map<string, THREE.Group>>(new Map());
  const holderRef = useRef<THREE.Group | null>(null);
  const currentObjectRef = useRef<THREE.Group | null>(null);
  const autoRotateRef = useRef(autoRotate);
  const animPhaseRef = useRef<'idle' | 'zoomOutExit' | 'zoomInEnter'>('zoomInEnter');
  const scaleRef = useRef(1.38);
  const targetScaleRef = useRef(1.0);
  const rotOffsetRef = useRef(0);
  const inViewRef = useRef(false);
  const pendingModelRef = useRef<ClothModelSpec | null>(null);
  const switchTimerRef = useRef<number | null>(null);
  const loaderRef = useRef<GLTFLoader | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const resetReqRef = useRef(false);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  // Smooth IntersectionObserver scroll-triggered zoom-out entrance inside the blue circle
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            if (!inViewRef.current) {
              inViewRef.current = true;
              scaleRef.current = 1.42;
              targetScaleRef.current = 1.0;
              rotOffsetRef.current = -0.45;
              animPhaseRef.current = 'zoomInEnter';
            }
          } else {
            inViewRef.current = false;
          }
        });
      },
      { threshold: 0.2 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const loadAndDisplayModel = (spec: ClothModelSpec, isInitial = false) => {
    const holder = holderRef.current;
    const loader = loaderRef.current;
    if (!holder || !loader) return;

    const swapNow = (group: THREE.Group) => {
      if (currentObjectRef.current) {
        holder.remove(currentObjectRef.current);
      }
      const instance = group.clone(true);
      holder.add(instance);
      currentObjectRef.current = instance;
      setLoading(false);
      setLoadError(null);

      // Smooth zoom-out settle into the exact center of the blue circle
      scaleRef.current = isInitial && !inViewRef.current ? 1.42 : 1.28;
      targetScaleRef.current = 1.0;
      rotOffsetRef.current = 0.36;
      animPhaseRef.current = 'zoomInEnter';
    };

    const cached = modelCacheRef.current.get(spec.id);
    if (cached) {
      swapNow(cached);
      return;
    }

    setLoading(true);
    setLoadError(null);
    loader.load(
      spec.modelUrl,
      (gltf) => {
        const normalized = normalizeModel(gltf.scene, TARGET_MODEL_SIZE);
        modelCacheRef.current.set(spec.id, normalized);
        if (pendingModelRef.current?.id === spec.id || isInitial) {
          swapNow(normalized);
        }
      },
      undefined,
      () => {
        if (pendingModelRef.current?.id === spec.id || isInitial) {
          setLoading(false);
          setLoadError(`Could not load ${spec.name}`);
        }
      }
    );
  };

  const handleSelectModel = (idx: number) => {
    if (idx === activeIndex) return;
    const nextSpec = models[idx];
    setActiveIndex(idx);
    pendingModelRef.current = nextSpec;

    if (switchTimerRef.current !== null) {
      window.clearTimeout(switchTimerRef.current);
    }

    // Smooth zoom-out exit before swapping garment
    animPhaseRef.current = 'zoomOutExit';
    targetScaleRef.current = 0.35;

    switchTimerRef.current = window.setTimeout(() => {
      switchTimerRef.current = null;
      if (pendingModelRef.current?.id === nextSpec.id) {
        loadAndDisplayModel(nextSpec, false);
      }
    }, 240);
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setLoadError('WebGL unavailable on this device');
      setLoading(false);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);

    const initW = Math.max(container.clientWidth, 1);
    const initH = Math.max(container.clientHeight, 1);
    renderer.setSize(initW, initH);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'pan-y';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Camera aimed strictly at world origin (0, 0, 0) so canvas center === blue circle center
    const camera = new THREE.PerspectiveCamera(CAMERA_FOV, initW / initH, 0.1, 100);
    camera.position.set(0, 0, CAMERA_DISTANCE);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.78;
    pmrem.dispose();

    // Clean bright studio lighting harmonized with the white-pink backdrop and blue circle
    const hemi = new THREE.HemisphereLight('#fff5f9', '#bfdbfe', 1.05);
    scene.add(hemi);

    const key = new THREE.DirectionalLight('#ffffff', 1.7);
    key.position.set(3.2, 4.2, 4.5);
    scene.add(key);

    const fill = new THREE.DirectionalLight('#fce7f3', 0.9);
    fill.position.set(-4.0, 1.5, 2.8);
    scene.add(fill);

    const rim = new THREE.DirectionalLight('#93c5fd', 1.35);
    rim.position.set(0.0, 2.8, -4.5);
    scene.add(rim);

    const holder = new THREE.Group();
    scene.add(holder);
    holderRef.current = holder;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 0);
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.rotateSpeed = 0.75;
    controls.minPolarAngle = Math.PI * 0.18;
    controls.maxPolarAngle = Math.PI * 0.82;
    controls.update();
    controlsRef.current = controls;

    const loader = new GLTFLoader();
    loaderRef.current = loader;

    pendingModelRef.current = models[activeIndex];
    loadAndDisplayModel(models[activeIndex], true);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(entry.contentRect.width, 1);
      const h = Math.max(entry.contentRect.height, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      const dampRate = animPhaseRef.current === 'zoomOutExit' ? 10.0 : 5.4;
      scaleRef.current = THREE.MathUtils.damp(scaleRef.current, targetScaleRef.current, dampRate, dt);
      rotOffsetRef.current = THREE.MathUtils.damp(rotOffsetRef.current, 0, 5.2, dt);

      holder.scale.setScalar(Math.max(scaleRef.current, 0.01));
      // Gentle micro-float keeps garments poised dead-center inside the blue circle
      holder.position.y = Math.sin(elapsed * 1.4) * 0.032;

      if (autoRotateRef.current) {
        holder.rotation.y += dt * 0.42;
      }
      if (Math.abs(rotOffsetRef.current) > 0.002) {
        holder.rotation.y += rotOffsetRef.current * dt * 4.5;
      }

      if (resetReqRef.current) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, 0, 7, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, 0, 7, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, CAMERA_DISTANCE, 7, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, 0, 7, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, 0, 7, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, 0, 7, dt);
        if (
          Math.abs(camera.position.z - CAMERA_DISTANCE) < 0.02 &&
          Math.abs(camera.position.x) < 0.02 &&
          Math.abs(camera.position.y) < 0.02
        ) {
          resetReqRef.current = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    tick();

    return () => {
      disposed = true;
      if (switchTimerRef.current !== null) {
        window.clearTimeout(switchTimerRef.current);
      }
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      modelCacheRef.current.clear();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleResetView = () => {
    resetReqRef.current = true;
    setAutoRotate(false);
    if (holderRef.current) {
      holderRef.current.rotation.set(0, 0, 0);
    }
  };

  return (
    <section
      ref={sectionRef}
      id="models-3d"
      className="relative flex min-h-[100svh] w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-[#fff7fb] via-[#ffffff] to-[#fce7f3] px-5 py-20 text-[#18181b] sm:px-8 lg:px-12"
      aria-label="How our products look — Interactive 3D showcase"
    >
      {/* Subtle pink atmospheric studio accents */}
      <div
        className="pointer-events-none absolute -left-32 top-16 h-[380px] w-[380px] rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(244,114,182,0.22) 0%, rgba(252,231,243,0.12) 55%, rgba(255,255,255,0) 78%)',
        }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -right-28 bottom-12 h-[420px] w-[420px] rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(236,72,153,0.20) 0%, rgba(251,207,232,0.14) 52%, rgba(255,255,255,0) 76%)',
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto flex w-full max-w-[1440px] flex-col items-center">
        {/* Section header text positioned on the left side */}
        <div className="mb-6 w-full self-start text-left sm:mb-8">
          <h2 className="font-display text-[clamp(2rem,4vw,3.5rem)] font-extrabold leading-[0.98] tracking-[-0.03em] text-[#18181b] [text-wrap:balance]">
            How our{' '}
            <span className="bg-gradient-to-r from-[#ec4899] to-[#db2777] bg-clip-text text-transparent">
              products look
            </span>
          </h2>
        </div>

        {/* Centered Blue Circle Stage + Right-Side Liquid Glass Model Switcher */}
        <div className="relative flex w-full flex-col items-center justify-center lg:flex-row">
          {/* Concentric Stage: Square WebGL Canvas locked exactly 1.18x over the Blue Circle */}
          <div className="relative flex items-center justify-center">
            {/* Soft blue ambient glow behind circle */}
            <div
              className="pointer-events-none absolute h-[min(92vw,370px)] w-[min(92vw,370px)] rounded-full blur-3xl sm:h-[470px] sm:w-[470px] lg:h-[520px] lg:w-[520px]"
              style={{
                background:
                  'radial-gradient(circle, rgba(59,130,246,0.34) 0%, rgba(147,197,253,0.22) 52%, rgba(255,255,255,0) 76%)',
              }}
              aria-hidden="true"
            />

            {/* Sculpted Blue Circle centered strictly behind the 3D garment */}
            <div
              className="pointer-events-none absolute h-[min(80vw,310px)] w-[min(80vw,310px)] rounded-full sm:h-[400px] sm:w-[400px] lg:h-[440px] lg:w-[440px]"
              style={{
                background:
                  'radial-gradient(circle at 32% 28%, #93c5fd 0%, #3b82f6 50%, #1d4ed8 100%)',
                boxShadow:
                  '0 32px 76px -22px rgba(37,99,235,0.44), inset 0 2px 26px rgba(255,255,255,0.52)',
              }}
              aria-hidden="true"
            />

            {/* Square WebGL 3D Canvas (exact 1.18x concentric ratio with the blue circle, zero backdrop-filter) */}
            <div
              ref={mountRef}
              className="relative z-10 h-[min(94vw,366px)] w-[min(94vw,366px)] cursor-grab active:cursor-grabbing sm:h-[472px] sm:w-[472px] lg:h-[520px] lg:w-[520px]"
              aria-label={`Interactive 3D view of ${activeModel.name}`}
            />

            {loading && (
              <div className="pointer-events-none absolute z-20 flex flex-col items-center gap-2">
                <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-white drop-shadow-sm">
                  Loading {activeModel.name}
                </span>
              </div>
            )}

            {loadError && !loading && (
              <div className="absolute z-20 rounded-2xl bg-[#18181b]/85 px-5 py-3 text-xs font-semibold text-white">
                {loadError}
              </div>
            )}
          </div>

          {/* RIGHT SIDE: Animated Blueish Liquid Glass Cloth Name Buttons */}
          <div className="z-20 mt-6 flex w-full max-w-[340px] flex-wrap items-center justify-center gap-2.5 lg:absolute lg:right-0 lg:top-1/2 lg:mt-0 lg:w-[216px] lg:-translate-y-1/2 lg:flex-col lg:items-stretch xl:w-[244px]">
            {models.map((model, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={model.id}
                  type="button"
                  onClick={() => handleSelectModel(idx)}
                  aria-pressed={isActive}
                  className={`group glass-btn flex h-11 items-center justify-between gap-3 rounded-2xl px-4 text-left text-[11px] font-bold uppercase tracking-[0.12em] whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8] sm:h-12 sm:px-5 sm:text-xs lg:w-full ${
                    isActive
                      ? 'glass-btn-blue-liquid-active'
                      : 'glass-btn-blue-liquid'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`blue-liquid-dot shrink-0 ${
                        isActive ? 'blue-liquid-dot-active' : 'group-hover:scale-125'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{model.name}</span>
                  </span>
                  <span
                    className={`hidden text-[11px] font-semibold tabular-nums transition-transform duration-300 group-hover:translate-x-0.5 lg:inline ${
                      isActive ? 'text-sky-100' : 'text-[#1d4ed8]/70'
                    }`}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Discreet blueish liquid glass rotate / reset controls below the circle */}
        <div className="z-20 mt-4 flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setAutoRotate((r) => !r)}
            className="group glass-btn glass-btn-blue-liquid inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-[11px] font-bold uppercase tracking-[0.12em] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8]"
          >
            {autoRotate ? (
              <Pause className="h-3.5 w-3.5 group-hover:scale-110" />
            ) : (
              <Play className="h-3.5 w-3.5 group-hover:translate-x-0.5 group-hover:scale-110" />
            )}
            <span>{autoRotate ? 'Pause' : 'Rotate'}</span>
          </button>
          <button
            type="button"
            onClick={handleResetView}
            className="group glass-btn glass-btn-blue-liquid flex h-9 w-9 items-center justify-center rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8]"
            aria-label="Reset 3D view"
          >
            <RotateCcw className="h-3.5 w-3.5 group-hover:-rotate-180" />
          </button>
        </div>
      </div>
    </section>
  );
}
