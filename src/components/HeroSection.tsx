import { useEffect, useRef } from 'react';
import { Moon, Sun } from 'lucide-react';
import { HERO_DUAL_IMAGES } from '../data/catalog';
import type { HeroThemeMode } from './Header';

interface HeroSectionProps {
  themeMode: HeroThemeMode;
  onToggleThemeMode: (mode: HeroThemeMode) => void;
}

interface TrailStamp {
  x: number;
  y: number;
  radius: number;
  stretchX: number;
  stretchY: number;
  angle: number;
  birth: number;
  life: number;
  wobble: number;
}

const MAX_STAMPS = 120;
const STAMP_LIFE_MS = 980;
const HOLD_RATIO = 0.22;
const MASK_SCALE = 0.5;
const PARALLAX_SCALE = 1.08;
const PARALLAX_MAX_X_RATIO = 0.028;
const PARALLAX_MAX_Y_RATIO = 0.022;
const PARALLAX_MAX_X_PX = 36;
const PARALLAX_MAX_Y_PX = 26;

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  canvasW: number,
  canvasH: number,
  shiftX = 0,
  shiftY = 0,
  scale = 1,
) {
  const imgW = img.naturalWidth;
  const imgH = img.naturalHeight;
  if (!imgW || !imgH || !canvasW || !canvasH) return;

  const canvasRatio = canvasW / canvasH;
  const imgRatio = imgW / imgH;

  let drawW: number;
  let drawH: number;

  if (imgRatio > canvasRatio) {
    drawH = canvasH;
    drawW = canvasH * imgRatio;
  } else {
    drawW = canvasW;
    drawH = canvasW / imgRatio;
  }

  const scaledW = drawW * scale;
  const scaledH = drawH * scale;
  const offsetX = (canvasW - scaledW) / 2 + shiftX;
  const offsetY = (canvasH - scaledH) / 2 + shiftY;

  ctx.drawImage(img, offsetX, offsetY, scaledW, scaledH);
}

