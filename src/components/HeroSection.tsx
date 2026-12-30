import { useEffect, useRef } from 'react';
import { ArrowDown, ArrowUpRight, Moon, Sun } from 'lucide-react';
import { HERO_DUAL_IMAGES } from '../data/catalog';
import type { HeroThemeMode } from './Header';

interface HeroSectionProps {
  themeMode: HeroThemeMode;
  onToggleThemeMode: (mode: HeroThemeMode) => void;
  onExplore3D: () => void;
  onOpenLookbook: () => void;
}

// Compact 125px radius (250px diameter) feathered spotlight reveal
const REVEAL_RADIUS = 125;

export function HeroSection({
  themeMode,
  onToggleThemeMode,
  onExplore3D,
  onOpenLookbook,
}: HeroSectionProps) {
  const heroRef = useRef<HTMLElement | null>(null);
  const revealLayerRef = useRef<HTMLDivElement | null>(null);
  const haloRef = useRef<HTMLDivElement | null>(null);

  const isNight = themeMode === 'night';
  const backgroundSrc = isNight ? HERO_DUAL_IMAGES.night : HERO_DUAL_IMAGES.day;
  const revealSrc = isNight ? HERO_DUAL_IMAGES.day : HERO_DUAL_IMAGES.night;

  // High-frequency lerp state kept strictly outside React re-renders
  const targetPosRef = useRef({ x: 0, y: 0 });
  const currentPosRef = useRef({ x: 0, y: 0 });
  const isVisibleRef = useRef(false);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const applyMask = (x: number, y: number, visible: boolean) => {
      const revealEl = revealLayerRef.current;
      const haloEl = haloRef.current;
      if (revealEl) {
        if (visible) {
          const maskValue = `radial-gradient(circle ${REVEAL_RADIUS}px at ${x.toFixed(1)}px ${y.toFixed(1)}px, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 48%, rgba(0,0,0,0.68) 70%, rgba(0,0,0,0.2) 86%, rgba(0,0,0,0) 100%)`;
          revealEl.style.maskImage = maskValue;
          revealEl.style.webkitMaskImage = maskValue;
          revealEl.style.opacity = '1';
        } else {
          revealEl.style.opacity = '0';
        }
      }
      if (haloEl) {
        if (visible) {
          haloEl.style.transform = `translate3d(${(x - REVEAL_RADIUS).toFixed(1)}px, ${(y - REVEAL_RADIUS).toFixed(1)}px, 0)`;
          haloEl.style.opacity = '1';
        } else {
          haloEl.style.opacity = '0';
        }
      }
    };

    const tick = () => {
      const lerp = prefersReducedMotion ? 1 : 0.15;
      const dx = targetPosRef.current.x - currentPosRef.current.x;
      const dy = targetPosRef.current.y - currentPosRef.current.y;

      currentPosRef.current.x += dx * lerp;
      currentPosRef.current.y += dy * lerp;

      applyMask(currentPosRef.current.x, currentPosRef.current.y, isVisibleRef.current);

      if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2 || isVisibleRef.current) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };

    const startLoop = () => {
      if (rafRef.current === null) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    const el = heroRef.current;
    if (!el) return;

    const getLocalCoords = (clientX: number, clientY: number) => {
      const rect = el.getBoundingClientRect();
      return {
        x: clientX - rect.left,
        y: clientY - rect.top,
      };
    };

    const showAt = (clientX: number, clientY: number, snapIfHidden = false) => {
      const coords = getLocalCoords(clientX, clientY);
      targetPosRef.current = coords;
      if (!isVisibleRef.current || snapIfHidden) {
        currentPosRef.current = { ...coords };
      }
      isVisibleRef.current = true;
      startLoop();
    };

    const hideSpotlight = () => {
      isVisibleRef.current = false;
      applyMask(currentPosRef.current.x, currentPosRef.current.y, false);
    };

    const onPointerMove = (e: PointerEvent) => showAt(e.clientX, e.clientY, false);
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') showAt(e.clientX, e.clientY, true);
    };
    const onPointerLeave = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') hideSpotlight();
    };
    const onMouseLeave = () => hideSpotlight();
    const onTouchStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) showAt(t.clientX, t.clientY, true);
    };
    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) showAt(t.clientX, t.clientY, false);
    };

    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointerleave', onPointerLeave);
    el.addEventListener('mouseleave', onMouseLeave);
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: true });

    return () => {
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointerleave', onPointerLeave);
      el.removeEventListener('mouseleave', onMouseLeave);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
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
      {/* Background Image Layer */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#0d0a14]">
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

      {/* 125px Radius Cursor-Following Spotlight Reveal Layer */}
      <div
        ref={revealLayerRef}
        className="hero-spotlight-reveal pointer-events-none absolute inset-0 z-10 opacity-0 transition-opacity duration-200"
        aria-hidden="true"
      >
        <img
          key={`reveal-${themeMode}`}
          src={revealSrc}
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center"
        />
      </div>

      {/* Soft Feathered Glowing Rim Ring (250px diameter matching 125px radius) */}
      <div
        ref={haloRef}
        className="pointer-events-none absolute left-0 top-0 z-[11] h-[250px] w-[250px] rounded-full opacity-0 transition-opacity duration-200"
        style={{
          background: isNight
            ? 'radial-gradient(circle, rgba(255,255,255,0) 52%, rgba(255,255,255,0.28) 72%, rgba(244,114,182,0.26) 84%, rgba(255,255,255,0) 100%)'
            : 'radial-gradient(circle, rgba(225,29,116,0) 52%, rgba(236,72,153,0.34) 72%, rgba(147,51,234,0.22) 84%, rgba(0,0,0,0) 100%)',
        }}
        aria-hidden="true"
      />

      {/* Light edge scrims strictly on far left & far right edges for sharp readability */}
      <div
        className="pointer-events-none absolute inset-y-0 left-0 z-[12] w-[36%] transition-opacity duration-500"
        style={{
          background: isNight
            ? 'linear-gradient(90deg, rgba(12,8,20,0.62) 0%, rgba(12,8,20,0) 100%)'
            : 'linear-gradient(90deg, rgba(255,255,255,0.68) 0%, rgba(255,255,255,0) 100%)',
        }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-y-0 right-0 z-[12] w-[36%] transition-opacity duration-500"
        style={{
          background: isNight
            ? 'linear-gradient(270deg, rgba(12,8,20,0.62) 0%, rgba(12,8,20,0) 100%)'
            : 'linear-gradient(270deg, rgba(255,255,255,0.68) 0%, rgba(255,255,255,0) 100%)',
        }}
        aria-hidden="true"
      />

      {/* Foreground Symmetrical Layout — Equal Elements on Left & Right Only, Center 100% Open */}
      <div className="relative z-20 mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-between px-5 pb-7 pt-24 sm:px-8 sm:pb-9 sm:pt-28 lg:px-12">
        <div className="my-auto flex w-full items-center justify-between gap-6">
          {/* LEFT SIDE (equal symmetry) */}
          <div className="flex flex-col items-start text-left">
            <span
              className={`text-[11px] font-bold uppercase tracking-[0.26em] transition-colors duration-300 ${
                isNight ? 'text-[#f9a8d4]' : 'text-[#be185d]'
              }`}
            >
              Drop 01
            </span>
            <h1
              className={`font-display mt-2 text-[clamp(2.2rem,5vw,4.6rem)] font-black italic leading-[0.9] tracking-[-0.035em] transition-colors duration-300 ${
                isNight ? 'text-white' : 'text-[#18181b]'
              }`}
            >
              Keno
              <br />
              <span className={isNight ? 'text-[#f472b6]' : 'text-[#e11d74]'}>
                {isNight ? 'Afterglow' : 'Horizon'}
              </span>
            </h1>
            <button
              type="button"
              onClick={onExplore3D}
              className="group glass-btn glass-btn-rose mt-6 inline-flex h-11 items-center gap-2 rounded-2xl px-5 text-xs font-bold uppercase tracking-[0.14em] whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-white sm:h-12 sm:px-6"
            >
              <span>3D Models</span>
              <ArrowDown className="h-4 w-4 group-hover:translate-y-0.5" />
            </button>
          </div>

          {/* RIGHT SIDE (exact mirror symmetry, no featured price card) */}
          <div className="flex flex-col items-end text-right">
            <span
              className={`text-[11px] font-bold uppercase tracking-[0.26em] transition-colors duration-300 ${
                isNight ? 'text-[#f9a8d4]' : 'text-[#be185d]'
              }`}
            >
              Cotton-Linen
            </span>
            <div
              className={`font-display mt-2 text-[clamp(2.2rem,5vw,4.6rem)] font-black italic leading-[0.9] tracking-[-0.035em] transition-colors duration-300 ${
                isNight ? 'text-white' : 'text-[#18181b]'
              }`}
            >
              Coastal
              <br />
              <span className={isNight ? 'text-[#f472b6]' : 'text-[#e11d74]'}>
                {isNight ? 'Studio' : 'Wear'}
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenLookbook}
              className={`group glass-btn mt-6 inline-flex h-11 items-center gap-2 rounded-2xl px-5 text-xs font-bold uppercase tracking-[0.14em] whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ec4899] sm:h-12 sm:px-6 ${
                isNight ? 'glass-btn-night' : 'glass-btn-day'
              }`}
            >
              <span>Lookbook</span>
              <ArrowUpRight className="h-4 w-4 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </button>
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
              className={`group relative z-10 flex h-10 min-w-[100px] items-center justify-center gap-2 rounded-full px-4 text-xs font-bold uppercase tracking-[0.14em] transition-all duration-200 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ec4899] whitespace-nowrap ${
                isNight ? 'text-white' : 'text-[#3f3f46] hover:text-[#18181b]'
              }`}
            >
              <Moon className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-rotate-12 group-hover:scale-110" />
              <span>Night</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleThemeMode('day')}
              className={`group relative z-10 flex h-10 min-w-[100px] items-center justify-center gap-2 rounded-full px-4 text-xs font-bold uppercase tracking-[0.14em] transition-all duration-200 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ec4899] whitespace-nowrap ${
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
