import { gsap } from 'gsap';
import { getLenis } from './lenis';
import { caption, isNarrating } from './subtitles';

/**
 * The film plays itself: the page scrolls at each scene's story pace, so the narration,
 * the clips and their sound move together without the visitor having to scroll.
 * Scrolling, swiping or using the keyboard hands control to the visitor; the film carries on
 * by itself after they rest, or straight away with the play button.
 */

/** seconds each scene takes when the film plays itself (story pace) */
const PACE: Record<string, number> = {
  '01': 36,
  '02': 9,
  '03': 32,
  '04': 19,
  '05': 28,
  '06': 36,
  '07': 28,
  '08': 28,
  '08b': 18,
  '09': 30,
  '10': 11,
  '11': 22,
};
const DEFAULT_PACE = 24;
/** a visitor who scrolled gets the wheel back; the film resumes after they rest this long */
const RESUME_AFTER_MS = 9000;

let playing = false;
let wanted = false;
let lastInput = 0;
let pos = -1;
let ease = 1;
let holdUntil = 0;
/** let another motion (a scene jump) finish before the film carries on by itself */
export function holdAutoPlay(ms: number): void {
  holdUntil = performance.now() + ms;
  pos = -1;
}
let btn: HTMLButtonElement | null = null;
const listeners = new Set<(on: boolean) => void>();

const ICON_PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg>';
const ICON_PAUSE = '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>';

function sceneAt(y: number): { id: string; top: number; height: number } | null {
  const mid = y + 2;
  for (const el of document.querySelectorAll<HTMLElement>('[id^="scene-"]')) {
    const top = el.offsetTop;
    if (mid >= top && mid < top + el.offsetHeight) return { id: el.id.slice(6), top, height: el.offsetHeight };
  }
  return null;
}

function sync() {
  if (!btn) return;
  btn.innerHTML = wanted ? ICON_PAUSE : ICON_PLAY;
  btn.setAttribute('aria-label', wanted ? 'إيقاف التشغيل التلقائي' : 'تشغيل الفيلم تلقائي');
  btn.setAttribute('aria-pressed', String(wanted));
  btn.classList.toggle('is-on', wanted);
}

export const isAutoPlaying = (): boolean => playing;
export function onAutoPlay(fn: (on: boolean) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setAutoPlay(on: boolean): void {
  wanted = on;
  lastInput = 0;
  pos = -1;
  sync();
}

function userTookOver() {
  if (!wanted) return;
  lastInput = performance.now();
  pos = -1;
}

export function initAutoPlay(start = false): void {
  const wrap = document.querySelector('.controls');
  btn = document.createElement('button');
  btn.className = 'ctrl ctrl--play';
  btn.addEventListener('click', () => {
    setAutoPlay(!wanted);
    if (wanted) caption('الفيلم شغّال لوحده… اسكرول في أي وقت وخد التحكم.', 3200);
  });
  wrap?.prepend(btn);
  sync();

  window.addEventListener('wheel', userTookOver, { passive: true });
  window.addEventListener('pointerdown', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('.timeline') && !t.closest('.scene-nav')) userTookOver();
  });
  window.addEventListener('touchstart', userTookOver, { passive: true });
  window.addEventListener('keydown', (e) => {
    if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' ', 'End', 'Home'].includes(e.key)) userTookOver();
  });

  gsap.ticker.add((_t, deltaMs) => {
    const lenis = getLenis();
    const resting = performance.now() - lastInput > RESUME_AFTER_MS;
    const run = wanted && resting && performance.now() > holdUntil && !lenis.isStopped && !document.hidden;
    if (run !== playing) {
      playing = run;
      listeners.forEach((fn) => fn(run));
    }
    if (!run) return;
    // someone else moved the page (a chapter jump, a gate): carry on from there
    const y = pos < 0 || Math.abs(lenis.scroll - pos) > 4 ? lenis.scroll : pos;
    const s = sceneAt(y);
    const room = s ? Math.max(1, s.height - innerHeight) : innerHeight;
    // while the narrator speaks the film slows right down, so no beat runs ahead of her words
    // the change of pace is eased, never a jolt
    const target = isNarrating() ? 0.5 : 1;
    ease += (target - ease) * Math.min(1, deltaMs / 600);
    const speed = (room / (s ? PACE[s.id] ?? DEFAULT_PACE : DEFAULT_PACE)) * ease;
    const max = document.documentElement.scrollHeight - innerHeight;
    // never leave a scene in the middle of the narrator's sentence: wait for her at its last frame
    const atEnd = s ? (y - s.top) / room >= 0.985 : false;
    const step = atEnd && isNarrating() ? 0 : (speed * Math.min(deltaMs, 100)) / 1000;
    pos = Math.min(max, y + step);
    lenis.scrollTo(pos, { immediate: true, force: true });
    void y;
    if (pos >= max - 1) setAutoPlay(false);
  });

  if (start) setAutoPlay(true);
}
