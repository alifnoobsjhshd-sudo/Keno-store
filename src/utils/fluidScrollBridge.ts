export interface ScrollMetrics {
  scroll: number;
  limit: number;
  velocity: number;
  progress: number;
  direction: number;
}

type ScrollListener = (metrics: ScrollMetrics) => void;

const listeners = new Set<ScrollListener>();

export const fluidScrollBridge = {
  emit(metrics: ScrollMetrics) {
    listeners.forEach((fn) => fn(metrics));
  },
  subscribe(fn: ScrollListener) {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
};
