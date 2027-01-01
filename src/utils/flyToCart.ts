export function animateFlyToCart(
  sourceEl: HTMLElement | null,
  imageSrc: string,
  onArrive?: () => void
): void {
  if (typeof window === 'undefined' || !imageSrc) {
    onArrive?.();
    return;
  }

  const prefersReduced =
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced) {
    onArrive?.();
    return;
  }

  const targetEl = document.querySelector<HTMLElement>('[data-cart-target="true"]');
  if (!sourceEl || !targetEl) {
    onArrive?.();
    return;
  }

  const startRect = sourceEl.getBoundingClientRect();
  const endRect = targetEl.getBoundingClientRect();

  if (startRect.width === 0 || startRect.height === 0) {
    onArrive?.();
    return;
  }

  const cardSize = Math.min(Math.max(Math.min(startRect.width, startRect.height) * 0.9, 54), 108);
  const startCenterX = startRect.left + startRect.width / 2;
  const startCenterY = startRect.top + startRect.height / 2;
  const endCenterX = endRect.left + endRect.width / 2;
  const endCenterY = endRect.top + endRect.height / 2;

  // Control point for a graceful parabolic arc rising slightly toward the header
  const ctrlX = (startCenterX + endCenterX) / 2;
  const ctrlY =
    Math.min(startCenterY, endCenterY) -
    Math.max(96, Math.abs(endCenterY - startCenterY) * 0.32);

  const quad = (t: number) => {
    const u = 1 - t;
    return {
      x: u * u * startCenterX + 2 * u * t * ctrlX + t * t * endCenterX,
      y: u * u * startCenterY + 2 * u * t * ctrlY + t * t * endCenterY,
    };
  };

  // Emit subtle burst ring right where the card is picked up
  spawnRipple(startCenterX, startCenterY, 18, 66, 'rgba(96, 165, 250, 0.7)', 360);

  // Create floating rounded product card clone
  const flyer = document.createElement('div');
  flyer.setAttribute('aria-hidden', 'true');
  flyer.style.position = 'fixed';
  flyer.style.left = `${startCenterX - cardSize / 2}px`;
  flyer.style.top = `${startCenterY - cardSize / 2}px`;
  flyer.style.width = `${cardSize}px`;
  flyer.style.height = `${cardSize}px`;
  flyer.style.borderRadius = '18px';
  flyer.style.overflow = 'hidden';
  flyer.style.zIndex = '9999';
  flyer.style.pointerEvents = 'none';
  flyer.style.willChange = 'transform, opacity, border-radius';
  flyer.style.boxShadow =
    '0 22px 44px -10px rgba(37, 99, 235, 0.55), 0 0 0 2.5px rgba(255, 255, 255, 0.92), 0 0 24px rgba(236, 72, 153, 0.45)';
  flyer.style.background = '#111827';

  const img = document.createElement('img');
  img.src = imageSrc;
  img.alt = '';
  img.style.width = '100%';
  img.style.height = '100%';
  img.style.objectFit = 'cover';
  img.style.display = 'block';
  flyer.appendChild(img);

  // Subtle sheen overlay across the flying card
  const sheen = document.createElement('div');
  sheen.style.position = 'absolute';
  sheen.style.inset = '0';
  sheen.style.background =
    'linear-gradient(135deg, rgba(255,255,255,0.38) 0%, rgba(255,255,255,0) 45%, rgba(56,189,248,0.22) 100%)';
  flyer.appendChild(sheen);

  document.body.appendChild(flyer);

  // Build smooth sampled keyframes along the quadratic Bézier path
  const steps = 18;
  const keyframes: Keyframe[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = quad(t);
    const dx = p.x - startCenterX;
    const dy = p.y - startCenterY;

    // Brief anticipation pop on takeoff, then smooth shrink into cart badge
    let scale: number;
    if (t < 0.14) {
      scale = 1 + (t / 0.14) * 0.14;
    } else {
      const k = (t - 0.14) / 0.86;
      scale = 1.14 - k * 0.92;
    }

    const rotate = Math.sin(t * Math.PI) * -12 + t * 14;
    const opacity = t < 0.82 ? 1 : 1 - ((t - 0.82) / 0.18) * 0.72;
    const borderRadius = t < 0.45 ? '18px' : '9999px';

    keyframes.push({
      transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotate(${rotate.toFixed(1)}deg)`,
      opacity: Number(opacity.toFixed(3)),
      borderRadius,
      offset: t,
    });
  }

  const duration = 740;
  const trailTimers: number[] = [];
  const palette = ['#60a5fa', '#f472b6', '#a78bfa', '#38bdf8', '#ffffff'];

  // Spawn delicate sparkle trail dots following the arc
  const trailCount = 12;
  for (let i = 1; i <= trailCount; i++) {
    const frac = i / (trailCount + 1);
    const delay = Math.round(frac * duration * 0.9);
    const timerId = window.setTimeout(() => {
      const pt = quad(frac);
      const jitterX = (Math.random() - 0.5) * 14;
      const jitterY = (Math.random() - 0.5) * 14;
      spawnTrailDot(
        pt.x + jitterX,
        pt.y + jitterY,
        palette[i % palette.length],
        4 + Math.random() * 4
      );
    }, delay);
    trailTimers.push(timerId);
  }

  const animation = flyer.animate(keyframes, {
    duration,
    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    fill: 'forwards',
  });

  const cleanupTimers = () => {
    for (const id of trailTimers) window.clearTimeout(id);
  };

  animation.onfinish = () => {
    cleanupTimers();
    flyer.remove();

    // Arrival celebration: particle burst + expanding ring + spring bump on cart icon
    const arrivalRect = targetEl.getBoundingClientRect();
    const cx = arrivalRect.left + arrivalRect.width / 2;
    const cy = arrivalRect.top + arrivalRect.height / 2;

    spawnRipple(cx, cy, 16, 78, 'rgba(56, 189, 248, 0.9)', 520);
    spawnRipple(cx, cy, 10, 52, 'rgba(244, 114, 182, 0.85)', 420);
    spawnParticleBurst(cx, cy, 16, palette);

    targetEl.animate(
      [
        { transform: 'scale(1)' },
        { transform: 'scale(1.24)' },
        { transform: 'scale(0.94)' },
        { transform: 'scale(1.06)' },
        { transform: 'scale(1)' },
      ],
      {
        duration: 440,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      }
    );

    onArrive?.();
  };

  animation.oncancel = () => {
    cleanupTimers();
    flyer.remove();
  };
}

function spawnTrailDot(x: number, y: number, color: string, size: number) {
  const dot = document.createElement('span');
  dot.setAttribute('aria-hidden', 'true');
  dot.style.position = 'fixed';
  dot.style.left = `${x - size / 2}px`;
  dot.style.top = `${y - size / 2}px`;
  dot.style.width = `${size}px`;
  dot.style.height = `${size}px`;
  dot.style.borderRadius = '9999px';
  dot.style.background = color;
  dot.style.boxShadow = `0 0 10px ${color}`;
  dot.style.pointerEvents = 'none';
  dot.style.zIndex = '9998';
  document.body.appendChild(dot);

  const driftX = (Math.random() - 0.5) * 18;
  const driftY = (Math.random() - 0.5) * 18 - 8;

  const anim = dot.animate(
    [
      { transform: 'translate3d(0,0,0) scale(1)', opacity: 0.92 },
      { transform: `translate3d(${driftX}px, ${driftY}px, 0) scale(0.1)`, opacity: 0 },
    ],
    {
      duration: 420 + Math.random() * 140,
      easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
      fill: 'forwards',
    }
  );
  anim.onfinish = () => dot.remove();
  anim.oncancel = () => dot.remove();
}

function spawnRipple(
  cx: number,
  cy: number,
  startSize: number,
  endSize: number,
  color: string,
  duration: number
) {
  const ring = document.createElement('span');
  ring.setAttribute('aria-hidden', 'true');
  ring.style.position = 'fixed';
  ring.style.left = `${cx - startSize / 2}px`;
  ring.style.top = `${cy - startSize / 2}px`;
  ring.style.width = `${startSize}px`;
  ring.style.height = `${startSize}px`;
  ring.style.borderRadius = '9999px';
  ring.style.border = `2px solid ${color}`;
  ring.style.pointerEvents = 'none';
  ring.style.zIndex = '9997';
  document.body.appendChild(ring);

  const scaleTo = endSize / startSize;
  const anim = ring.animate(
    [
      { transform: 'scale(0.8)', opacity: 0.95 },
      { transform: `scale(${scaleTo.toFixed(2)})`, opacity: 0 },
    ],
    {
      duration,
      easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
      fill: 'forwards',
    }
  );
  anim.onfinish = () => ring.remove();
  anim.oncancel = () => ring.remove();
}

function spawnParticleBurst(cx: number, cy: number, count: number, palette: string[]) {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.28;
    const distance = 28 + Math.random() * 44;
    const size = 4 + Math.random() * 5;
    const color = palette[i % palette.length];
    const isSquare = i % 4 === 0;

    const p = document.createElement('span');
    p.setAttribute('aria-hidden', 'true');
    p.style.position = 'fixed';
    p.style.left = `${cx - size / 2}px`;
    p.style.top = `${cy - size / 2}px`;
    p.style.width = `${size}px`;
    p.style.height = `${size}px`;
    p.style.borderRadius = isSquare ? '2px' : '9999px';
    p.style.background = color;
    p.style.boxShadow = `0 0 8px ${color}`;
    p.style.pointerEvents = 'none';
    p.style.zIndex = '9999';
    document.body.appendChild(p);

    const tx = Math.cos(angle) * distance;
    const ty = Math.sin(angle) * distance + 6;
    const rot = isSquare ? Math.random() * 180 : 0;

    const anim = p.animate(
      [
        { transform: 'translate3d(0,0,0) scale(1) rotate(0deg)', opacity: 1 },
        {
          transform: `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(0.15) rotate(${rot.toFixed(0)}deg)`,
          opacity: 0,
        },
      ],
      {
        duration: 500 + Math.random() * 200,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
        fill: 'forwards',
      }
    );
    anim.onfinish = () => p.remove();
    anim.oncancel = () => p.remove();
  }
}
