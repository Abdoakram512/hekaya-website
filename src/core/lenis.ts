import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const DEFAULT_LERP = 0.1;
let lenis: Lenis;
let velocity = 0;
const velocityListeners = new Set<(v: number) => void>();

export function initLenis(): Lenis {
  lenis = new Lenis({ lerp: DEFAULT_LERP, smoothWheel: true, syncTouch: false, wheelMultiplier: 1.35, touchMultiplier: 1.6 });

  // Lenis is driven by GSAP's ticker so ScrollTrigger and Lenis share one clock.
  lenis.on('scroll', (e: Lenis) => {
    velocity = e.velocity;
    ScrollTrigger.update();
    velocityListeners.forEach((fn) => fn(velocity));
  });
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  return lenis;
}

export const getLenis = (): Lenis => lenis;
export const getVelocity = (): number => velocity;

export function onVelocity(fn: (v: number) => void): () => void {
  velocityListeners.add(fn);
  return () => velocityListeners.delete(fn);
}

/** Per-scene "feel": lower lerp = heavier, more tense scroll. */
export function setLerp(value: number = DEFAULT_LERP): void {
  lenis.options.lerp = value;
}

/** Stops the scroll for a beat, then resumes. Used for freeze frames. */
export function pauseScroll(ms: number): Promise<void> {
  lenis.stop();
  return new Promise((resolve) =>
    setTimeout(() => {
      lenis.start();
      resolve();
    }, ms),
  );
}

export function scrollToScene(id: string, immediate = false): void {
  const el = document.getElementById(`scene-${id}`);
  if (!el) return;
  lenis.scrollTo(el, { immediate, duration: immediate ? 0 : 2.2, force: true });
}