export function HeroSection({
  themeMode,
  onToggleThemeMode,
}: HeroSectionProps) {
  const heroRef = useRef<HTMLElement | null>(null);
  const bgLayerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const isNight = themeMode === 'night';
  const backgroundSrc = isNight ? HERO_DUAL_IMAGES.night : HERO_DUAL_IMAGES.day;
  const revealSrc = isNight ? HERO_DUAL_IMAGES.day : HERO_DUAL_IMAGES.night;

  // Live animation refs kept strictly outside React re-renders
  const isNightRef = useRef(isNight);
  const stampsRef = useRef<TrailStamp[]>([]);
  const lastPointRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const smoothVelRef = useRef({ vx: 0, vy: 0 });
  const parallaxTargetRef = useRef({ x: 0, y: 0 });
  const parallaxCurrentRef = useRef({ x: 0, y: 0 });
  const sizeRef = useRef({ width: 0, height: 0, dpr: 1 });
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const imagesRef = useRef<{ night: HTMLImageElement | null; day: HTMLImageElement | null }>({
    night: null,
    day: null,
  });

  useEffect(() => {
    isNightRef.current = isNight;
    // Clear existing trail smoothly on mode switch so the fresh reveal starts cleanly
    stampsRef.current = [];
    lastPointRef.current = null;
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
  }, [isNight]);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const el = heroRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Offscreen lower-res mask canvas for creamy feathering and crisp 60fps on mobile
    const maskCanvas = document.createElement('canvas');
    maskCanvasRef.current = maskCanvas;
    const maskCtx = maskCanvas.getContext('2d');
    if (!maskCtx) return;

    // Preload both hero images so reveals are instant with zero CORS/network flicker
    const loadHeroImg = (src: string, key: 'night' | 'day') => {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      img.onload = () => {
        imagesRef.current[key] = img;
      };
      if (img.complete && img.naturalWidth > 0) {
        imagesRef.current[key] = img;
      }
    };
    loadHeroImg(HERO_DUAL_IMAGES.night, 'night');
    loadHeroImg(HERO_DUAL_IMAGES.day, 'day');

    const resize = () => {
      const rect = el.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      sizeRef.current = { width, height, dpr };
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      maskCanvas.width = Math.max(1, Math.round(width * MASK_SCALE));
      maskCanvas.height = Math.max(1, Math.round(height * MASK_SCALE));
    };

    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(el);

    const getBrushRadius = () => {
      const w = sizeRef.current.width;
      if (w < 640) return 72;
      if (w < 1024) return 96;
      return 118;
    };

    const activeScale = prefersReducedMotion ? 1 : PARALLAX_SCALE;

    const applyBgTransform = (px: number, py: number) => {
      const bgLayer = bgLayerRef.current;
      if (bgLayer) {
        bgLayer.style.transform = `translate3d(${px.toFixed(2)}px, ${py.toFixed(2)}px, 0) scale(${activeScale})`;
      }
    };

    applyBgTransform(0, 0);

    const drawFrame = (now: number) => {
      if (document.hidden) {
        rafRef.current = null;
        return;
      }
      const { dpr } = sizeRef.current;
      const mw = maskCanvas.width;
      const mh = maskCanvas.height;

      // Smoothly lerp background parallax toward target mouse offset
      const pTarget = parallaxTargetRef.current;
      const pCurr = parallaxCurrentRef.current;
      const pdx = pTarget.x - pCurr.x;
      const pdy = pTarget.y - pCurr.y;
      const pLerp = prefersReducedMotion ? 1 : 0.08;
      pCurr.x += pdx * pLerp;
      pCurr.y += pdy * pLerp;
      const parallaxMoving = Math.abs(pdx) > 0.06 || Math.abs(pdy) > 0.06;
      if (!parallaxMoving) {
        pCurr.x = pTarget.x;
        pCurr.y = pTarget.y;
      }
      applyBgTransform(pCurr.x, pCurr.y);

      // Prune expired stamps
      const stamps = stampsRef.current;
      let writeIdx = 0;
      for (let i = 0; i < stamps.length; i++) {
        if (now - stamps[i].birth < stamps[i].life) {
          stamps[writeIdx++] = stamps[i];
        }
      }
      stamps.length = writeIdx;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (stamps.length === 0) {
        if (parallaxMoving) {
          rafRef.current = requestAnimationFrame(drawFrame);
        } else {
          rafRef.current = null;
        }
        return;
      }

      const activeRevealImg = isNightRef.current
        ? imagesRef.current.day
        : imagesRef.current.night;

      if (!activeRevealImg || !activeRevealImg.complete || activeRevealImg.naturalWidth === 0) {
        rafRef.current = requestAnimationFrame(drawFrame);
        return;
      }

      // 1. Render merged organic fluid brush mask on offscreen canvas
      maskCtx.setTransform(1, 0, 0, 1, 0, 0);
      maskCtx.clearRect(0, 0, mw, mh);

      for (let i = 0; i < stamps.length; i++) {
        const s = stamps[i];
        const t = Math.min(1, Math.max(0, (now - s.birth) / s.life));

        // Hold vibrant solid center, then smoothly dissolve & expand like soft mist
        let alpha: number;
        if (t < HOLD_RATIO) {
          const intro = Math.min(1, (now - s.birth) / 90);
          alpha = intro;
        } else {
          const fadeT = (t - HOLD_RATIO) / (1 - HOLD_RATIO);
          // Smooth cubic ease-out dissolution
          alpha = (1 - fadeT) * (1 - fadeT) * (1 - fadeT * 0.35);
        }

        if (alpha <= 0.01) continue;

        const bloom = 1 + t * 0.24;
        const sx = s.x * MASK_SCALE;
        const sy = s.y * MASK_SCALE;
        const r = s.radius * MASK_SCALE * bloom;

        maskCtx.save();
        maskCtx.translate(sx, sy);
        maskCtx.rotate(s.angle);
        maskCtx.scale(s.stretchX * (1 + s.wobble * 0.12), s.stretchY);

        const grad = maskCtx.createRadialGradient(0, 0, r * 0.05, 0, 0, r);
        grad.addColorStop(0, `rgba(255,255,255,${alpha.toFixed(3)})`);
        grad.addColorStop(0.36, `rgba(255,255,255,${(alpha * 0.96).toFixed(3)})`);
        grad.addColorStop(0.62, `rgba(255,255,255,${(alpha * 0.66).toFixed(3)})`);
        grad.addColorStop(0.82, `rgba(255,255,255,${(alpha * 0.22).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(255,255,255,0)');

        maskCtx.fillStyle = grad;
        maskCtx.beginPath();
        maskCtx.arc(0, 0, r, 0, Math.PI * 2);
        maskCtx.fill();
        maskCtx.restore();
      }

      // 2. Draw the crisp revealed hero photo clipped smoothly through the fluid mask
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(maskCanvas, 0, 0, canvas.width, canvas.height);

      ctx.globalCompositeOperation = 'source-in';
      drawCoverImage(
        ctx,
        activeRevealImg,
        canvas.width,
        canvas.height,
        pCurr.x * dpr,
        pCurr.y * dpr,
        activeScale,
      );

      // 3. Whisper-light luminous tint rim behind the revealed fluid ribbon
      ctx.globalCompositeOperation = 'destination-over';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const rimColor = isNightRef.current
        ? 'rgba(56, 189, 248, 0.34)'
        : 'rgba(251, 113, 133, 0.32)';
      const rimSecondary = isNightRef.current
        ? 'rgba(244, 114, 182, 0.2)'
        : 'rgba(249, 115, 22, 0.22)';

      for (let i = 0; i < stamps.length; i += 2) {
        const s = stamps[i];
        const t = Math.min(1, Math.max(0, (now - s.birth) / s.life));
        const rimAlpha = Math.max(0, (1 - t) * (1 - t)) * 0.45;
        if (rimAlpha <= 0.01) continue;
        const rimR = s.radius * (1.28 + t * 0.28);
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle);
        ctx.scale(s.stretchX, s.stretchY);
        const rimGrad = ctx.createRadialGradient(0, 0, rimR * 0.22, 0, 0, rimR);
        rimGrad.addColorStop(0, rimColor);
        rimGrad.addColorStop(0.55, rimSecondary);
        rimGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = rimAlpha;
        ctx.fillStyle = rimGrad;
        ctx.beginPath();
        ctx.arc(0, 0, rimR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      rafRef.current = requestAnimationFrame(drawFrame);
    };

    const startLoop = () => {
      if (rafRef.current === null && !document.hidden) {
        rafRef.current = requestAnimationFrame(drawFrame);
      }
    };

    const pushStamp = (
      x: number,
      y: number,
      vx: number,
      vy: number,
      now: number,
      customRadius?: number,
    ) => {
      const baseR = customRadius ?? getBrushRadius();
      const speed = Math.hypot(vx, vy);
      const normalizedSpeed = Math.min(1, speed / 1.4);
      const angle = speed > 0.04 ? Math.atan2(vy, vx) : (Math.random() - 0.5) * Math.PI;
      // Fast motion stretches the stamp into a sweeping capsule ribbon like the video
      const stretchX = 1 + normalizedSpeed * 1.15;
      const stretchY = 1 - normalizedSpeed * 0.22;
      const wobble = Math.sin(now * 0.008 + x * 0.015 + y * 0.012);

      const stamps = stampsRef.current;
      stamps.push({
        x,
        y,
        radius: baseR * (0.94 + Math.abs(wobble) * 0.14),
        stretchX,
        stretchY,
        angle,
        birth: now,
        life: prefersReducedMotion ? 900 : STAMP_LIFE_MS,
        wobble,
      });

      if (stamps.length > MAX_STAMPS) {
        stamps.splice(0, stamps.length - MAX_STAMPS);
      }
    };

    const updateParallaxTarget = (x: number, y: number, rect: DOMRect) => {
      if (prefersReducedMotion || rect.width <= 0 || rect.height <= 0) {
        parallaxTargetRef.current = { x: 0, y: 0 };
        return;
      }
      const nx = Math.max(-1, Math.min(1, (x / rect.width) * 2 - 1));
      const ny = Math.max(-1, Math.min(1, (y / rect.height) * 2 - 1));
      const maxX = Math.min(PARALLAX_MAX_X_PX, rect.width * PARALLAX_MAX_X_RATIO);
      const maxY = Math.min(PARALLAX_MAX_Y_PX, rect.height * PARALLAX_MAX_Y_RATIO);
      // Gentle opposite shift for natural depth parallax matching the video
      parallaxTargetRef.current = { x: -nx * maxX, y: -ny * maxY };
    };

    let cachedHeroRect: DOMRect | null = null;
    const clearHeroRect = () => {
      cachedHeroRect = null;
    };
    window.addEventListener('scroll', clearHeroRect, { passive: true });
    window.addEventListener('resize', clearHeroRect, { passive: true });

    const handleMove = (clientX: number, clientY: number, isStart = false) => {
      if (isStart || !cachedHeroRect) {
        cachedHeroRect = el.getBoundingClientRect();
      }
      const rect = cachedHeroRect;
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const now = performance.now();

      updateParallaxTarget(x, y, rect);

      if (prefersReducedMotion) {
        stampsRef.current = [];
        pushStamp(x, y, 0, 0, now);
        startLoop();
        return;
      }

      const prev = lastPointRef.current;
      if (!prev || isStart || now - prev.time > 260) {
        smoothVelRef.current = { vx: 0, vy: 0 };
        pushStamp(x, y, 0, 0, now, getBrushRadius() * 1.05);
        lastPointRef.current = { x, y, time: now };
        startLoop();
        return;
      }

      const dt = Math.max(8, now - prev.time);
      const dx = x - prev.x;
      const dy = y - prev.y;
      const dist = Math.hypot(dx, dy);

      if (dist < 4) return;

      const rawVx = dx / dt;
      const rawVy = dy / dt;
      smoothVelRef.current = {
        vx: smoothVelRef.current.vx * 0.6 + rawVx * 0.4,
        vy: smoothVelRef.current.vy * 0.6 + rawVy * 0.4,
      };

      // Interpolate smoothly along fast sweeps so strokes form unbroken liquid ribbons
      const stepSize = Math.max(16, getBrushRadius() * 0.24);
      const steps = Math.min(10, Math.max(1, Math.ceil(dist / stepSize)));
      for (let i = 1; i <= steps; i++) {
        const frac = i / steps;
        const ix = prev.x + dx * frac;
        const iy = prev.y + dy * frac;
        pushStamp(
          ix,
          iy,
          smoothVelRef.current.vx,
          smoothVelRef.current.vy,
          now - (1 - frac) * Math.min(dt, 18),
        );
      }

      lastPointRef.current = { x, y, time: now };
      startLoop();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') {
        handleMove(e.clientX, e.clientY, false);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') {
        handleMove(e.clientX, e.clientY, true);
      }
    };
    const onPointerLeave = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') {
        lastPointRef.current = null;
        parallaxTargetRef.current = { x: 0, y: 0 };
        startLoop();
      }
    };
    const onTouchStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) handleMove(t.clientX, t.clientY, true);
    };
    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) handleMove(t.clientX, t.clientY, false);
    };
    const onTouchEnd = () => {
      lastPointRef.current = null;
      parallaxTargetRef.current = { x: 0, y: 0 };
      startLoop();
    };

    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointerleave', onPointerLeave);
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('scroll', clearHeroRect);
      window.removeEventListener('resize', clearHeroRect);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointerleave', onPointerLeave);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <section
      ref={heroRef}
      id="hero"
      className="relative flex min-h-[100svh] w-full flex-col justify-between overflow-hidden select-none"
      aria-label="Keno Store Interactive Day and Night Hero"
    >
      {/* Background Image Layer (smoothly shifted with mouse parallax) */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#0d0a14]">
        <div
          ref={bgLayerRef}
          className="h-full w-full origin-center will-change-transform"
        >
          <img
            key={`bg-${themeMode}`}
            src={backgroundSrc}
            alt={
              isNight
                ? 'Keno Store sunset coastal lookbook'
                : 'Keno Store daylight coastal lookbook revealing K monogram shirt'
            }
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center transition-opacity duration-500"
          />
        </div>
      </div>

      {/* Hidden preload hook keeps alternate image warm in browser cache */}
      <img
        src={revealSrc}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute h-0 w-0 opacity-0"
      />

      {/* Fluid Organic Brush-Trail Reveal Canvas (Afterglow-style lingering soft ribbons) */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 z-10 h-full w-full"
        aria-hidden="true"
      />

      {/* Desktop/Tablet left & right edge scrims */}
      <div
        className="pointer-events-none hidden inset-y-0 left-0 z-[12] w-[36%] transition-opacity duration-500 md:absolute md:block"
        style={{
          background: isNight
            ? 'linear-gradient(90deg, rgba(12,8,20,0.62) 0%, rgba(12,8,20,0) 100%)'
            : 'linear-gradient(90deg, rgba(255,255,255,0.68) 0%, rgba(255,255,255,0) 100%)',
        }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none hidden inset-y-0 right-0 z-[12] w-[36%] transition-opacity duration-500 md:absolute md:block"
        style={{
          background: isNight
            ? 'linear-gradient(270deg, rgba(12,8,20,0.62) 0%, rgba(12,8,20,0) 100%)'
            : 'linear-gradient(270deg, rgba(255,255,255,0.68) 0%, rgba(255,255,255,0) 100%)',
        }}
        aria-hidden="true"
      />

      {/* Mobile-only top & bottom soft vignette scrims keeping the center portrait completely clear */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-[12] h-[34%] transition-opacity duration-500 md:hidden"
        style={{
          background: isNight
            ? 'linear-gradient(180deg, rgba(8,6,14,0.72) 0%, rgba(8,6,14,0.28) 62%, rgba(8,6,14,0) 100%)'
            : 'linear-gradient(180deg, rgba(255,255,255,0.78) 0%, rgba(255,255,255,0.34) 62%, rgba(255,255,255,0) 100%)',
        }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[12] h-[40%] transition-opacity duration-500 md:hidden"
        style={{
          background: isNight
            ? 'linear-gradient(0deg, rgba(8,6,14,0.84) 0%, rgba(8,6,14,0.42) 60%, rgba(8,6,14,0) 100%)'
            : 'linear-gradient(0deg, rgba(255,255,255,0.86) 0%, rgba(255,255,255,0.46) 60%, rgba(255,255,255,0) 100%)',
        }}
        aria-hidden="true"
      />

      {/* Foreground Layout — Minimal Lookbook Framing on Mobile & Desktop, Center Portrait 100% Open */}
      <div className="relative z-20 mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-between px-4 pb-6 pt-20 sm:px-8 sm:pb-9 sm:pt-28 lg:px-12">
        {/* --- MOBILE HERO (< md): Open center portrait, Keno Store at top, tagline above Night/Day switch --- */}
        <div className="flex flex-1 flex-col justify-between py-2 md:hidden">
          <div className="flex flex-col items-center pt-2 text-center">
            <h1 className="font-hero text-[clamp(2.85rem,13vw,4rem)] font-bold italic leading-[0.95] tracking-[-0.02em] drop-shadow-[0_6px_22px_rgba(12,8,20,0.52)]">
              <span className={isNight ? 'text-[#f472b6]' : 'text-[#ec4899]'}>
                Keno
              </span>{' '}
              <span className="text-white drop-shadow-[0_4px_18px_rgba(15,23,42,0.55)]">
                Store
              </span>
            </h1>
          </div>

          <div className="mt-auto flex flex-col items-center pb-5 text-center">
            <p
              className={`font-tagline max-w-[290px] text-[clamp(1.25rem,5.4vw,1.65rem)] font-medium leading-[1.2] tracking-[0.01em] transition-colors duration-300 ${
                isNight
                  ? 'text-[#dfd9e6]/80 drop-shadow-[0_2px_10px_rgba(0,0,0,0.38)]'
                  : 'text-[#312d38]/80'
              }`}
            >
              Find your{' '}
              <span className={isNight ? 'font-semibold text-[#e6adc8]/85' : 'font-semibold text-[#ad4c78]/85'}>
                best look
              </span>
            </p>
          </div>
        </div>

        {/* --- DESKTOP & TABLET HERO (md+): Symmetrical Left/Right Typography, Center 100% Open --- */}
        <div className="my-auto hidden w-full items-center justify-between gap-8 md:flex">
          {/* LEFT SIDE: Keno (pink) Store (white) */}
          <div className="flex flex-col items-start text-left">
            <h2 className="font-hero text-[clamp(3.2rem,6vw,5.4rem)] font-bold italic leading-[0.94] tracking-[-0.02em] drop-shadow-[0_8px_28px_rgba(12,8,20,0.52)]">
              <span className={isNight ? 'text-[#f472b6]' : 'text-[#ec4899]'}>
                Keno
              </span>
              <br />
              <span className="text-white drop-shadow-[0_4px_18px_rgba(15,23,42,0.55)]">
                Store
              </span>
            </h2>
          </div>

          {/* RIGHT SIDE: Tagline (softened brightness, Outfit editorial font) */}
          <div className="flex max-w-[340px] flex-col items-end text-right lg:max-w-[400px]">
            <p
              className={`font-tagline text-[clamp(1.85rem,3.2vw,2.9rem)] font-medium leading-[1.12] tracking-[-0.01em] transition-colors duration-300 ${
                isNight
                  ? 'text-[#dfd9e6]/82 drop-shadow-[0_3px_12px_rgba(0,0,0,0.36)]'
                  : 'text-[#312d38]/80'
              }`}
            >
              Find your
              <br />
              <span className={isNight ? 'font-semibold text-[#e6adc8]/85' : 'font-semibold text-[#ad4c78]/85'}>
                best look
              </span>
            </p>
          </div>
        </div>

        {/* Bottom Centered Liquid Glass Day / Night Switch */}
        <div className="flex justify-center">
          <div
            className={`relative flex items-center gap-1 rounded-full p-1.5 transition-all duration-500 ${
              isNight ? 'liquid-glass-nav-night' : 'liquid-glass-nav-day'
            }`}
            role="switch"
            aria-checked={!isNight}
            aria-label="Switch between Night and Day hero view"
          >
            <span
              className={`liquid-switch-thumb pointer-events-none absolute top-1.5 bottom-1.5 w-[calc(50%-6px)] rounded-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isNight
                  ? 'translate-x-0 bg-gradient-to-r from-[#e11d74]/92 via-[#a21caf]/88 to-[#7e22ce]/88 shadow-[0_6px_18px_-4px_rgba(225,29,116,0.55),inset_0_1px_0_rgba(255,255,255,0.48)]'
                  : 'translate-x-[calc(100%+4px)] bg-gradient-to-r from-[#ec4899] via-[#f472b6] to-[#e11d74] shadow-[0_6px_18px_-4px_rgba(225,29,116,0.45),inset_0_1px_0_rgba(255,255,255,0.58)]'
              }`}
              aria-hidden="true"
            />

            <button
              type="button"
              onClick={() => onToggleThemeMode('night')}
              className={`group relative z-10 flex h-9 min-w-[88px] items-center justify-center gap-1.5 rounded-full px-3 text-[11px] font-bold uppercase tracking-[0.12em] transition-all duration-200 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ec4899] whitespace-nowrap sm:h-10 sm:min-w-[100px] sm:gap-2 sm:px-4 sm:text-xs sm:tracking-[0.14em] ${
                isNight ? 'text-white' : 'text-[#3f3f46] hover:text-[#18181b]'
              }`}
            >
              <Moon className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-rotate-12 group-hover:scale-110" />
              <span>Night</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleThemeMode('day')}
              className={`group relative z-10 flex h-9 min-w-[88px] items-center justify-center gap-1.5 rounded-full px-3 text-[11px] font-bold uppercase tracking-[0.12em] transition-all duration-200 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ec4899] whitespace-nowrap sm:h-10 sm:min-w-[100px] sm:gap-2 sm:px-4 sm:text-xs sm:tracking-[0.14em] ${
                !isNight ? 'text-white' : 'text-white/75 hover:text-white'
              }`}
            >
              <Sun className="h-3.5 w-3.5 transition-transform duration-300 group-hover:rotate-45 group-hover:scale-110" />
              <span>Day</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
