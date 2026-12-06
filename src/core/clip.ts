import { isPassing } from './scroll';
import type { ScrubSound } from './audio';

/**
 * A film clip that plays at its own natural speed once the story reaches it, instead of being
 * dragged frame by frame by the scroll. Its sound is locked to the picture (it starts when the
 * picture really starts moving, and follows every seek), so the two never drift apart.
 * The clip never jumps backwards on its own: it only re-syncs when the viewer scrolls back,
 * or races far ahead of it.
 */
export class Clip {
  private live = false;
  private lastK = 0;
  private wired: HTMLVideoElement | null = null;
  private lastT = 0;
  private kRate = 0; // how fast the story moves through this clip's range (per second)

  constructor(
    private readonly get: () => HTMLVideoElement | null | undefined,
    private readonly sound?: ScrubSound,
  ) {}

  private wire(v: HTMLVideoElement): void {
    if (this.wired === v) return;
    this.wired = v;
    const s = this.sound;
    if (!s) return;
    v.addEventListener('playing', () => {
      if (!this.live) return;
      s.setRate(v.playbackRate);
      s.startAt(v.currentTime);
    });
    v.addEventListener('seeked', () => this.live && !v.paused && s.startAt(v.currentTime));
    v.addEventListener('waiting', () => s.stop(120));
    v.addEventListener('pause', () => s.stop(350));
    v.addEventListener('ended', () => s.stop(400));
  }

  update(k: number, on: boolean): void {
    const v = this.get();
    if (!v) return;
    if (v.preload !== 'auto') v.preload = 'auto'; // its scene is here: load it fully now
    this.wire(v);
    const back = k < this.lastK - 0.12; // the viewer scrolled back
    const now = performance.now();
    const dt = (now - this.lastT) / 1000;
    if (dt > 0 && dt < 0.5 && k > this.lastK) this.kRate += ((k - this.lastK) / dt - this.kRate) * 0.15;
    this.lastT = now;
    this.lastK = k;
    if (!v.duration) return;
    const d = v.duration;
    // the story moved past the clip while it still plays: let it finish its last second naturally
    if (!on && k >= 1 && !v.paused && !v.ended && !isPassing()) return;
    if (!on || isPassing()) {
      if (!v.paused) v.pause();
      this.live = false;
      this.sound?.stop(350);
      // before its range: first frame; after it: last frame
      const hold = k <= 0 ? 0 : k >= 1 ? d - 0.05 : -1;
      if (hold >= 0 && Math.abs(v.currentTime - hold) > 0.15) v.currentTime = hold;
      return;
    }
    const want = Math.min(k * d, d - 0.05);
    if (!this.live) {
      this.live = true;
      this.lastK = k;
      if (Math.abs(v.currentTime - want) > 0.3) v.currentTime = want;
      if (v.currentTime < d - 0.1) void v.play().catch(() => undefined);
      return;
    }
    // stretch the clip a little (never below 0.85×, so voices stay natural) when the story lingers here, so it doesn't freeze early
    if (this.kRate > 0.005) {
      const left = (1 - k) / this.kRate;
      const rate = Math.max(0.85, Math.min(1, (d - v.currentTime) / Math.max(0.1, left)));
      if (Math.abs(v.playbackRate - rate) > 0.03) {
        v.playbackRate = rate;
        this.sound?.setRate(rate);
      }
    }
    if (back && v.currentTime - want > 0.4) {
      v.currentTime = want; // follow the viewer back
      if (v.paused) void v.play().catch(() => undefined);
    } else if (want - v.currentTime > 1.5) {
      v.currentTime = want; // the viewer raced ahead
      if (v.paused && want < d - 0.1) void v.play().catch(() => undefined);
    }
  }
}

/** Load the film's clips one after another in the background, so none has to buffer when its scene arrives. */
export function warmClips(): void {
  const vids = [...document.querySelectorAll<HTMLVideoElement>('video')].filter((v) => v.src.includes('/video/'));
  const next = () => {
    const v = vids.shift();
    if (!v) return;
    if (v.preload !== 'auto') v.preload = 'auto';
    if (v.readyState >= 4 || !v.paused) return next();
    const go = () => {
      v.removeEventListener('canplaythrough', go);
      setTimeout(next, 400);
    };
    v.addEventListener('canplaythrough', go);
    setTimeout(go, 15000); // never wait forever on one clip
    if (v.readyState < 2) v.load();
  };
  next();
}
