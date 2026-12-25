import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { getLenis } from './lenis';
import { caption } from './subtitles';
import { voicePace } from './voice';

/**
 * The film plays itself: the page scrolls at each scene's story pace, and while the narrator speaks it
 * takes its speed from her, so every picture arrives with the word that belongs to it.
 * Scrolling, swiping or using the keyboard hands control to the visitor; the film carries on
 * by itself after they rest, or straight away with the play button.
 */

/** seconds each scene takes when the film plays itself (story pace) */
export const PACE: Record<string, number> = {
  '01': 32,
  '02': 8,
  '03': 28,
  '04': 16,
  '05': 26,
  '06': 32,
  '07': 25,
  '08': 26,
  '08b': 14,
  '09': 22,
  '11': 18,
  '10': 10,
};
export const TOTAL_RUNTIME = Object.values(PACE).reduce((a, b) => a + b, 0);
const DEFAULT_PACE = 22;
/** a visitor who scrolled gets the wheel back; the film resumes after they rest this long */
const RESUME_AFTER_MS = 9000;

let playing = false;
let wanted = false;
let lastInput = 0;
let pos = -1;
let speed = 0;
/** seconds a cut between two scenes takes when the film plays itself */
const CUT_SECONDS = 1.9;
let holdUntil = 0;

/** Cached scene metrics — updated only on resize / ScrollTrigger refresh (zero per-frame layout reflows). */
let cachedScenes: { id: string; top: number; height: number }[] = [];
let cachedMax = 1;
let cachedVh = innerHeight;

export function refreshAutoPlayMetrics(): void {
  cachedVh = innerHeight;
  cachedScenes = [...document.querySelectorAll<HTMLElement>('[id^="scene-"]')].map((el) => ({
    id: el.id.slice(6),
    top: el.offsetTop,
    height: el.offsetHeight,
  }));
  cachedMax = Math.max(1, document.documentElement.scrollHeight - cachedVh);
}

/** let another motion (a scene jump or interactive button) finish before the film carries on by itself */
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
  for (let i = 0; i < cachedScenes.length; i++) {
    const s = cachedScenes[i];
    if (mid >= s.top && mid < s.top + s.height) return s;
  }
  return cachedScenes[cachedScenes.length - 1] ?? null;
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

  refreshAutoPlayMetrics();
  window.addEventListener('resize', refreshAutoPlayMetrics);
  ScrollTrigger.addEventListener('refresh', refreshAutoPlayMetrics);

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
    const now = performance.now();
    const resting = now - lastInput > RESUME_AFTER_MS;
    const run = wanted && resting && now > holdUntil && !lenis.isStopped && !document.hidden;
    if (run !== playing) {
      playing = run;
      listeners.forEach((fn) => fn(run));
    }
    if (!run) {
      speed = 0;
      return;
    }
    const y = pos < 0 || Math.abs(lenis.scroll - pos) > 4 ? lenis.scroll : pos;
    const s = sceneAt(y);
    const room = s ? Math.max(1, s.height - cachedVh) : cachedVh;
    const natural = room / (s ? PACE[s.id] ?? DEFAULT_PACE : DEFAULT_PACE);
    const at = s ? (y - s.top) / room : 0;
    const her = voicePace();
    let target = natural;
    if (at >= 1) target = cachedVh / CUT_SECONDS;
    else if (s && her?.scene === s.id) {
      // arrive at the next line's moment exactly when this one ends
      const needed = Math.max(0, (her.to - at) * room) / her.left;
      target = needed <= natural * 1.35 ? needed : natural;
    }
    const dt = Math.min(deltaMs, 100) / 1000;
    speed += (target - speed) * Math.min(1, dt * 5);
    let step = speed * dt;
    // never slip past the moment she is still speaking about
    if (s && her?.scene === s.id && at < her.to) step = Math.min(step, Math.max(0, (her.to - at) * room));
    pos = Math.min(cachedMax, y + step);
    lenis.scrollTo(pos, { immediate: true, force: true });
    if (pos >= cachedMax - 1) setAutoPlay(false);
  });

  if (start) setAutoPlay(true);
}
