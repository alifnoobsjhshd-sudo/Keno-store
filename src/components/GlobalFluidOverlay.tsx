import { useEffect, useRef } from 'react';

interface LiquidDrop {
  x: number; // normalized [0..1] screen X
  y: number; // normalized [0..1] screen Y (bottom-left origin for GL)
  radius: number; // normalized viewport height units
  angle: number; // flow direction in radians
  stretch: number; // velocity elongation factor
  isTap: number; // 1.0 = radial splash ripple, 0.0 = sweeping liquid ribbon
  seed: number; // organic wave phase offset
  birth: number; // exact spawn timestamp (performance.now())
  life: number; // exact lifetime in ms (chronological tail fade)
}

const MAX_DROPS = 32;
// Slightly slower, silky Hero-reveal-style chronological lifetimes
const SWIPE_LIFE_MS = 960;
const TAP_LIFE_MS = 900;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Failed to create shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || 'Shader compile error';
    gl.deleteShader(shader);
    throw new Error(info);
  }
  return shader;
}

/**
 * Stateless 2D fallback (zero persistent buffers → zero ghosting)
 * used only if WebGL itself is unavailable on a device.
 */
function run2DFallback(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const drops: LiquidDrop[] = [];
  let last: { x: number; y: number; time: number } | null = null;
  let rafId: number | null = null;

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
    canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();

  const draw = (now: number) => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);

    let writeIdx = 0;
    for (let i = 0; i < drops.length; i++) {
      if (now - drops[i].birth < drops[i].life) {
        drops[writeIdx++] = drops[i];
      }
    }
    drops.length = writeIdx;

    if (drops.length === 0) {
      rafId = null;
      return;
    }

    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      const t = Math.min(1, Math.max(0, (now - d.birth) / d.life));
      const intro = Math.min(1, t / 0.08);
      const fadeT = Math.max(0, (t - 0.18) / 0.82);
      const alpha = intro * (1 - fadeT) * (1 - fadeT) * (1 - fadeT * 0.3) * (d.isTap ? 0.26 : 0.24);
      if (alpha <= 0.004) continue;

      const px = d.x * w;
      const py = (1 - d.y) * h;
      const ease = 1 - Math.pow(1 - t, 2.5);
      const rad = d.radius * h * (d.isTap ? 0.16 + 0.92 * ease : 0.72 + 0.25 * t);

      ctx.save();
      ctx.translate(px, py);
      if (d.isTap < 0.5) {
        ctx.rotate(-d.angle);
        ctx.scale(d.stretch, 1);
      }
      ctx.lineWidth = Math.max(0.8, (1 - fadeT) * (d.isTap ? 2.4 : 2.0));
      ctx.strokeStyle = `rgba(96, 212, 255, ${(alpha * 0.85).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(-1, -0.8, rad, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(244, 114, 182, ${(alpha * 0.72).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(1, 0.8, rad, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.9).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, 0, rad * 0.94, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    rafId = requestAnimationFrame(draw);
  };

  const wake = () => {
    if (rafId === null) rafId = requestAnimationFrame(draw);
  };

  const pushDrop = (drop: LiquidDrop) => {
    drops.push(drop);
    if (drops.length > MAX_DROPS) drops.splice(0, drops.length - MAX_DROPS);
    wake();
  };

  const addTap = (clientX: number, clientY: number) => {
    const now = performance.now();
    const nx = clientX / Math.max(1, window.innerWidth);
    const ny = 1 - clientY / Math.max(1, window.innerHeight);
    pushDrop({
      x: nx,
      y: ny,
      radius: 0.085,
      angle: 0,
      stretch: 1,
      isTap: 1,
      seed: Math.random() * 6.283,
      birth: now,
      life: TAP_LIFE_MS,
    });
    last = { x: clientX, y: clientY, time: now };
  };

  const addMove = (clientX: number, clientY: number) => {
    const now = performance.now();
    if (!last || now - last.time > 200) {
      last = { x: clientX, y: clientY, time: now };
      return;
    }
    const dx = clientX - last.x;
    const dy = clientY - last.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 10) return;

    pushDrop({
      x: clientX / Math.max(1, window.innerWidth),
      y: 1 - clientY / Math.max(1, window.innerHeight),
      radius: 0.084,
      angle: Math.atan2(-dy, dx),
      stretch: Math.min(2.0, 1 + dist / 45),
      isTap: 0,
      seed: Math.random() * 6.283,
      birth: now,
      life: SWIPE_LIFE_MS,
    });
    last = { x: clientX, y: clientY, time: now };
  };

  const onDown = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') addTap(e.clientX, e.clientY);
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') addMove(e.clientX, e.clientY);
  };
  const onLeave = () => {
    last = null;
  };
  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    if (t) addTap(t.clientX, t.clientY);
  };
  const onTouchMove = (e: TouchEvent) => {
    const t = e.touches[0];
    if (t) addMove(t.clientX, t.clientY);
  };
  const onTouchEnd = () => {
    last = null;
  };

  window.addEventListener('pointerdown', onDown, { passive: true });
  window.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('mouseleave', onLeave, { passive: true });
  window.addEventListener('touchstart', onTouchStart, { passive: true });
  window.addEventListener('touchmove', onTouchMove, { passive: true });
  window.addEventListener('touchend', onTouchEnd, { passive: true });
  window.addEventListener('resize', resize, { passive: true });

  return () => {
    if (rafId !== null) cancelAnimationFrame(rafId);
    window.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointermove', onMove);
    document.removeEventListener('mouseleave', onLeave);
    window.removeEventListener('touchstart', onTouchStart);
    window.removeEventListener('touchmove', onTouchMove);
    window.removeEventListener('touchend', onTouchEnd);
    window.removeEventListener('resize', resize);
  };
}

/**
 * Site-wide stateless WebGL liquid glass overlay.
 *
 * Key architecture:
 * - NO persistent GPU history textures or ping-pong FBOs — expired drops are
 *   deleted from memory the instant `now - birth >= life`, making ghosting or
 *   old ripples reappearing on a new tap mathematically impossible.
 * - Uses the exact Hero-reveal-style chronological tail retraction curve:
 *   oldest trail segments shrink and dissolve first in a fast silky sweep.
 * - Analytical metaball height-field + exact gradient normal gives razor-sharp,
 *   ultra-transparent water glass with delicate rainbow thin-film iridescence.
 */
export function GlobalFluidOverlay() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const params: WebGLContextAttributes = {
      alpha: true,
      depth: false,
      stencil: false,
      antialias: false,
      preserveDrawingBuffer: false,
      premultipliedAlpha: true,
      powerPreference: 'high-performance',
    };

    const gl =
      (canvas.getContext('webgl2', params) as WebGLRenderingContext | null) ||
      (canvas.getContext('webgl', params) as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl', params) as WebGLRenderingContext | null);

    if (!gl) {
      return run2DFallback(canvas);
    }

    const vertexSource = `
      attribute vec2 aPosition;
      varying vec2 vUv;
      void main() {
        vUv = aPosition * 0.5 + 0.5;
        gl_Position = vec4(aPosition, 0.0, 1.0);
      }
    `;

    // Analytical metaball liquid glass shader:
    // Computes smooth merged water height AND exact gradient directly from active stamps.
    // Every stamp carries its own normalized age `t` so tails retract & evaporate in exact
    // chronological order with ZERO ghosting possible.
    const fragmentSource = `
      precision highp float;

      const int MAX_DROPS = ${MAX_DROPS};

      varying vec2 vUv;
      uniform float uAspect;
      uniform float uTime;
      uniform int uCount;
      // uDropPos[i]  = (x, y, radius, angle)
      uniform vec4 uDropPos[MAX_DROPS];
      // uDropMeta[i] = (ageNorm 0..1, stretch, isTap, seed)
      uniform vec4 uDropMeta[MAX_DROPS];

      vec3 thinFilmRainbow(float phase) {
        return 0.54 + 0.46 * cos(6.2831853 * (phase + vec3(0.0, 0.33, 0.67)));
      }

      // Hero-reveal-style silky envelope: crisp quick intro, gentle wet hold, smooth cubic dissolve
      float lifeEnvelope(float t) {
        float intro = smoothstep(0.0, 0.08, t);
        float hold = 0.21;
        float fadeT = clamp((t - hold) / (1.0 - hold), 0.0, 1.0);
        float outro = (1.0 - fadeT) * (1.0 - fadeT) * (1.0 - fadeT * 0.26);
        return intro * outro;
      }

      void main() {
        vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);

        float rawH = 0.0;
        vec2 rawG = vec2(0.0);
        float iridSeed = 0.0;
        float tapWeight = 0.0;
        float energy = 0.0;

        for (int i = 0; i < MAX_DROPS; i++) {
          if (i >= uCount) break;

          vec4 dp = uDropPos[i];
          vec4 dm = uDropMeta[i];
          float t = dm.x;
          if (t >= 1.0) continue;

          float env = lifeEnvelope(t);
          if (env <= 0.002) continue;

          vec2 center = (dp.xy - 0.5) * vec2(uAspect, 1.0);
          float rad = dp.z;
          float angle = dp.w;
          float stretch = dm.y;
          float isTap = dm.z;
          float seed = dm.w;

          vec2 rel = p - center;
          float maxReach = rad * (stretch * 1.45 + 0.95);
          if (abs(rel.x) > maxReach || abs(rel.y) > maxReach) continue;

          if (isTap > 0.5) {
            // Expanding concentric water-drop splash ripple
            float dist = length(rel);
            float ease = 1.0 - pow(max(1.0 - t, 0.0001), 2.6);
            float rMain = rad * (0.14 + 0.98 * ease);
            float wMain = rad * (0.145 + 0.075 * t);
            float invW2 = 1.0 / max(wMain * wMain, 0.00001);

            float ang = dist > 0.0001 ? atan(rel.y, rel.x) : 0.0;
            float waveMod = 1.0 + 0.032 * sin(ang * 5.0 + seed + t * 5.5);
            vec2 dir = dist > 0.0001 ? rel / dist : vec2(0.0);

            float d1 = dist - rMain * waveMod;
            float ring1 = exp(-(d1 * d1) * 2.9 * invW2);
            float dh1 = ring1 * (-5.8 * d1 * invW2);

            float rSub = rMain * 0.54;
            float wSub = wMain * 0.82;
            float invWS2 = 1.0 / max(wSub * wSub, 0.00001);
            float d2 = dist - rSub;
            float subScale = 0.55 * (1.0 - t * 0.6);
            float ring2 = exp(-(d2 * d2) * 3.1 * invWS2) * subScale;
            float dh2 = ring2 * (-6.2 * d2 * invWS2);

            float h = env * (ring1 + ring2);
            rawH += h;
            rawG += dir * (env * (dh1 + dh2));
            iridSeed += h * (seed + t * 2.4 + ang * 0.35);
            tapWeight += h;
            energy += h * (1.0 - t * 0.5);
          } else {
            // Velocity-stretched organic liquid ribbon stamp (Hero-reveal tail retraction)
            float ca = cos(-angle);
            float sa = sin(-angle);
            vec2 loc = vec2(ca * rel.x - sa * rel.y, sa * rel.x + ca * rel.y);

            float fadeT = clamp((t - 0.21) / 0.79, 0.0, 1.0);
            float curR = rad * (0.94 + 0.24 * t) * (0.58 + 0.42 * (1.0 - fadeT));
            float invR = 1.0 / max(curR, 0.0001);
            float invStretch = 1.0 / max(stretch, 1.0);

            vec2 qv = vec2(loc.x * invStretch, loc.y) * invR;
            float q2 = dot(qv, qv);
            if (q2 > 3.2) continue;

            // Gentle organic liquid shimmer wobble
            float qAng = q2 > 0.0001 ? atan(qv.y, qv.x) : 0.0;
            float wobble = 1.0 + 0.06 * sin(qAng * 3.0 + seed + t * 4.5);
            float k = 2.65 * wobble;
            float dome = exp(-q2 * k);
            float h = env * dome * 0.72;

            // Analytical local gradient rotated back to world space
            vec2 gLoc = -2.0 * k * h * vec2(qv.x * invStretch, qv.y) * invR;
            float cb = cos(angle);
            float sb = sin(angle);
            vec2 gWorld = vec2(cb * gLoc.x - sb * gLoc.y, sb * gLoc.x + cb * gLoc.y);

            rawH += h;
            rawG += gWorld;
            iridSeed += h * (seed + t * 1.9);
            energy += h * (1.0 - t * 0.45);
          }
        }

        if (rawH <= 0.003) {
          gl_FragColor = vec4(0.0);
          return;
        }

        // Smooth surface-tension metaball compression merges neighboring drops into one fluid body
        float expNeg = exp(-rawH * 1.18);
        float H = 1.0 - expNeg;
        vec2 G = rawG * (1.18 * expNeg);

        // Clean 3D meniscus surface normal
        vec3 N = normalize(vec3(-G.x * 0.0115, -G.y * 0.0115, 1.0));
        vec3 V = vec3(0.0, 0.0, 1.0);
        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(max(1.0 - ndotv, 0.0001), 2.7);

        // Crisp dual water specular highlights
        vec3 L1 = normalize(vec3(0.45, 0.66, 0.60));
        vec3 H1 = normalize(L1 + V);
        float specTight = pow(max(dot(N, H1), 0.0001), 82.0);
        float specSoft = pow(max(dot(N, H1), 0.0001), 16.0);

        vec3 L2 = normalize(vec3(-0.60, -0.34, 0.72));
        vec3 H2 = normalize(L2 + V);
        float specRim = pow(max(dot(N, H2), 0.0001), 30.0);

        // Delicate thin-film rainbow prism across curved rims & crests
        float avgSeed = iridSeed / max(rawH, 0.001);
        float nAng = (abs(N.x) + abs(N.y)) > 0.0001 ? atan(N.y, N.x) : 0.0;
        float iridPhase =
          fresnel * 1.4 +
          H * 0.62 +
          nAng * 0.22 +
          avgSeed * 0.14 +
          uTime * 0.2;
        vec3 rainbow = thinFilmRainbow(iridPhase);
        vec3 fringe = thinFilmRainbow(iridPhase + 0.24);

        // Subtle chromatic prism ring strongest right on the meniscus slope
        float rimBand = smoothstep(0.05, 0.32, H) * (1.0 - smoothstep(0.45, 0.92, H));
        float isTapNorm = clamp(tapWeight / max(rawH, 0.001), 0.0, 1.0);
        float avgEnergy = clamp(energy / max(rawH, 0.001), 0.0, 1.0);

        vec3 liquidCol = mix(rainbow, fringe, rimBand * 0.65) * (0.42 + fresnel * 1.05 + rimBand * 0.42);
        liquidCol += vec3(1.0) * (specTight * 1.15 + specSoft * 0.18);
        liquidCol += rainbow * (specRim * 0.52 + isTapNorm * fresnel * 0.26);
        liquidCol = liquidCol / (vec3(1.0) + liquidCol * 0.36);

        // Crystal-clear rainbow water glass, slightly less transparent along the cursor trail
        float mask = smoothstep(0.006, 0.085, H);
        float trailBoost = 1.0 + (1.0 - isTapNorm) * 0.28;
        float alpha = mask * (
          0.036 +
          fresnel * 0.265 +
          rimBand * 0.086 +
          specTight * 0.29 +
          specRim * 0.105 +
          isTapNorm * rimBand * 0.03
        ) * trailBoost * (0.76 + 0.24 * avgEnergy);
        alpha = clamp(alpha, 0.0, 0.36);

        gl_FragColor = vec4(liquidCol * alpha, alpha);
      }
    `;

    let program: WebGLProgram;
    try {
      const vs = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
      const prog = gl.createProgram();
      if (!prog) throw new Error('Failed to create program');
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.bindAttribLocation(prog, 0, 'aPosition');
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        const info = gl.getProgramInfoLog(prog) || 'Program link error';
        gl.deleteProgram(prog);
        throw new Error(info);
      }
      program = prog;
    } catch {
      return run2DFallback(canvas);
    }

    gl.useProgram(program);

    const uAspect = gl.getUniformLocation(program, 'uAspect');
    const uTime = gl.getUniformLocation(program, 'uTime');
    const uCount = gl.getUniformLocation(program, 'uCount');
    const uDropPos = gl.getUniformLocation(program, 'uDropPos');
    const uDropMeta = gl.getUniformLocation(program, 'uDropMeta');

    const quadVerts = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadVerts);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
    const quadIdx = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, quadIdx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(0);

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const posData = new Float32Array(MAX_DROPS * 4);
    const metaData = new Float32Array(MAX_DROPS * 4);
    const drops: LiquidDrop[] = [];
    const startTime = performance.now();

    let isMobile = window.innerWidth < 768;
    let rafId: number | null = null;
    let disposed = false;

    const resize = () => {
      isMobile = window.innerWidth < 768;
      const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 1.5);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();

    const clearCanvas = () => {
      gl.disable(gl.SCISSOR_TEST);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    };

    const renderFrame = (now: number) => {
      if (disposed) return;

      if (document.hidden) {
        rafId = null;
        return;
      }

      // Strictly purge every expired drop BEFORE rendering — mathematically zero ghosting!
      let writeIdx = 0;
      for (let i = 0; i < drops.length; i++) {
        if (now - drops[i].birth < drops[i].life) {
          drops[writeIdx++] = drops[i];
        }
      }
      drops.length = writeIdx;

      clearCanvas();

      if (drops.length === 0) {
        rafId = null;
        return;
      }

      const bufW = gl.drawingBufferWidth;
      const bufH = gl.drawingBufferHeight;
      const aspect = bufW / Math.max(1, bufH);
      const count = Math.min(drops.length, MAX_DROPS);

      // Compute tight pixel bounding box across active drops so GPU skips empty screen pixels
      let minX = 1.0;
      let minY = 1.0;
      let maxX = 0.0;
      let maxY = 0.0;

      for (let i = 0; i < count; i++) {
        const d = drops[i];
        const base = i * 4;
        posData[base] = d.x;
        posData[base + 1] = d.y;
        posData[base + 2] = d.radius;
        posData[base + 3] = d.angle;

        metaData[base] = Math.min(1, Math.max(0, (now - d.birth) / d.life));
        metaData[base + 1] = d.stretch;
        metaData[base + 2] = d.isTap;
        metaData[base + 3] = d.seed;

        const maxReachY = d.radius * (d.stretch * 1.45 + 0.95) * 1.12;
        const maxReachX = maxReachY / Math.max(0.1, aspect);
        if (d.x - maxReachX < minX) minX = d.x - maxReachX;
        if (d.x + maxReachX > maxX) maxX = d.x + maxReachX;
        if (d.y - maxReachY < minY) minY = d.y - maxReachY;
        if (d.y + maxReachY > maxY) maxY = d.y + maxReachY;
      }

      const sx = Math.max(0, Math.floor(minX * bufW));
      const sy = Math.max(0, Math.floor(minY * bufH));
      const ex = Math.min(bufW, Math.ceil(maxX * bufW));
      const ey = Math.min(bufH, Math.ceil(maxY * bufH));
      const sw = ex - sx;
      const sh = ey - sy;

      if (sw > 0 && sh > 0) {
        gl.useProgram(program);
        gl.uniform1f(uAspect, aspect);
        gl.uniform1f(uTime, (now - startTime) * 0.001);
        gl.uniform1i(uCount, count);
        gl.uniform4fv(uDropPos, posData);
        gl.uniform4fv(uDropMeta, metaData);

        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(sx, sy, sw, sh);
        gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
        gl.disable(gl.SCISSOR_TEST);
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    const wakeLoop = () => {
      if (rafId === null && !disposed && !document.hidden) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const pushDrop = (drop: LiquidDrop) => {
      drops.push(drop);
      if (drops.length > MAX_DROPS) {
        drops.splice(0, drops.length - MAX_DROPS);
      }
      wakeLoop();
    };

    let lastPtr: { x: number; y: number; time: number } | null = null;
    let smoothVel = { vx: 0, vy: 0 };
    let seedCounter = 0;

    // Liquid ONLY spawns strictly at the exact user tap, click, hover, or drag point
    const emitTap = (clientX: number, clientY: number) => {
      const now = performance.now();
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      const nx = clientX / w;
      const ny = 1.0 - clientY / h;
      seedCounter += 1.73;

      pushDrop({
        x: nx,
        y: ny,
        radius: isMobile ? 0.088 : 0.095,
        angle: 0,
        stretch: 1.0,
        isTap: 1.0,
        seed: seedCounter,
        birth: now,
        life: TAP_LIFE_MS,
      });

      lastPtr = { x: clientX, y: clientY, time: now };
      smoothVel = { vx: 0, vy: 0 };
    };

    const emitMove = (clientX: number, clientY: number) => {
      const now = performance.now();
      const prev = lastPtr;

      // After any pause, start cleanly right at the cursor without drawing across empty space
      if (!prev || now - prev.time > 200) {
        lastPtr = { x: clientX, y: clientY, time: now };
        smoothVel = { vx: 0, vy: 0 };
        return;
      }

      const dt = Math.max(8, now - prev.time);
      const dx = clientX - prev.x;
      const dy = clientY - prev.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 7) return;

      const rawVx = dx / dt;
      const rawVy = -dy / dt;
      smoothVel = {
        vx: smoothVel.vx * 0.55 + rawVx * 0.45,
        vy: smoothVel.vy * 0.55 + rawVy * 0.45,
      };
      const speed = Math.hypot(smoothVel.vx, smoothVel.vy);
      const normSpeed = Math.min(1.0, speed / 1.5);
      const angle = Math.atan2(smoothVel.vy, smoothVel.vx);
      const stretch = 1.0 + normSpeed * 1.1;

      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      const baseRadius = isMobile ? 0.076 : 0.086;

      // Smoothly interpolate fast swipes into continuous silk ribbons with staggered tail births
      const stepPx = isMobile ? 28 : 34;
      const steps = Math.min(5, Math.max(1, Math.ceil(dist / stepPx)));
      for (let i = 1; i <= steps; i++) {
        const frac = i / steps;
        const ix = prev.x + dx * frac;
        const iy = prev.y + dy * frac;
        seedCounter += 0.61;
        pushDrop({
          x: ix / w,
          y: 1.0 - iy / h,
          radius: baseRadius * (0.9 + normSpeed * 0.22),
          angle,
          stretch,
          isTap: 0.0,
          seed: seedCounter,
          birth: now - (1 - frac) * Math.min(dt, 16),
          life: SWIPE_LIFE_MS,
        });
      }

      lastPtr = { x: clientX, y: clientY, time: now };
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') {
        emitTap(e.clientX, e.clientY);
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') {
        emitMove(e.clientX, e.clientY);
      }
    };
    const onPointerLeave = () => {
      lastPtr = null;
    };
    const onTouchStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) emitTap(t.clientX, t.clientY);
    };
    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) emitMove(t.clientX, t.clientY);
    };
    const onTouchEnd = () => {
      lastPtr = null;
    };

    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    window.addEventListener('resize', resize, { passive: true });

    return () => {
      disposed = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('mouseleave', onPointerLeave);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('resize', resize);
      if (quadVerts) gl.deleteBuffer(quadVerts);
      if (quadIdx) gl.deleteBuffer(quadIdx);
      gl.deleteProgram(program);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[35] h-full w-full"
    />
  );
}
