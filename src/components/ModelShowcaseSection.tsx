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
  const canvasVisibleRef = useRef(true);
  const wakeRenderRef = useRef<(() => void) | null>(null);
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

    const visibilityObserver = new IntersectionObserver(
      (entries) => {
        const isVisible = entries.some((entry) => entry.isIntersecting);
        canvasVisibleRef.current = isVisible;
        if (isVisible) wakeRenderRef.current?.();
      },
      { threshold: 0.01, rootMargin: '140px 0px' }
    );
    visibilityObserver.observe(el);

    return () => {
      observer.disconnect();
      visibilityObserver.disconnect();
    };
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
    const maxDpr = window.innerWidth < 768 ? 1.5 : 1.75;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, maxDpr));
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

    let running = false;

    function tick() {
      if (disposed) {
        running = false;
        return;
      }
      if (!canvasVisibleRef.current || document.hidden) {
        running = false;
        return;
      }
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

    const wakeRender = () => {
      if (disposed || running || !canvasVisibleRef.current || document.hidden) return;
      running = true;
      lastTime = performance.now();
      tick();
    };
    wakeRenderRef.current = wakeRender;

    const onVisibilityChange = () => {
      if (!document.hidden && canvasVisibleRef.current) {
        wakeRender();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    // Render one initial frame immediately so model is warm, then run loop while visible
    wakeRender();

    return () => {
      disposed = true;
      running = false;
      wakeRenderRef.current = null;
      document.removeEventListener('visibilitychange', onVisibilityChange);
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
      className="relative flex min-h-[100svh] w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-[#f3d4e3] via-[#ebc2d6] to-[#e2aec8] px-4 pt-28 pb-24 text-[#18181b] sm:px-10 sm:pt-36 sm:pb-32 lg:px-16 lg:pt-44 lg:pb-36"
      aria-label="See How Our Products Look. — Interactive 3D showcase"
    >
      {/* Twin vertical blue corner framing lines — Left side */}
      <div
        className="pointer-events-none absolute left-2.5 top-1/2 h-[84%] w-[2px] -translate-y-1/2 rounded-full bg-gradient-to-b from-[#60a5fa]/30 via-[#2563eb] to-[#60a5fa]/30 shadow-[0_0_12px_rgba(37,99,235,0.38)] sm:left-4 sm:w-[2.5px] lg:left-5"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute left-5 top-1/2 h-[54%] w-[2px] -translate-y-1/2 rounded-full bg-gradient-to-b from-[#93c5fd]/24 via-[#3b82f6] to-[#93c5fd]/24 shadow-[0_0_10px_rgba(59,130,246,0.32)] sm:left-7 lg:left-9"
        aria-hidden="true"
      />

      {/* Twin vertical blue corner framing lines — Right side */}
      <div
        className="pointer-events-none absolute right-2.5 top-1/2 h-[84%] w-[2px] -translate-y-1/2 rounded-full bg-gradient-to-b from-[#60a5fa]/30 via-[#2563eb] to-[#60a5fa]/30 shadow-[0_0_12px_rgba(37,99,235,0.38)] sm:right-4 sm:w-[2.5px] lg:right-5"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute right-5 top-1/2 h-[54%] w-[2px] -translate-y-1/2 rounded-full bg-gradient-to-b from-[#93c5fd]/24 via-[#3b82f6] to-[#93c5fd]/24 shadow-[0_0_10px_rgba(59,130,246,0.32)] sm:right-7 lg:right-9"
        aria-hidden="true"
      />

      {/* Soft deeper rose atmospheric studio accents (scroll-parallax depth) */}
      <div
        data-parallax="0.6"
        className="pointer-events-none absolute -left-32 top-16 h-[460px] w-[460px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(219,39,119,0.20) 0%, rgba(236,72,153,0.11) 42%, rgba(235,194,214,0.03) 64%, rgba(235,194,214,0) 76%)',
        }}
        aria-hidden="true"
      />
      <div
        data-parallax="-0.5"
        className="pointer-events-none absolute -right-28 bottom-12 h-[480px] w-[480px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(190,24,93,0.18) 0%, rgba(244,114,182,0.13) 40%, rgba(226,174,200,0.04) 64%, rgba(226,174,200,0) 76%)',
        }}
        aria-hidden="true"
      />

      {/* Dreamy white cloud bank — Top edge */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-[2] h-24 overflow-hidden sm:h-32 lg:h-40"
        aria-hidden="true"
      >
        <div
          className="absolute inset-x-0 top-0 h-20 sm:h-28"
          style={{
            background:
              'linear-gradient(180deg, rgba(255,255,255,0.92) 0%, rgba(255,255,255,0.48) 52%, rgba(255,255,255,0) 100%)',
          }}
        />
        <svg
          viewBox="0 0 1440 200"
          preserveAspectRatio="none"
          className="absolute inset-x-0 top-0 h-full w-full"
          fill="none"
        >
          {/* Back translucent cloud puffs */}
          <path
            d="M0 0H1440V84C1378 122 1308 136 1236 116C1162 152 1068 158 996 124C914 166 802 162 722 128C632 170 510 166 426 126C338 164 222 160 144 122C88 138 36 126 0 100V0Z"
            fill="rgba(255,255,255,0.52)"
          />
          {/* Foreground crisp white cloud silhouette */}
          <path
            d="M0 0H1440V52C1394 88 1318 96 1262 72C1196 112 1094 114 1028 78C952 118 836 122 764 82C680 124 556 122 478 80C392 120 276 118 196 76C124 108 54 102 0 70V0Z"
            fill="rgba(255,255,255,0.9)"
          />
        </svg>
        <div
          className="absolute inset-x-0 -top-4 h-20 sm:h-24"
          style={{
            background:
              'radial-gradient(ellipse 38% 100% at 22% 24%, rgba(255,255,255,0.72) 0%, rgba(255,255,255,0.34) 42%, rgba(255,255,255,0) 74%), radial-gradient(ellipse 42% 100% at 54% 20%, rgba(255,255,255,0.68) 0%, rgba(255,255,255,0.3) 44%, rgba(255,255,255,0) 74%), radial-gradient(ellipse 35% 100% at 84% 28%, rgba(255,255,255,0.7) 0%, rgba(255,255,255,0.32) 42%, rgba(255,255,255,0) 74%)',
          }}
        />
      </div>

      {/* Dreamy white cloud bank — Bottom edge */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] h-24 overflow-hidden sm:h-32 lg:h-40"
        aria-hidden="true"
      >
        <div
          className="absolute inset-x-0 bottom-0 h-20 sm:h-28"
          style={{
            background:
              'linear-gradient(0deg, rgba(255,255,255,0.94) 0%, rgba(255,255,255,0.5) 54%, rgba(255,255,255,0) 100%)',
          }}
        />
        <svg
          viewBox="0 0 1440 200"
          preserveAspectRatio="none"
          className="absolute inset-x-0 bottom-0 h-full w-full"
          fill="none"
        >
          {/* Back translucent cloud puffs */}
          <path
            d="M0 200H1440V116C1366 78 1282 70 1208 98C1124 52 1018 46 936 86C846 38 728 38 642 82C554 36 434 38 352 84C268 48 164 56 92 98C52 82 22 92 0 114V200Z"
            fill="rgba(255,255,255,0.54)"
          />
          {/* Foreground crisp white cloud silhouette */}
          <path
            d="M0 200H1440V144C1388 110 1316 104 1254 128C1182 88 1076 86 1004 122C924 78 814 76 738 118C654 74 536 78 456 120C368 82 252 86 174 124C108 94 46 100 0 130V200Z"
            fill="rgba(255,255,255,0.92)"
          />
        </svg>
        <div
          className="absolute inset-x-0 -bottom-4 h-20 sm:h-24"
          style={{
            background:
              'radial-gradient(ellipse 40% 100% at 18% 76%, rgba(255,255,255,0.75) 0%, rgba(255,255,255,0.36) 42%, rgba(255,255,255,0) 74%), radial-gradient(ellipse 44% 100% at 50% 82%, rgba(255,255,255,0.72) 0%, rgba(255,255,255,0.34) 44%, rgba(255,255,255,0) 74%), radial-gradient(ellipse 38% 100% at 82% 72%, rgba(255,255,255,0.74) 0%, rgba(255,255,255,0.35) 42%, rgba(255,255,255,0) 74%)',
          }}
        />
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-[1440px] flex-col items-center">
        {/* Section header text positioned on the left side with stylish Fraunces font & animated blue glow */}
        <div data-lusion-reveal className="mb-5 w-full self-start text-left sm:mb-8">
          <h2 className="showcase-glow-heading font-showcase inline-block text-[clamp(1.85rem,6.4vw,3.75rem)] font-bold italic leading-[1.08] tracking-[-0.02em] [text-wrap:balance]">
            See How Our Products Look.
          </h2>
        </div>

        {/* Centered Blue Circle Stage + Right-Side Liquid Glass Model Switcher */}
        <div data-lusion-reveal="scale" data-reveal-delay="120" className="relative flex w-full flex-col items-center justify-center lg:flex-row">
          {/* Concentric Stage: Square WebGL Canvas locked exactly 1.18x over the Blue Circle */}
          <div className="relative flex items-center justify-center">
            {/* Soft blue ambient glow behind circle */}
            <div
              className="pointer-events-none absolute h-[min(86vw,340px)] w-[min(86vw,340px)] rounded-full sm:h-[520px] sm:w-[520px] lg:h-[570px] lg:w-[570px]"
              style={{
                background:
                  'radial-gradient(circle, rgba(59,130,246,0.32) 0%, rgba(147,197,253,0.20) 44%, rgba(147,197,253,0.06) 64%, rgba(255,255,255,0) 76%)',
              }}
              aria-hidden="true"
            />

            {/* Sculpted Blue Circle centered strictly behind the 3D garment */}
            <div
              className="pointer-events-none absolute h-[min(68vw,270px)] w-[min(68vw,270px)] rounded-full sm:h-[400px] sm:w-[400px] lg:h-[440px] lg:w-[440px]"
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
              className="relative z-10 h-[min(80vw,318px)] w-[min(80vw,318px)] cursor-grab active:cursor-grabbing sm:h-[472px] sm:w-[472px] lg:h-[520px] lg:w-[520px]"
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

          {/* RIGHT SIDE: Staggered Vertical Orbital Liquid-Glass Circle Switcher (O / offset O / O / offset O / O) */}
          <div className="relative z-20 mt-8 flex flex-col items-center lg:absolute lg:right-4 lg:top-1/2 lg:mt-0 lg:-translate-y-1/2 xl:right-8">
            {/* Desktop staggered constellation */}
            <div className="relative hidden lg:flex lg:w-[290px] lg:flex-col lg:gap-4 xl:w-[320px]">
              {/* Flowing serpentine connector SVG strictly centered behind the 5 alternating circles */}
              <svg
                className="pointer-events-none absolute right-0 top-0 h-full w-[144px] xl:w-[152px]"
                viewBox="0 0 144 434"
                fill="none"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="kenoOrbSpineGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#93c5fd" stopOpacity="0.22" />
                    <stop offset="28%" stopColor="#3b82f6" stopOpacity="0.58" />
                    <stop offset="52%" stopColor="#ec4899" stopOpacity="0.52" />
                    <stop offset="76%" stopColor="#38bdf8" stopOpacity="0.58" />
                    <stop offset="100%" stopColor="#93c5fd" stopOpacity="0.22" />
                  </linearGradient>
                </defs>
                <path
                  d="M 41 37 C 76 62, 108 86, 107 127 C 106 168, 41 178, 41 217 C 41 256, 107 266, 107 307 C 107 348, 72 370, 41 397"
                  stroke="url(#kenoOrbSpineGrad)"
                  strokeWidth="1.75"
                  strokeDasharray="4 6"
                  strokeLinecap="round"
                />
              </svg>

              {models.map((model, idx) => {
                const isActive = idx === activeIndex;
                const isOffsetRight = idx % 2 === 1;

                return (
                  <div
                    key={model.id}
                    className={`relative flex items-center justify-end ${
                      isOffsetRight ? 'pr-0' : 'pr-[66px] xl:pr-[74px]'
                    }`}
                  >
                    {/* Editorial floating label + delicate leader line shown on active orb */}
                    {isActive && (
                      <div className="pointer-events-none mr-3 flex items-center gap-2 transition-all duration-300">
                        <div className="text-right">
                          <span className="block whitespace-nowrap font-display text-[13px] font-bold leading-tight tracking-[-0.01em] text-[#0f2f6d]">
                            {model.name}
                          </span>
                          <span className="block whitespace-nowrap text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9d174d]">
                            {model.category}
                          </span>
                        </div>
                        <span
                          className="h-px w-6 bg-gradient-to-r from-[#db2777] to-[#2563eb]"
                          aria-hidden="true"
                        />
                      </div>
                    )}

                    {/* Circular Orb Button */}
                    <button
                      type="button"
                      onClick={() => handleSelectModel(idx)}
                      aria-pressed={isActive}
                      aria-label={`Switch to ${model.name}`}
                      className="group/orb relative flex h-[74px] w-[74px] shrink-0 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563eb] focus-visible:ring-offset-2"
                    >
                      {/* Animated rotating orbital dashed ring on active */}
                      {isActive && (
                        <>
                          <span
                            className="pointer-events-none absolute -inset-2 rounded-full blur-md"
                            style={{
                              background:
                                'radial-gradient(circle, rgba(56,189,248,0.48) 0%, rgba(236,72,153,0.18) 65%, rgba(255,255,255,0) 100%)',
                            }}
                            aria-hidden="true"
                          />
                          <svg
                            className="model-orb-ring-spin pointer-events-none absolute -inset-2.5 h-[calc(100%+20px)] w-[calc(100%+20px)]"
                            viewBox="0 0 100 100"
                            aria-hidden="true"
                          >
                            <circle
                              cx="50"
                              cy="50"
                              r="46"
                              fill="none"
                              stroke="url(#kenoOrbRingActive)"
                              strokeWidth="1.8"
                              strokeDasharray="10 7"
                              strokeLinecap="round"
                            />
                            <defs>
                              <linearGradient id="kenoOrbRingActive" x1="0" y1="0" x2="1" y2="1">
                                <stop offset="0%" stopColor="#2563eb" />
                                <stop offset="50%" stopColor="#38bdf8" />
                                <stop offset="100%" stopColor="#ec4899" />
                              </linearGradient>
                            </defs>
                          </svg>
                        </>
                      )}

                      {/* Liquid Glass Medallion Sphere */}
                      <span
                        className={`model-orb-shell relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-full ${
                          isActive ? 'model-orb-shell-active text-white' : 'text-[#0f2f6d]'
                        }`}
                      >
                        {/* Top curved specular meniscus reflection */}
                        <span
                          className="pointer-events-none absolute left-2 right-2 top-1.5 h-[36%] rounded-full"
                          style={{
                            background: isActive
                              ? 'linear-gradient(180deg, rgba(255,255,255,0.52) 0%, rgba(255,255,255,0) 100%)'
                              : 'linear-gradient(180deg, rgba(255,255,255,0.88) 0%, rgba(255,255,255,0) 100%)',
                          }}
                          aria-hidden="true"
                        />

                        {/* Minimal Garment Silhouette Glyph */}
                        <svg
                          viewBox="0 0 28 28"
                          className="relative z-10 h-6 w-6 transition-transform duration-300 group-hover/orb:scale-110"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.75"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          {model.id === 'azure-polo' ? (
                            <>
                              <path d="M9 5L5 8l-2 4 4 2 1-2v11h12V12l1 2 4-2-2-4-4-3" />
                              <path d="M9 5l5 3 5-3M14 8v5" />
                            </>
                          ) : model.id === 'knit-hoodie' ? (
                            <>
                              <path d="M10 6a4 4 0 0 1 8 0l4 3 3 7-4 2-1-4v9H8v-9l-1 4-4-2 3-7 4-3z" />
                              <path d="M11 6.5c1 2 5 2 6 0M11 17h6" />
                            </>
                          ) : model.id === 'contour-tee' ? (
                            <>
                              <path d="M9 6c1.5 2 8.5 2 10 0l4 2.5 2 4-4 2-1-2v10.5H8V12.5l-1 2-4-2 2-4L9 6z" />
                              <path d="M11 11.5v7M17 11.5v7" strokeOpacity="0.65" />
                            </>
                          ) : model.id === 'heavyweight-tee' ? (
                            <>
                              <path d="M8.5 5.5c1.8 2 9.2 2 11 0L24 8l2 5-4.5 2-1.5-2.5v10.5H8V12.5L6.5 15 2 13l2-5 4.5-2.5z" />
                            </>
                          ) : (
                            <path d="M9 6c1.5 1.8 8.5 1.8 10 0l4 2.5 2 4-4 1.8-1-2.3v10.5H8V12l-1 2.3-4-1.8 2-4L9 6z" />
                          )}
                        </svg>

                        {/* Micro index numeral + tiny garment swatch dot */}
                        <span className="relative z-10 mt-0.5 flex items-center gap-1">
                          <span
                            className="h-1.5 w-1.5 rounded-full ring-1 ring-white/70"
                            style={{ backgroundColor: model.colorHex }}
                            aria-hidden="true"
                          />
                          <span
                            className={`text-[9px] font-bold tracking-[0.06em] tabular-nums ${
                              isActive ? 'text-sky-100' : 'text-[#1d4ed8]/80'
                            }`}
                          >
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                        </span>
                      </span>

                      {/* Subtle tooltip label on hover for inactive orbs */}
                      {!isActive && (
                        <span className="pointer-events-none absolute right-[calc(100%+12px)] hidden whitespace-nowrap rounded-lg bg-[#0f172a]/85 px-2.5 py-1 text-[11px] font-semibold text-white opacity-0 shadow-lg backdrop-blur-md transition-all duration-200 group-hover/orb:-translate-x-0.5 group-hover/orb:opacity-100 xl:block">
                          {model.name}
                        </span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Mobile & Tablet staggered orbital wave */}
            <div className="flex flex-col items-center gap-3 lg:hidden">
              <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3.5">
                {models.map((model, idx) => {
                  const isActive = idx === activeIndex;
                  const isLower = idx % 2 === 1;
                  return (
                    <button
                      key={model.id}
                      type="button"
                      onClick={() => handleSelectModel(idx)}
                      aria-pressed={isActive}
                      aria-label={`Switch to ${model.name}`}
                      className={`relative flex h-11 w-11 items-center justify-center rounded-full transition-transform duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563eb] sm:h-14 sm:w-14 ${
                        isLower ? 'translate-y-3.5 sm:translate-y-4' : '-translate-y-1'
                      }`}
                    >
                      {isActive && (
                        <span
                          className="model-orb-ring-spin pointer-events-none absolute -inset-1.5 rounded-full border-[1.5px] border-dashed border-[#2563eb]/75"
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className={`model-orb-shell relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-full ${
                          isActive ? 'model-orb-shell-active text-white' : 'text-[#0f2f6d]'
                        }`}
                      >
                        <span
                          className="pointer-events-none absolute left-1.5 right-1.5 top-1 h-[36%] rounded-full"
                          style={{
                            background: isActive
                              ? 'linear-gradient(180deg, rgba(255,255,255,0.48) 0%, rgba(255,255,255,0) 100%)'
                              : 'linear-gradient(180deg, rgba(255,255,255,0.88) 0%, rgba(255,255,255,0) 100%)',
                          }}
                          aria-hidden="true"
                        />
                        <svg
                          viewBox="0 0 28 28"
                          className="relative z-10 h-5 w-5 sm:h-[22px] sm:w-[22px]"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.75"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          {model.id === 'azure-polo' ? (
                            <>
                              <path d="M9 5L5 8l-2 4 4 2 1-2v11h12V12l1 2 4-2-2-4-4-3" />
                              <path d="M9 5l5 3 5-3M14 8v5" />
                            </>
                          ) : model.id === 'knit-hoodie' ? (
                            <>
                              <path d="M10 6a4 4 0 0 1 8 0l4 3 3 7-4 2-1-4v9H8v-9l-1 4-4-2 3-7 4-3z" />
                              <path d="M11 6.5c1 2 5 2 6 0M11 17h6" />
                            </>
                          ) : model.id === 'contour-tee' ? (
                            <>
                              <path d="M9 6c1.5 2 8.5 2 10 0l4 2.5 2 4-4 2-1-2v10.5H8V12.5l-1 2-4-2 2-4L9 6z" />
                              <path d="M11 11.5v7M17 11.5v7" strokeOpacity="0.65" />
                            </>
                          ) : model.id === 'heavyweight-tee' ? (
                            <path d="M8.5 5.5c1.8 2 9.2 2 11 0L24 8l2 5-4.5 2-1.5-2.5v10.5H8V12.5L6.5 15 2 13l2-5 4.5-2.5z" />
                          ) : (
                            <path d="M9 6c1.5 1.8 8.5 1.8 10 0l4 2.5 2 4-4 1.8-1-2.3v10.5H8V12l-1 2.3-4-1.8 2-4L9 6z" />
                          )}
                        </svg>
                        <span
                          className={`relative z-10 text-[8px] font-bold tabular-nums ${
                            isActive ? 'text-sky-100' : 'text-[#1d4ed8]/80'
                          }`}
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-6 text-center font-display text-sm font-bold text-[#0f2f6d] sm:mt-5">
                {activeModel.name}{' '}
                <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9d174d]">
                  · {activeModel.category}
                </span>
              </p>
            </div>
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
