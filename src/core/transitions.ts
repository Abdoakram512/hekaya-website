import { getLenis } from './lenis';
import { play } from './audio';
import { isReduced } from './motion';
import { getActiveView, setView } from './three-stage';

/**
 * One transition for the whole film.
 *
 * Every scene's stage is pinned to the screen. Between two scenes the scroll used to slide one
 * picture up and the next one in (and several scenes covered that slide with long black).
 * Now, over that same stretch of scroll, the outgoing shot dissolves into the incoming one:
 * the old shot drifts back and softens, the new one settles in from a slight push, and a warm
 * light passes between them with a soft whoosh. Same length, same easing, everywhere.
 */

interface Gap {
  out: HTMLElement;
  in: HTMLElement;
  /** scroll position where the dissolve starts / ends */
  from: number;
  to: number;
  crossed: boolean;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2); // cubic in-out
let gaps: Gap[] = [];
let stages: { el: HTMLElement; from: number; to: number; three: boolean }[] = [];
let light: HTMLElement;
let lastSound = 0;

function measure() {
  const sections = [...document.querySelectorAll<HTMLElement>('section.scene')];
  const vh = innerHeight;
  stages = sections.map((s) => ({
    el: s.querySelector<HTMLElement>(':scope > .stage')!,
    // the scene owns the screen while it is pinned…
    from: s.offsetTop,
    to: s.offsetTop + s.offsetHeight - vh,
    three: s.id === 'scene-04' || s.id === 'scene-05',
  }));
  gaps = [];
  for (let i = 0; i < stages.length - 1; i++) {
    const a = stages[i];
    const b = stages[i + 1];
    // …and the next viewport-height of scroll (the old slide) becomes the dissolve
    gaps.push({ out: a.el, in: b.el, from: a.to, to: b.from, crossed: false });
  }
}

function apply() {
  const y = getLenis()?.scroll ?? scrollY;
  let flash = 0;
  for (const s of stages) {
    const on = y >= s.from - 1 && y <= s.to + 1;
    s.el.style.setProperty('--tx', '0');
    s.el.classList.toggle('is-shown', on);
    if (on) s.el.style.opacity = '1';
  }
  for (const g of gaps) {
    if (y <= g.from || y >= g.to) {
      g.crossed = y >= g.to;
      continue;
    }
    const t = ease((y - g.from) / Math.max(1, g.to - g.from));
    g.out.classList.add('is-shown');
    g.in.classList.add('is-shown');
    g.out.style.setProperty('--tx', String(t)); // 0 → 1: leaving
    g.in.style.setProperty('--tx', String(t - 1)); // -1 → 0: arriving
    g.out.style.opacity = '1';
    g.in.style.opacity = String(t);
    flash = Math.max(flash, Math.sin(Math.PI * t));
    // a soft whoosh once, as the light passes the middle of the dissolve
    const mid = t > 0.45 && t < 0.55;
    if (mid && performance.now() - lastSound > 1400) {
      lastSound = performance.now();
      play('audio/scenes/transition.mp3', null, { volume: 0.32 });
    }
  }
  light.style.opacity = String(flash * 0.55);

  // The shared WebGL canvas (scenes 04–05) follows the dissolve of those stages,
  // and stops rendering once neither of them is on screen.
  let three = 0;
  for (const s of stages) if (s.three && y >= s.from - 1 && y <= s.to + 1) three = 1;
  for (const g of gaps) {
    if (y <= g.from || y >= g.to) continue;
    const t = ease((y - g.from) / Math.max(1, g.to - g.from));
    if (stageOf(g.out)?.three) three = Math.max(three, 1 - t);
    if (stageOf(g.in)?.three) three = Math.max(three, t);
  }
  const canvas = document.querySelector<HTMLElement>('.three-canvas');
  if (canvas) canvas.style.opacity = getActiveView() ? String(three) : '';
  if (three === 0 && getActiveView()) setView(null);
}

const stageOf = (el: HTMLElement) => stages.find((s) => s.el === el);

export function initTransitions(): void {
  document.documentElement.classList.add('fx-dissolve');
  if (isReduced()) document.documentElement.classList.add('fx-dissolve--flat');
  light = document.createElement('div');
  light.className = 'xf-light';
  light.setAttribute('aria-hidden', 'true');
  document.body.appendChild(light);
  measure();
  apply();
  getLenis().on('scroll', apply);
  window.addEventListener('resize', () => {
    measure();
    apply();
  });
  // layout can change after media loads
  setTimeout(() => (measure(), apply()), 1500);
}

export const refreshTransitions = (): void => {
  measure();
  apply();
};
