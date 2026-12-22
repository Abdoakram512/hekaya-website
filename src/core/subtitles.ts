import type { Howl } from 'howler';
import { exists, url } from './assets';
import { isLeavingForward, narrationVolume, playNarration } from './audio';
import { isPassing } from './scroll';

export interface Cue {
  start: number;
  end: number;
  text: string;
}

let wrapEl: HTMLElement;
let line: HTMLElement;
let raf = 0;
let manualTimer: number | undefined;
let currentHowl: Howl | null = null;
let token = 0;
let suppressed = false;

export function initSubtitles(): void {
  wrapEl = document.createElement('div');
  wrapEl.className = 'subtitles';
  wrapEl.setAttribute('aria-live', 'polite');
  line = document.createElement('div');
  line.className = 'subtitles__line';
  wrapEl.appendChild(line);
  document.body.appendChild(wrapEl);
}

/** Temporarily hides the subtitle pill (e.g. during freeze-frame typography that repeats the same line). */
export function suppressSubtitles(on: boolean): void {
  if (suppressed === on) return;
  suppressed = on;
  wrapEl?.classList.toggle('is-suppressed', on);
}

function show(text: string): void {
  if (line.textContent === text && line.classList.contains('is-on')) return;
  line.textContent = text;
  line.classList.toggle('is-on', !!text);
}

/** true while a narration clip is speaking (not paused, not finished) */
export const isNarrating = (): boolean => !!currentHowl && currentHowl.playing();

export function clearSubtitles(): void {
  cancelAnimationFrame(raf);
  if (manualTimer) clearTimeout(manualTimer);
  show('');
}

/** A subtitle without audio (silent moments, descriptions). */
export function caption(text: string, ms = 3200): void {
  if (isPassing()) return;
  // the narrator has the floor: on-screen captions never cut her subtitles
  if (isNarrating()) return;
  cancelAnimationFrame(raf);
  if (manualTimer) clearTimeout(manualTimer);
  show(text);
  if (ms > 0) manualTimer = window.setTimeout(() => show(''), ms);
}

/** Loads cues from JSON ({cues:[...]}) or WebVTT (edge-tts output). */
export async function loadCues(path: string): Promise<Cue[] | null> {
  const candidates = [path, path.replace(/\.json$/, '.vtt')];
  for (const p of candidates) {
    if (!(await exists(p))) continue;
    const txt = await fetch(url(p)).then((r) => r.text());
    if (p.endsWith('.json')) return (JSON.parse(txt).cues as Cue[]) ?? null;
    return parseVtt(txt);
  }
  return null;
}

function parseVtt(src: string): Cue[] {
  const toSec = (s: string) => {
    const parts = s.trim().replace(',', '.').split(':').map(Number);
    return parts.reduce((acc, n) => acc * 60 + n, 0);
  };
  const cues: Cue[] = [];
  for (const block of src.split(/\r?\n\r?\n/)) {
    const m = block.match(/([\d:.,]+)\s*-->\s*([\d:.,]+)[^\n]*\n([\s\S]+)/);
    if (m) cues.push({ start: toSec(m[1]), end: toSec(m[2]), text: m[3].trim() });
  }
  return cues;
}

/**
 * Narration with synced subtitles.
 * If the audio file exists, cues follow its playback time naturally — never cutting the
 * narrator off just because the viewer paused scrolling to listen and admire a frame.
 */
export async function narrate(audioPath: string, subsPath: string, fallback: Cue[]): Promise<void> {
  if (isPassing()) return;
  stopNarration();
  const mine = token;
  const howl = await playNarration(audioPath);
  const cues = (await loadCues(subsPath)) ?? fallback;
  if (mine !== token) {
    howl?.unload();
    return;
  }
  currentHowl = howl;
  const t0 = performance.now();
  let pausedByTab = false;
  let ended = false;
  howl?.once('end', () => (ended = true));
  const followTab = () => {
    if (!howl || ended) return;
    if (document.hidden && !pausedByTab) {
      pausedByTab = true;
      howl.pause();
    } else if (!document.hidden && pausedByTab) {
      pausedByTab = false;
      howl.volume(narrationVolume());
      howl.play();
    }
  };
  const tick = () => {
    if (mine !== token) return;
    followTab();
    if (ended) {
      show('');
      return;
    }
    const t = howl ? (howl.seek() as number) : (performance.now() - t0) / 1000;
    const cue = cues.find((c) => t >= c.start && t < c.end);
    show(cue ? cue.text : '');
    const last = cues[cues.length - 1];
    if (t < (last?.end ?? 0) + 0.25) raf = requestAnimationFrame(tick);
    else show('');
  };
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(tick);
}

export function stopNarration(): void {
  // a scene ending while she speaks lets her finish the sentence; the next voice line takes over softly
  if (isLeavingForward()) return;
  token++;
  cancelAnimationFrame(raf);
  if (currentHowl) {
    currentHowl.fade(currentHowl.volume() as number, 0, 700);
    const h = currentHowl;
    setTimeout(() => h.unload(), 750);
    currentHowl = null;
  }
  show('');
}

/** Builds evenly-paced cues from sentences (approx. 13 chars/second for Egyptian Arabic narration). */
export function paced(lines: string[], startAt = 0): Cue[] {
  let t = startAt;
  return lines.map((text) => {
    const d = Math.max(1.6, text.length / 13);
    const cue = { start: t, end: t + d, text };
    t += d + 0.25;
    return cue;
  });
}

/**
 * A narration beat tied to a scroll point: speaks once when the scene reaches `at`,
 * and is withdrawn if the reader scrolls back above it. Call the returned function from update(p).
 */
export function narrationBeat(audio: string, subs: string, lines: string[], at: number): ((p: number) => void) & { reset(): void } {
  let on = false;
  const fn = ((p: number) => {
    if (p >= at && !on && !isPassing()) {
      on = true;
      void narrate(audio, subs, paced(lines, 0.2));
    } else if (p < at && on) {
      on = false;
      stopNarration();
    }
  }) as ((p: number) => void) & { reset(): void };
  fn.reset = () => (on = false);
  return fn;
}
