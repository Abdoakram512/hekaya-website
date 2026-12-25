/**
 * The film's picture box.
 * On computers the picture fills the screen. On phones and tablets the whole 16:9 picture is always shown:
 * across the full width when the phone is upright, at full height when it is on its side. Whatever is left
 * of the screen glows softly with the colours of the shot itself (`Glow`), so it still feels like one image.
 */
export const RATIO = 16 / 9;
export const frame = { x: 0, y: 0, w: innerWidth, h: innerHeight, whole: false, upright: false };
const listeners = new Set<() => void>();
export const onFrame = (fn: () => void): void => void listeners.add(fn);

const coarse = matchMedia('(pointer: coarse)');
let probe: HTMLElement;

function measure(): void {
  const W = document.documentElement.clientWidth;
  const H = probe.offsetHeight || innerHeight;
  const upright = H >= W;
  const sideways = !upright && W / H > RATIO + 0.02 && (H <= 520 || (coarse.matches && H <= 620));
  frame.upright = upright;
  frame.whole = upright || sideways;
  if (upright) {
    frame.w = W;
    frame.h = Math.round(W / RATIO);
    frame.x = 0;
    frame.y = Math.round(Math.max(64, H * 0.43 - frame.h / 2));
  } else if (sideways) {
    frame.h = H;
    frame.w = Math.round(H * RATIO);
    frame.x = Math.round((W - frame.w) / 2);
    frame.y = 0;
  } else Object.assign(frame, { x: 0, y: 0, w: W, h: H });
  const s = document.documentElement.style;
  for (const k of ['x', 'y', 'w', 'h'] as const) s.setProperty(`--f${k}`, `${frame[k]}px`);
  document.body.classList.toggle('is-whole', frame.whole);
  document.body.classList.toggle('is-upright', upright);
  document.body.classList.toggle('is-sideways', sideways);
  listeners.forEach((fn) => fn());
}

export function initFrame(): void {
  probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;width:0;height:100vh;height:100svh;visibility:hidden;pointer-events:none';
  document.body.appendChild(probe);
  measure();
  window.addEventListener('resize', measure);
  // on its side, the phone shows nothing but the film until it is touched
  let quiet = 0;
  const touched = () => {
    document.body.classList.remove('is-watching');
    clearTimeout(quiet);
    quiet = window.setTimeout(() => document.body.classList.add('is-watching'), 2600);
  };
  for (const ev of ['touchstart', 'pointerdown', 'keydown', 'orientationchange'] as const) window.addEventListener(ev, touched, { passive: true });
  touched();
}

/** Where a point of the 16:9 picture (fractions 0..1) falls inside the picture box, in px. */
export function inFrame(fx: number, fy: number): { x: number; y: number } {
  const k = Math.max(frame.w / RATIO, frame.h);
  const w = k * RATIO;
  return { x: (frame.w - w) / 2 + fx * w, y: (frame.h - k) / 2 + fy * k };
}

type Picture = HTMLVideoElement | HTMLImageElement | null | undefined;
const isReady = (s: Picture): s is HTMLVideoElement | HTMLImageElement =>
  !!s && (s instanceof HTMLVideoElement ? s.readyState >= 2 && s.videoWidth > 0 : s.complete && s.naturalWidth > 0);

/** The colours of the shot, spilled softly over the rest of a phone's screen. */
export class Glow {
  private readonly el = document.createElement('canvas');
  private readonly g: CanvasRenderingContext2D;
  private raf = 0;
  private last = 0;

  constructor(
    stage: HTMLElement,
    private readonly get: () => Picture,
  ) {
    this.el.className = 'film-glow';
    this.g = this.el.getContext('2d')!;
    stage.prepend(this.el);
  }

  on(on: boolean): void {
    cancelAnimationFrame(this.raf);
    if (on) this.raf = requestAnimationFrame(this.draw);
  }

  private draw = (t: number): void => {
    this.raf = requestAnimationFrame(this.draw);
    if (!frame.whole || t - this.last < 110) return;
    const s = this.get();
    if (!isReady(s)) return;
    this.last = t;
    const { el, g } = this;
    const [w, h] = frame.upright ? [24, 52] : [52, 24];
    if (el.width !== w) {
      el.width = w;
      el.height = h;
    }
    // shifted, see-through copies of the picture, large enough to cover: a wide blur that costs a phone almost nothing
    const H = Math.max(h, w / RATIO) * 1.5;
    const W = H * RATIO;
    g.globalAlpha = 0.13;
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4;
      const r = 1 + i * 0.75;
      g.drawImage(s, (w - W) / 2 + Math.cos(a) * r, (h - H) / 2 + Math.sin(a) * r, W, H);
    }
  };
}

let turnEl: HTMLElement | null = null;
/** On an upright phone: «turn it, the picture gets bigger». Where the browser allows, a tap does it. */
export function offerTurn(on: boolean): void {
  if (!turnEl) {
    if (!on || !frame.upright || !coarse.matches) return;
    turnEl = document.createElement('button');
    turnEl.className = 'turn';
    turnEl.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7.5" y="3" width="9" height="18" rx="2"/></svg><span>لفّ التليفون… الصورة هتكبر</span>';
    turnEl.addEventListener('click', async () => {
      try {
        await document.documentElement.requestFullscreen();
        await (screen.orientation as ScreenOrientation & { lock(o: string): Promise<void> }).lock('landscape');
      } catch {
        /* iPhone: the hint is enough, the phone turns by hand */
      }
    });
    document.body.appendChild(turnEl);
  }
  turnEl.classList.toggle('is-on', on);
}
