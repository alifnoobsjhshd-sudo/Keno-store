import { useEffect } from 'react';

/**
 * Global delegated liquid-glass interaction layer for every button across the app:
 * - Cursor-tracking refractive spotlight via CSS vars (--lx, --ly)
 * - Subtle tactile magnetic micro-pull (--mag-x, --mag-y)
 * - Ephemeral expanding liquid ripple clipped strictly to the button silhouette
 */
export function useLiquidButtonFX() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return;

    let activeBtn: HTMLButtonElement | null = null;
    let cachedRect: DOMRect | null = null;
    let moveRaf: number | null = null;
    let pendingEvent: { target: EventTarget | null; clientX: number; clientY: number } | null = null;

    const resetButton = (btn: HTMLButtonElement) => {
      btn.style.setProperty('--mag-x', '0px');
      btn.style.setProperty('--mag-y', '0px');
      btn.removeAttribute('data-liquid-hover');
    };

    const invalidateRect = () => {
      cachedRect = null;
    };

    const getEligibleButton = (target: EventTarget | null): HTMLButtonElement | null => {
      if (!(target instanceof Element)) return null;
      const btn = target.closest('button');
      if (!btn || btn.disabled) return null;
      return btn;
    };

    const flushPointerMove = () => {
      moveRaf = null;
      const payload = pendingEvent;
      pendingEvent = null;
      if (!payload) return;

      const btn = getEligibleButton(payload.target);

      if (activeBtn && activeBtn !== btn) {
        resetButton(activeBtn);
        activeBtn = null;
        cachedRect = null;
      }
      if (!btn) return;

      if (activeBtn !== btn || !cachedRect) {
        activeBtn = btn;
        cachedRect = btn.getBoundingClientRect();
      }
      const rect = cachedRect;
      if (rect.width === 0 || rect.height === 0) return;

      const x = payload.clientX - rect.left;
      const y = payload.clientY - rect.top;
      const px = (x / rect.width) * 100;
      const py = (y / rect.height) * 100;

      // Subtle magnetic drift — capped gently for big buttons, crisper on small icon controls
      const strength = rect.width < 120 ? 3.2 : 2.2;
      const magX = (x / rect.width - 0.5) * 2 * strength;
      const magY = (y / rect.height - 0.5) * 2 * Math.min(strength, 2.4);

      btn.style.setProperty('--lx', `${px.toFixed(1)}%`);
      btn.style.setProperty('--ly', `${py.toFixed(1)}%`);
      btn.style.setProperty('--mag-x', `${magX.toFixed(2)}px`);
      btn.style.setProperty('--mag-y', `${magY.toFixed(2)}px`);
      btn.setAttribute('data-liquid-hover', 'true');
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      pendingEvent = { target: e.target, clientX: e.clientX, clientY: e.clientY };
      if (moveRaf === null) {
        moveRaf = requestAnimationFrame(flushPointerMove);
      }
    };

    const onPointerLeave = () => {
      if (moveRaf !== null) {
        cancelAnimationFrame(moveRaf);
        moveRaf = null;
      }
      pendingEvent = null;
      cachedRect = null;
      if (activeBtn) {
        resetButton(activeBtn);
        activeBtn = null;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const btn = getEligibleButton(e.target);
      if (!btn) return;
      const rect = btn === activeBtn && cachedRect ? cachedRect : btn.getBoundingClientRect();
      // Skip tiny bare unstyled backdrop buttons (e.g. full-screen drawer dimmers)
      if (rect.width > window.innerWidth * 0.8 && rect.height > window.innerHeight * 0.8) {
        return;
      }

      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const size = Math.max(rect.width, rect.height) * 2.15;

      // Skip static-positioned buttons so ripples stay strictly clipped inside the button
      if (window.getComputedStyle(btn).position === 'static') {
        return;
      }

      // Reuse or create clipped ripple host inside button so external badges stay untouched
      let host = btn.querySelector<HTMLSpanElement>(':scope > .liquid-ripple-host');
      if (!host) {
        host = document.createElement('span');
        host.className = 'liquid-ripple-host';
        host.setAttribute('aria-hidden', 'true');
        btn.appendChild(host);
      }

      const ripple = document.createElement('span');
      const isBlue =
        btn.classList.contains('glass-btn-blue-liquid') ||
        btn.classList.contains('glass-btn-blue-liquid-active');
      ripple.className = isBlue ? 'liquid-ripple liquid-ripple-blue' : 'liquid-ripple';
      ripple.style.width = `${size}px`;
      ripple.style.height = `${size}px`;
      ripple.style.left = `${x - size / 2}px`;
      ripple.style.top = `${y - size / 2}px`;

      host.appendChild(ripple);

      const cleanup = () => ripple.remove();
      ripple.addEventListener('animationend', cleanup, { once: true });
      window.setTimeout(cleanup, 780);
    };

    document.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerdown', onPointerDown, { passive: true });
    document.documentElement.addEventListener('mouseleave', onPointerLeave, { passive: true });
    window.addEventListener('scroll', invalidateRect, { passive: true });
    window.addEventListener('resize', invalidateRect, { passive: true });

    return () => {
      if (moveRaf !== null) cancelAnimationFrame(moveRaf);
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerdown', onPointerDown);
      document.documentElement.removeEventListener('mouseleave', onPointerLeave);
      window.removeEventListener('scroll', invalidateRect);
      window.removeEventListener('resize', invalidateRect);
      if (activeBtn) resetButton(activeBtn);
    };
  }, []);
}
