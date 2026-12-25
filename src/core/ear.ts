import { muffle } from './audio';

/**
 * «اسمع زي مريم» — press and hold to hear (and see) the shot the way Mariam does.
 */
let btn: HTMLButtonElement;
let held = false;

const hold = (on: boolean) => {
  if (held === on) return;
  held = on;
  btn.classList.toggle('is-held', on);
  btn.setAttribute('aria-pressed', String(on));
  muffle(on ? 1 : 0, on ? 260 : 420);
};

export function initEar(): void {
  btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ear';
  btn.setAttribute('aria-pressed', 'false');
  btn.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9a5 5 0 0 1 10 0c0 3.2-3 4-3.4 6.8-.3 2-1.5 3.2-3.1 3.2A3 3 0 0 1 7.5 16"/><path d="M10 9.2a2 2 0 0 1 4 0c0 1.4-1.6 1.7-1.8 3.2"/></svg><span>دوس مطوّل… واسمع زي مريم</span>';
  btn.addEventListener('pointerdown', (e) => {
    btn.setPointerCapture(e.pointerId);
    hold(true);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'] as const) btn.addEventListener(ev, () => hold(false));
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      hold(true);
    }
  });
  btn.addEventListener('keyup', () => hold(false));
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  document.body.appendChild(btn);
}

export const ear = {
  get held(): boolean {
    return held;
  },
  offer(on: boolean): void {
    if (!on) hold(false);
    btn.classList.toggle('is-on', on);
    btn.tabIndex = on ? 0 : -1;
  },
};
