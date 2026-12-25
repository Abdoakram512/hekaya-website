import { isPassing } from './scroll';

/**
 * Two lines at the bottom of the frame:
 * - the main line: what the narrator is saying, word for word, on her real timing (see voice.ts);
 * - the sound line: what is heard in the shot (a call, a bell, an alarm), so nothing in the
 *   film depends on hearing. When the narrator is silent it takes the main line's place.
 */
let wrap: HTMLElement;
let line: HTMLElement;
let sound: HTMLElement;
let timer: number | undefined;
let speaking = false;

export function initSubtitles(): void {
  wrap = document.createElement('div');
  wrap.className = 'subtitles';
  wrap.setAttribute('aria-live', 'polite');
  wrap.innerHTML = '<div class="subtitles__sound"></div><div class="subtitles__line"></div>';
  sound = wrap.querySelector('.subtitles__sound')!;
  line = wrap.querySelector('.subtitles__line')!;
  document.body.appendChild(wrap);
}

/** Hides the subtitles while the same words fill the screen (the freeze frame). */
export const suppressSubtitles = (on: boolean): void => void wrap?.classList.toggle('is-suppressed', on);

function put(el: HTMLElement, text: string): void {
  if (!el) return;
  if (text && el.textContent !== text) el.textContent = text;
  el.classList.toggle('is-on', !!text);
}

/** The narrator's words. An empty text clears the line. */
export function say(text: string): void {
  speaking = !!text;
  wrap?.classList.toggle('is-speaking', speaking);
  put(line, text);
}

/** A sound or an event in the shot. It never replaces the narrator's words. */
export function caption(text: string, ms = 3200): void {
  if (isPassing()) return;
  clearTimeout(timer);
  put(sound, text);
  if (ms > 0) timer = window.setTimeout(() => put(sound, ''), ms);
}

/** what was heard in a shot leaves the screen with that shot */
export function dropCaption(): void {
  clearTimeout(timer);
  put(sound, '');
}

export function clearSubtitles(): void {
  clearTimeout(timer);
  say('');
  put(sound, '');
}
