import { getLenis } from './lenis';
import { play } from './audio';
import { ASSETS } from './assets';
import { isReduced } from './motion';
import { getActiveView, setView } from './three-stage';

/**
 * Director's Cut transitions.
 * Instead of repeating one identical flash dissolve across all 11 cuts, each boundary uses
 * the cut grammar that fits its dramatic beat:
 * - smash (01→02): crisp dip-cut to black on the freeze-frame shock
 * - burn  (02→03): warm 35mm film-burn light leak into the 3-months-earlier flashback
 * - iris  (04→05): direct blackout bridge as the headset goes on (zero flash glare)
 * - dip   (08b→09, 09→11, 11→10): clean dip-to-black so portraits/titles never collide
 * - dissolve (others): soft cinematic cross-dissolve with subtle warm light
 */
type CutKind = 'smash' | 'burn' | 'iris' | 'dip' | 'dissolve';

const CUT_MAP: Record<string, CutKind> = {
  '01-02': 'smash',
  '02-03': 'burn',
  '04-05': 'iris',
  '08b-09': 'dip',
  '09-11': 'dip',
  '11-10': 'dip',
};

interface StageRec {
  id: string;
  el: HTMLElement;
  from: number;
  to: number;
  three: boolean;
  isLast: boolean;
}

interface Gap {
  out: HTMLElement;
  in: HTMLElement;
  outThree: boolean;
  inThree: boolean;
  kind: CutKind;
  from: number;
  to: number;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
let gaps: Gap[] = [];
let stages: StageRec[] = [];
let light: HTMLElement;
let cachedCanvas: HTMLElement | null = null;
let lastSound = 0;

function measure() {
  const sections = [...document.querySelectorAll<HTMLElement>('section.scene')];
  const vh = innerHeight;
  stages = sections.map((s, i) => ({
    id: s.id.slice(6),
    el: s.querySelector<HTMLElement>(':scope > .stage')!,
    from: s.offsetTop,
    to: s.offsetTop + Math.max(0, s.offsetHeight - vh),
    three: s.id === 'scene-04' || s.id === 'scene-05',
    isLast: i === sections.length - 1,
  }));
  gaps = [];
  for (let i = 0; i < stages.length - 1; i++) {
    const a = stages[i];
    const b = stages[i + 1];
    const kind = CUT_MAP[`${a.id}-${b.id}`] ?? 'dissolve';
    gaps.push({
      out: a.el,
      in: b.el,
      outThree: a.three,
      inThree: b.three,
      kind,
      from: a.to,
      to: b.from,
    });
  }
}

function apply() {
  const y = getLenis()?.scroll ?? scrollY;
  let flash = 0;
  let burnMode = false;
  let three = 0;

  for (let i = 0; i < stages.length; i++) {
    const s = stages[i];
    // Final scene stays pinned all the way to the bottom of the page (never unmounts to black on End)
    const on = s.isLast ? y >= s.from - 1 : y >= s.from - 1 && y <= s.to + 1;
    s.el.style.setProperty('--tx', '0');
    s.el.classList.toggle('is-shown', on);
    if (on) {
      s.el.style.opacity = '1';
      if (s.three) three = 1;
    }
  }

  for (let i = 0; i < gaps.length; i++) {
    const g = gaps[i];
    if (y <= g.from || y >= g.to) continue;
    const raw = (y - g.from) / Math.max(1, g.to - g.from);
    const t = ease(raw);

    if (g.kind === 'smash' || g.kind === 'dip' || g.kind === 'iris') {
      // First half fades outgoing cleanly to black; second half brings incoming cleanly from black.
      // Zero double-exposure overlap between portraits, titles, or headset blackout!
      if (raw < 0.5) {
        const k = ease(raw * 2);
        g.out.classList.add('is-shown');
        g.in.classList.remove('is-shown');
        g.out.style.setProperty('--tx', String(g.kind === 'smash' ? 0 : k * 0.5));
        g.out.style.opacity = String(1 - k);
        if (g.outThree) three = Math.max(three, 1 - k);
      } else {
        const k = ease((raw - 0.5) * 2);
        g.out.classList.remove('is-shown');
        g.in.classList.add('is-shown');
        g.in.style.setProperty('--tx', String(g.kind === 'smash' ? 0 : (k - 1) * 0.5));
        g.in.style.opacity = String(k);
        if (g.inThree) three = Math.max(three, k);
      }
      if (g.kind === 'iris' && raw > 0.45 && raw < 0.55 && performance.now() - lastSound > 1400) {
        lastSound = performance.now();
        play(ASSETS.audio.scene.headsetSeal, null, { volume: 0.5 });
      }
      continue;
    }

    // Dissolve or 35mm Film Burn
    g.out.classList.add('is-shown');
    g.in.classList.add('is-shown');
    g.out.style.setProperty('--tx', String(t));
    g.in.style.setProperty('--tx', String(t - 1));
    g.out.style.opacity = String(1 - t * 0.35);
    g.in.style.opacity = String(t);
    if (g.outThree) three = Math.max(three, 1 - t);
    if (g.inThree) three = Math.max(three, t);

    const pulse = Math.sin(Math.PI * t);
    if (g.kind === 'burn') {
      burnMode = true;
      flash = Math.max(flash, pulse * 0.85);
    } else {
      flash = Math.max(flash, pulse * 0.42);
    }

    const mid = t > 0.45 && t < 0.55;
    if (mid && performance.now() - lastSound > 1400) {
      lastSound = performance.now();
      play(g.kind === 'burn' ? ASSETS.audio.scene.filmBurn : 'audio/scenes/transition.mp3', null, {
        volume: g.kind === 'burn' ? 0.55 : 0.35,
      });
    }
  }

  light.classList.toggle('is-burn', burnMode);
  light.style.opacity = String(flash);

  if (!cachedCanvas || !cachedCanvas.isConnected) {
    cachedCanvas = document.querySelector<HTMLElement>('.three-canvas');
  }
  if (cachedCanvas) cachedCanvas.style.opacity = getActiveView() ? String(three) : '';
  if (three === 0 && getActiveView()) setView(null);
}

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
  // Keep bounds exact if any dynamic height changes after fonts/media load
  const app = document.getElementById('app');
  if (app && typeof ResizeObserver !== 'undefined') {
    let roTimer = 0;
    new ResizeObserver(() => {
      clearTimeout(roTimer);
      roTimer = window.setTimeout(() => {
        measure();
        apply();
      }, 120);
    }).observe(app);
  }
  setTimeout(() => (measure(), apply()), 1200);
}

export const refreshTransitions = (): void => {
  measure();
  apply();
};
