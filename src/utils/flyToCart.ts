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

  const size = Math.min(Math.max(startRect.width * 0.82, 48), 96);
  const startX = startRect.left + startRect.width / 2 - size / 2;
  const startY = startRect.top + startRect.height / 2 - size / 2;
  const endX = endRect.left + endRect.width / 2 - size / 2;
  const endY = endRect.top + endRect.height / 2 - size / 2;

  // Lift upward along a curved parabolic arc before landing on the header cart button
  const midX = (startX + endX) / 2;
  const midY = Math.min(startY, endY) - Math.max(90, Math.abs(endY - startY) * 0.28);

  const flyer = document.createElement('img');
  flyer.src = imageSrc;
  flyer.alt = '';
  flyer.setAttribute('aria-hidden', 'true');
  flyer.style.position = 'fixed';
  flyer.style.left = `${startX}px`;
  flyer.style.top = `${startY}px`;
  flyer.style.width = `${size}px`;
  flyer.style.height = `${size}px`;
  flyer.style.objectFit = 'cover';
  flyer.style.borderRadius = '16px';
  flyer.style.zIndex = '9999';
  flyer.style.pointerEvents = 'none';
  flyer.style.boxShadow =
    '0 18px 36px -10px rgba(236, 72, 153, 0.55), 0 0 0 2px rgba(255, 255, 255, 0.85)';
  flyer.style.willChange = 'transform, opacity';

  document.body.appendChild(flyer);

  const dxMid = midX - startX;
  const dyMid = midY - startY;
  const dxEnd = endX - startX;
  const dyEnd = endY - startY;

  const animation = flyer.animate(
    [
      {
        transform: 'translate3d(0px, 0px, 0) scale(1) rotate(0deg)',
        opacity: 0.98,
        offset: 0,
      },
      {
        transform: `translate3d(${dxMid}px, ${dyMid}px, 0) scale(0.72) rotate(-10deg)`,
        opacity: 0.96,
        offset: 0.45,
      },
      {
        transform: `translate3d(${dxEnd}px, ${dyEnd}px, 0) scale(0.24) rotate(12deg)`,
        opacity: 0.28,
        offset: 1,
      },
    ],
    {
      duration: 680,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'forwards',
    }
  );

  animation.onfinish = () => {
    flyer.remove();
    onArrive?.();
  };
  animation.oncancel = () => {
    flyer.remove();
  };
}
