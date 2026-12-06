import { isPassing } from './scroll';

/**
 * A film clip that plays at its own natural speed once the story reaches it,
 * instead of being dragged frame by frame by the scroll (which looks heavy and jerky).
 * The scroll only decides *when* it plays; it re-syncs only if the viewer jumps far.
 */
export class Clip {
  private live = false;
  constructor(private readonly get: () => HTMLVideoElement | null | undefined) {}

  update(k: number, on: boolean): void {
    const v = this.get();
    if (!v) return;
    if (v.preload !== 'auto') v.preload = 'auto'; // its scene is here: load it fully now
    if (!v.duration) return;
    const d = v.duration;
    if (!on || isPassing()) {
      if (!v.paused) v.pause();
      this.live = false;
      // before its range: first frame; after it: last frame
      const hold = k <= 0 ? 0 : k >= 1 ? d - 0.05 : -1;
      if (hold >= 0 && Math.abs(v.currentTime - hold) > 0.15) v.currentTime = hold;
      return;
    }
    const want = k * d;
    if (!this.live) {
      this.live = true;
      if (Math.abs(v.currentTime - want) > 0.3) v.currentTime = Math.min(want, d - 0.05);
      if (v.currentTime < d - 0.1) void v.play().catch(() => undefined);
      return;
    }
    // the viewer jumped (scrolled fast, or went back): meet them there
    if (Math.abs(v.currentTime - want) > Math.max(1.2, d * 0.35)) {
      v.currentTime = Math.min(want, d - 0.05);
      if (v.paused && v.currentTime < d - 0.1) void v.play().catch(() => undefined);
    }
  }
}
