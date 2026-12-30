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

    const resetButton = (btn: HTMLButtonElement) => {
      btn.style.setProperty('--mag-x', '0px');
      btn.style.setProperty('--mag-y', '0px');
      btn.removeAttribute('data-liquid-hover');
    };

    const getEligibleButton = (target: EventTarget | null): HTMLButtonElement | null => {
      if (!(target instanceof Element)) return null;
      const btn = target.closest('button');
      if (!btn || btn.disabled) return null;
      return btn;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const btn = getEligibleButton(e.target);

      if (activeBtn && activeBtn !== btn) {
        resetButton(activeBtn);
        activeBtn = null;
      }
      if (!btn) return;

      activeBtn = btn;
      const rect = btn.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const px = (x / rect.width) * 100;
      const py = (y / rect.height) * 100;

      // Subtle magnetic drift — capped gently for big buttons, crisper on small icon controls
      const strength = rect.width < 120 ? 3.2 : 2.2;
      const magX = ((x / rect.width) - 0.5) * 2 * strength;
      const magY = ((y / rect.height) - 0.5) * 2 * Math.min(strength, 2.4);

      btn.style.setProperty('--lx', `${px.toFixed(1)}%`);
      btn.style.setProperty('--ly', `${py.toFixed(1)}%`);
      btn.style.setProperty('--mag-x', `${magX.toFixed(2)}px`);
      btn.style.setProperty('--mag-y', `${magY.toFixed(2)}px`);
      btn.setAttribute('data-liquid-hover', 'true');
    };

    const onPointerLeave = () => {
      if (activeBtn) {
        resetButton(activeBtn);
        activeBtn = null;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const btn = getEligibleButton(e.target);
      if (!btn) return;
      // Skip tiny bare unstyled backdrop buttons (e.g. full-screen drawer dimmers)
      const rect = btn.getBoundingClientRect();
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

    return () => {
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerdown', onPointerDown);
      document.documentElement.removeEventListener('mouseleave', onPointerLeave);
      if (activeBtn) resetButton(activeBtn);
    };
  }, []);
}
