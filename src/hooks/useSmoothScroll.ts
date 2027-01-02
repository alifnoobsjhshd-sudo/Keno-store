import { useEffect, useRef } from 'react';
import Lenis from 'lenis';

interface UseSmoothScrollOptions {
  enabled: boolean;
  paused?: boolean;
  routeKey: string;
}

export function useSmoothScroll({
  enabled,
  paused = false,
  routeKey,
}: UseSmoothScrollOptions) {
  const lenisRef = useRef<Lenis | null>(null);
  const smoothSkewRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const parallaxDirtyRef = useRef(true);

  useEffect(() => {
    parallaxDirtyRef.current = true;
  }, [routeKey]);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!enabled || prefersReducedMotion) {
      document.documentElement.style.removeProperty('--scroll-skew');
      document.documentElement.style.removeProperty('--scroll-velocity');
      return;
    }

    const lenis = new Lenis({
      duration: 1.25,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      orientation: 'vertical',
      gestureOrientation: 'vertical',
      smoothWheel: true,
      wheelMultiplier: 0.9,
      touchMultiplier: 1.05,
      syncTouch: false,
      autoRaf: false,
      prevent: (node) =>
        Boolean(
          node.closest(
            '[data-lenis-prevent], [role="dialog"], textarea, select, [contenteditable="true"]'
          )
        ),
    });

    lenisRef.current = lenis;
    document.documentElement.classList.add('lenis-active');

    let latestVelocity = 0;
    let lastWrittenSkew = '0.000';
    let lastWrittenProgress = -1;
    let scrollDirty = true;
    let parallaxNodes: { el: HTMLElement; speed: number }[] = [];

    const collectParallaxNodes = () => {
      const nodes = document.querySelectorAll<HTMLElement>('[data-parallax]');
      parallaxNodes = [];
      nodes.forEach((el) => {
        const speed = Number(el.dataset.parallax || 0);
        if (speed) parallaxNodes.push({ el, speed });
      });
      parallaxDirtyRef.current = false;
    };

    const updateParallaxNodes = () => {
      if (parallaxDirtyRef.current) collectParallaxNodes();
      const len = parallaxNodes.length;
      if (len === 0) return;

      const vh = window.innerHeight || 1;
      // Batch DOM reads before writes to avoid forced synchronous layout thrashing
      const shifts = new Array<number>(len);
      for (let i = 0; i < len; i++) {
        const item = parallaxNodes[i];
        const rect = item.el.getBoundingClientRect();
        const centerDist = rect.top + rect.height * 0.5 - vh * 0.5;
        const normalized = Math.max(-1.4, Math.min(1.4, centerDist / vh));
        shifts[i] = -normalized * item.speed * 90;
      }
      for (let i = 0; i < len; i++) {
        parallaxNodes[i].el.style.transform = `translate3d(0, ${shifts[i].toFixed(2)}px, 0)`;
      }
    };

    lenis.on('scroll', (e) => {
      latestVelocity = e.velocity;
      scrollDirty = true;
      const limit = Math.max(1, e.limit || 1);
      const progress = Math.max(0, Math.min(100, (e.scroll / limit) * 100));
      if (Math.abs(progress - lastWrittenProgress) >= 0.05) {
        lastWrittenProgress = progress;
        document.documentElement.style.setProperty('--scroll-progress', progress.toFixed(2));
      }
    });

    const raf = (time: number) => {
      lenis.raf(time);

      if (scrollDirty || parallaxDirtyRef.current) {
        updateParallaxNodes();
        scrollDirty = false;
      }

      // Gentle damped velocity skew for Lusion-style elastic momentum feel
      const clampedTarget = Math.max(-2.1, Math.min(2.1, latestVelocity * 0.055));
      smoothSkewRef.current += (clampedTarget - smoothSkewRef.current) * 0.1;
      latestVelocity *= 0.92;

      if (Math.abs(smoothSkewRef.current) < 0.008) {
        smoothSkewRef.current = 0;
      }

      const nextSkew = smoothSkewRef.current.toFixed(3);
      if (nextSkew !== lastWrittenSkew) {
        lastWrittenSkew = nextSkew;
        document.documentElement.style.setProperty('--scroll-skew', `${nextSkew}deg`);
      }

      rafRef.current = requestAnimationFrame(raf);
    };

    collectParallaxNodes();
    updateParallaxNodes();
    rafRef.current = requestAnimationFrame(raf);

    const onResize = () => {
      parallaxDirtyRef.current = true;
      scrollDirty = true;
    };
    window.addEventListener('resize', onResize, { passive: true });

    return () => {
      window.removeEventListener('resize', onResize);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      lenis.destroy();
      lenisRef.current = null;
      document.documentElement.classList.remove('lenis-active');
      document.documentElement.style.removeProperty('--scroll-skew');
      document.documentElement.style.removeProperty('--scroll-progress');
    };
  }, [enabled]);

  // Pause/resume Lenis when modals or drawers open
  useEffect(() => {
    const lenis = lenisRef.current;
    if (!lenis) return;
    if (paused) lenis.stop();
    else lenis.start();
  }, [paused]);

  // Observe [data-lusion-reveal] elements (including async-loaded product categories)
  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      document
        .querySelectorAll<HTMLElement>('[data-lusion-reveal]')
        .forEach((el) => el.classList.add('is-revealed'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const target = entry.target as HTMLElement;
            const delay = Number(target.dataset.revealDelay || 0);
            if (delay > 0) {
              target.style.transitionDelay = `${delay}ms`;
            }
            target.classList.add('is-revealed');
            observer.unobserve(target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
    );

    const observeNode = (el: HTMLElement) => {
      if (el.classList.contains('is-revealed')) return;
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.96 && rect.bottom > 0) {
        el.classList.add('is-revealed');
      } else {
        observer.observe(el);
      }
    };

    document
      .querySelectorAll<HTMLElement>('[data-lusion-reveal]')
      .forEach(observeNode);

    const mut = new MutationObserver((mutations) => {
      mutations.forEach((m) => {
        m.addedNodes.forEach((node) => {
          if (!(node instanceof HTMLElement)) return;
          if (node.hasAttribute('data-lusion-reveal')) {
            observeNode(node);
          }
          node
            .querySelectorAll<HTMLElement>('[data-lusion-reveal]')
            .forEach(observeNode);
        });
      });
    });

    mut.observe(document.body, { childList: true, subtree: true });

    return () => {
      mut.disconnect();
      observer.disconnect();
    };
  }, [routeKey]);

  const scrollTo = (target: string | number, immediate = false) => {
    const lenis = lenisRef.current;
    if (lenis) {
      if (typeof target === 'number') {
        lenis.scrollTo(target, immediate ? { immediate: true } : { duration: 1.35 });
      } else {
        const el = document.querySelector<HTMLElement>(target);
        if (el) {
          lenis.scrollTo(el, { duration: 1.35, offset: -12 });
        }
      }
      return;
    }

    if (typeof target === 'number') {
      window.scrollTo({ top: target, behavior: immediate ? 'auto' : 'smooth' });
    } else {
      document.querySelector(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return { scrollTo };
}
