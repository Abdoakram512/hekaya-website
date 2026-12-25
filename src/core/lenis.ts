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

import { setJumping } from './scroll';
import { holdAutoPlay } from './autoplay';

/** First visible progress point per scene so chapter jumps never land on a dead black fade-in,
    and always before the narrator's second line, so she is heard from the start. */
const ENTRY_OFFSET: Record<string, number> = {
  '01': 0.03,
  '02': 0.14,
  '03': 0.04,
  '04': 0.05,
  '05': 0.1,
  '06': 0.07,
  '07': 0.04,
  '08': 0.09,
  '08b': 0.14,
  '09': 0.015,
  '11': 0.05,
  '10': 0.16,
};

/** Stops the scroll for a beat, then resumes. Deliberate wheel/swipe can break free early so it never feels frozen. */
export function pauseScroll(ms: number): Promise<void> {
  lenis.stop();
  document.body.classList.add('is-hold');
  return new Promise((resolve) => {
    let done = false;
    let wheelSum = 0;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchmove', onTouch);
      document.body.classList.remove('is-hold');
      lenis.start();
      resolve();
    };
    const onWheel = (e: WheelEvent) => {
      wheelSum += Math.abs(e.deltaY);
      if (wheelSum > 180) finish();
    };
    const onTouch = () => {
      wheelSum += 60;
      if (wheelSum > 180) finish();
    };
    const timer = window.setTimeout(finish, ms);
    window.setTimeout(() => {
      if (done) return;
      window.addEventListener('wheel', onWheel, { passive: true });
      window.addEventListener('touchmove', onTouch, { passive: true });
    }, 450);
  });
}

export function scrollToScene(id: string, immediate = false): void {
  const el = document.getElementById(`scene-${id}`);
  if (!el) return;
  const span = Math.max(0, el.offsetHeight - innerHeight);
  const beat = ENTRY_OFFSET[id] ?? 0.05;
  const targetY = el.offsetTop + span * beat;
  const duration = immediate ? 0 : 1.6;
  holdAutoPlay(duration * 1000 + 350);
  setJumping(true);
  lenis.start();
  lenis.scrollTo(targetY, {
    immediate,
    duration,
    force: true,
    lock: !immediate,
    onComplete: () => setJumping(false),
  });
  window.setTimeout(() => setJumping(false), duration * 1000 + 200);
}
