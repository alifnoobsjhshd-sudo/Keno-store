import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { HeroEdition } from '../data/catalog';
import { buildTShirtRig, type TShirtRig } from '../three/tshirtBuilder';

export type CameraViewPreset = 'front' | 'angle' | 'back';

interface TShirtStageProps {
  edition: HeroEdition;
  viewPreset: CameraViewPreset;
  autoSpin: boolean;
  resetSignal: number;
}

const PRESET_POSITIONS: Record<CameraViewPreset, THREE.Vector3> = {
  front: new THREE.Vector3(0.0, 0.14, 4.95),
  angle: new THREE.Vector3(2.9, 0.42, 4.0),
  back: new THREE.Vector3(0.0, 0.18, -4.95),
};

// Reusable module-scoped math helpers to avoid GC inside render loop
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3(0, -0.02, 0);

export function TShirtStage({
  edition,
  viewPreset,
  autoSpin,
  resetSignal,
}: TShirtStageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<TShirtRig | null>(null);
  const maxAnisoRef = useRef<number>(4);
  const editionIdRef = useRef<string>(edition.id);
  const autoSpinRef = useRef<boolean>(autoSpin);
  const desiredPresetRef = useRef<THREE.Vector3 | null>(null);
  const twistImpulseRef = useRef<number>(0);
  const requestRenderRef = useRef<() => void>(() => {});
  const [webglError, setWebglError] = useState(false);

  // Sync mutable refs without recreating the WebGL canvas
  useEffect(() => {
    autoSpinRef.current = autoSpin;
    requestRenderRef.current();
  }, [autoSpin]);

  useEffect(() => {
    desiredPresetRef.current = PRESET_POSITIONS[viewPreset].clone();
    requestRenderRef.current();
  }, [viewPreset, resetSignal]);

  useEffect(() => {
    const rig = rigRef.current;
    if (!rig || editionIdRef.current === edition.id) return;
    editionIdRef.current = edition.id;
    rig.setTargetColors(edition);
    rig.updateArtwork(edition, maxAnisoRef.current);
    twistImpulseRef.current = 0.55; // smooth celebratory turn impulse
    requestRenderRef.current();
  }, [edition]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Software WebGL probe (used strictly for rendering cost / pacing)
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

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initialW = Math.max(container.clientWidth, 1);
    const initialH = Math.max(container.clientHeight, 1);
    renderer.setSize(initialW, initialH);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'pan-y';
    renderer.domElement.setAttribute('aria-label', 'Interactive 3D Keno T-Shirt Viewer');
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    maxAnisoRef.current = maxAniso;

    const scene = new THREE.Scene();

    // Camera distance adapts smoothly to narrower portrait aspect ratios
    const getResponsiveDistanceScale = (w: number, h: number) => {
      const aspect = w / Math.max(h, 1);
      if (aspect < 0.78) return 1.38;
      if (aspect < 1.05) return 1.2;
      if (aspect < 1.35) return 1.06;
      return 1.0;
    };

    const camera = new THREE.PerspectiveCamera(34, initialW / initialH, 0.1, 100);
    const initScale = getResponsiveDistanceScale(initialW, initialH);
    camera.position.set(0.0, 0.14, 4.95 * initScale);

    // Mandatory studio PMREM reflections via RoomEnvironment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    scene.environmentIntensity = 0.72;
    pmremGenerator.dispose();

    // Balanced 3-point warm/cool/pink studio lighting rig
    const hemiLight = new THREE.HemisphereLight('#fff5f9', '#d8b4c8', 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fffaf5', 1.65);
    keyLight.position.set(3.8, 5.2, 4.4);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -2.5;
      keyLight.shadow.camera.right = 2.5;
      keyLight.shadow.camera.top = 2.5;
      keyLight.shadow.camera.bottom = -2.5;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 14;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#f8e8f2', 0.85);
    fillLight.position.set(-4.2, 2.2, 3.0);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#f9a8d4', 1.25);
    rimLight.position.set(-1.6, 3.4, -4.4);
    scene.add(rimLight);

    // Build procedural 3D Keno T-Shirt
    const rig = buildTShirtRig(edition, maxAniso, isSoftwareGl);
    rigRef.current = rig;
    scene.add(rig.root);

    // Smooth OrbitControls with zoom gently disabled so page scroll works naturally
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(_targetLookAt);
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.rotateSpeed = 0.72;
    controls.minPolarAngle = Math.PI * 0.28;
    controls.maxPolarAngle = Math.PI * 0.72;
    controls.update();

    const onControlStart = () => {
      // Cancel any preset transition immediately when the user grabs the shirt
      desiredPresetRef.current = null;
    };
    controls.addEventListener('start', onControlStart);

    // Handle context loss gracefully
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    const onContextRestored = () => {
      setWebglError(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Pre-warm shaders once on hardware GPUs
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Resize observer to adapt smoothly across all devices & aspect ratios
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(entry.contentRect.width, 1);
      const h = Math.max(entry.contentRect.height, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      const distScale = getResponsiveDistanceScale(w, h);
      const currentDist = camera.position.length();
      const targetLen = 4.95 * distScale;
      if (Math.abs(currentDist - targetLen) > 0.35 && !desiredPresetRef.current) {
        camera.position.normalize().multiplyScalar(targetLen);
      }
      requestRenderRef.current();
    });
    resizeObserver.observe(container);

    // Render loop with proper software WebGL pacing via afterDraw
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;
    let renderBusy = false;
    let renderDirty = false;
    let currentTwistVel = 0;
    let extraTwistAngle = 0;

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

    function stepAndRender() {
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      // Colorway smooth lerp
      rig.stepColorLerp(1 - Math.exp(-7.5 * dt));

      // Satisfying springy twist impulse on colorway change
      if (Math.abs(twistImpulseRef.current) > 0.001) {
        currentTwistVel += twistImpulseRef.current * 8.5 * dt;
        twistImpulseRef.current *= Math.exp(-8 * dt);
      }
      extraTwistAngle += currentTwistVel * dt;
      currentTwistVel *= Math.exp(-6 * dt);
      extraTwistAngle = THREE.MathUtils.damp(extraTwistAngle, 0, 5.2, dt);

      // Gentle float & breathing sway (paused under reduced motion)
      if (!prefersReducedMotion) {
        const floatY = Math.sin(elapsed * 1.45) * 0.075;
        rig.garmentGroup.position.y = floatY;
        rig.garmentGroup.rotation.x = 0.06 + Math.sin(elapsed * 0.9) * 0.025;
        rig.garmentGroup.rotation.z = -0.08 + Math.cos(elapsed * 1.1) * 0.022;
        const baseSpin = autoSpinRef.current ? elapsed * 0.42 : -0.14 + Math.sin(elapsed * 0.65) * 0.08;
        rig.garmentGroup.rotation.y = baseSpin + extraTwistAngle;

        // Shadow breathes subtly opposite to shirt elevation
        const shadowScale = 1 - floatY * 0.85;
        rig.shadowMesh.scale.set(shadowScale, shadowScale, 1);

        // Orbit floating geometric rose-pink shards
        rig.shardsGroup.children.forEach((child) => {
          const base = child.userData.basePos as THREE.Vector3;
          const phase = child.userData.phase as number;
          child.position.y = base.y + Math.sin(elapsed * 1.3 + phase) * 0.11;
          child.position.x = base.x + Math.cos(elapsed * 0.8 + phase) * 0.05;
          child.rotation.x += dt * 0.35;
          child.rotation.y += dt * 0.48;
        });
      }

      // Smooth damped camera preset transitions
      if (desiredPresetRef.current) {
        const distScale = getResponsiveDistanceScale(
          container?.clientWidth || 1,
          container?.clientHeight || 1
        );
        _targetCamPos.copy(desiredPresetRef.current).normalize().multiplyScalar(4.95 * distScale);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, 6.2, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, 6.2, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, 6.2, dt);
        if (camera.position.distanceTo(_targetCamPos) < 0.03) {
          camera.position.copy(_targetCamPos);
          desiredPresetRef.current = null;
        }
      }

      controls.update();
      renderer.render(scene, camera);
    }

    function loop() {
      if (disposed) return;
      stepAndRender();
      if (isSoftwareGl) {
        afterDraw(loop);
      } else {
        frameId = requestAnimationFrame(loop);
      }
    }

    // Coalesced requestRender for on-demand trigger support (including reduced motion)
    requestRenderRef.current = () => {
      if (disposed || (!isSoftwareGl && !prefersReducedMotion)) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        if (prefersReducedMotion) {
          rig.stepColorLerp(1);
          if (desiredPresetRef.current) {
            const distScale = getResponsiveDistanceScale(
              container?.clientWidth || 1,
              container?.clientHeight || 1
            );
            camera.position
              .copy(desiredPresetRef.current)
              .normalize()
              .multiplyScalar(4.95 * distScale);
            desiredPresetRef.current = null;
          }
          controls.update();
          renderer.render(scene, camera);
        } else {
          stepAndRender();
        }
        const done = () => {
          renderBusy = false;
          if (renderDirty && !disposed) requestRenderRef.current();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    if (!prefersReducedMotion) {
      loop();
    } else {
      // Static frame rendered cleanly for reduced-motion users
      stepAndRender();
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      rig.dispose();
      envTexture.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      rigRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (webglError) {
    return (
      <div className="flex h-full w-full items-center justify-center p-6">
        <img
          src={edition.image}
          alt={edition.name}
          referrerPolicy="no-referrer"
          className="max-h-[420px] w-auto object-contain drop-shadow-[0_24px_48px_rgba(225,29,116,0.22)] transition-all duration-300"
        />
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="h-full w-full cursor-grab active:cursor-grabbing select-none"
      aria-label="Drag to rotate Keno 3D T-Shirt"
    />
  );
}
