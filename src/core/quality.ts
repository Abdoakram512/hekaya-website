/**
 * Adaptive quality. Phones and weaker machines get a lighter film: a lower 3D pixel ratio,
 * a slower pre-computed grain, and no heavy CSS blur. If the frame rate still drops while
 * the film plays, quality steps down once more at runtime.
 */
type Nav = Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
const nav = navigator as Nav;

export const isMobile = matchMedia('(pointer: coarse)').matches || innerWidth < 820;
const weak = (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4 || !!nav.connection?.saveData;

export let tier: 0 | 1 | 2 = isMobile || weak ? 1 : 0; // 0 = full, 1 = light, 2 = minimal
const listeners: ((t: number) => void)[] = [];
export const onTier = (fn: (t: number) => void) => listeners.push(fn);

const applyClass = () => {
  document.body.classList.toggle('q-light', tier >= 1);
  document.body.classList.toggle('q-min', tier >= 2);
};

export const pixelRatio = () => Math.min(devicePixelRatio, tier === 0 ? 2 : tier === 1 ? 1.5 : 1);

export function initQuality(): void {
  applyClass();
  // watch real frame times; step down once if the film is struggling
  let frames = 0;
  let slow = 0;
  let last = performance.now();
  const tick = (t: number) => {
    const dt = t - last;
    last = t;
    if (document.visibilityState === 'visible' && dt < 250) {
      frames++;
      if (dt > 28) slow++;
      if (frames >= 180) {
        if (slow / frames > 0.35 && tier < 2) {
          tier = (tier + 1) as 1 | 2;
          applyClass();
          listeners.forEach((fn) => fn(tier));
        }
        frames = slow = 0;
      }
    }
    if (tier < 2) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
