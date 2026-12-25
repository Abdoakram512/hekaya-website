import type { ClipSound } from './audio';
import { isPassing } from './scroll';

/**
 * A film clip that plays at its own natural speed once the story reaches it, instead of being dragged
 * frame by frame by the scroll. Its sound starts with the first moving frame and then plays straight
 * through: no word is ever cut, repeated or stretched. If the picture stumbles, it is the (silent)
 * picture that hurries, or jumps, until it is back with the sound.
 */
interface ClipOpts {
  /** the shot keeps playing after its range until the clip ends (default: a hard cut) */
  linger?: boolean;
  /** jump ahead when the viewer is this many seconds further than the clip (default: never; a call is always heard) */
  follow?: number;
}

const clips = new Set<Clip>();
document.addEventListener('visibilitychange', () => clips.forEach((c) => c.hold(document.hidden)));
window.addEventListener('touchend', () => clips.forEach((c) => c.nudge()), { passive: true });

export class Clip {
  private live = false;
  private lastK = 0;
  private peak = 0;
  private rest: number | undefined;
  private stall: number | undefined;
  /** the picture is jumping forward to its sound */
  private caught = false;
  private wired: HTMLVideoElement | null = null;

  constructor(
    private readonly get: () => HTMLVideoElement | null | undefined,
    private readonly sound?: ClipSound,
    private readonly opts: ClipOpts = {},
  ) {
    clips.add(this);
  }

  /** Load the picture and its sound before the shot is reached. */
  warm(): void {
    this.sound?.warm();
    const v = this.get();
    if (v && v.preload !== 'auto') {
      v.preload = 'auto';
      if (v.readyState < 2) v.load();
    }
  }

  private wire(v: HTMLVideoElement): void {
    if (this.wired === v) return;
    this.wired = v;
    const s = this.sound;
    if (!s) return;
    const clock = () => v.currentTime;
    const begin = () => this.live && !v.paused && s.start(clock);
    v.addEventListener('playing', () => {
      clearTimeout(this.stall);
      if (!this.live) return;
      if (s.position() >= 0) return this.chase(v); // a short stumble: the sound went on, catch up with it
      // «playing» comes a little before the picture really moves: wait for its second frame
      if (!v.requestVideoFrameCallback) return begin();
      let went = false;
      const go = () => {
        if (went) return;
        went = true;
        begin();
      };
      v.requestVideoFrameCallback(() => v.requestVideoFrameCallback(go));
      setTimeout(go, 160);
    });
    v.addEventListener('seeked', () => {
      if (this.caught) this.caught = false;
      else begin();
    });
    v.addEventListener('waiting', () => {
      clearTimeout(this.stall);
      if (this.live) this.stall = window.setTimeout(() => this.live && s.stop(400), 2500);
    });
    v.addEventListener('timeupdate', () => this.live && !v.paused && !v.seeking && this.chase(v));
    v.addEventListener('pause', () => {
      clearTimeout(this.stall);
      if (this.live && !v.ended) s.stop(250); // at the end the last echo rings out
    });
  }

  /** keep the picture with its sound */
  private chase(v: HTMLVideoElement): void {
    const pos = this.sound!.position();
    const drift = pos - v.currentTime;
    if (pos >= 0 && drift > 0.7) {
      v.playbackRate = 1;
      if (pos > v.duration - 0.3) return;
      this.caught = true;
      v.currentTime = pos + 0.12;
    } else if (pos < 0 || drift < -0.7) {
      v.playbackRate = 1;
      this.sound!.keepWith(v.currentTime);
    } else v.playbackRate = Math.abs(drift) < 0.05 ? 1 : Math.min(1.35, Math.max(0.75, 1 + drift * 1.2));
  }

  private run(v: HTMLVideoElement): void {
    if (document.hidden || v.currentTime >= v.duration - 0.08) return;
    v.play().catch((e: DOMException) => {
      // phones in battery-saver mode refuse to start a video by themselves: the shot is still heard,
      // and the picture starts with the next touch
      if (e.name !== 'NotAllowedError' || !this.live) return;
      const t0 = performance.now() - v.currentTime * 1000;
      this.sound?.start(() => (performance.now() - t0) / 1000);
    });
  }

  /** a touch lets a blocked picture start */
  nudge(): void {
    const v = this.get();
    if (v && this.live && v.paused && !v.ended && this.lastK >= this.peak - 0.06) this.run(v);
  }

  /** the tab was hidden or shown */
  hold(hidden: boolean): void {
    const v = this.get();
    if (!v || !this.live) return;
    if (hidden) v.pause();
    else this.run(v);
  }

  /** k: 0..1 through the clip's scroll range; on: the scroll is inside that range */
  update(k: number, on: boolean): void {
    const v = this.get();
    if (!v) {
      // the picture isn't here (a missing file): the sound still tells the shot
      if (on && !this.live && !isPassing()) {
        const t0 = performance.now();
        this.sound?.start(() => (performance.now() - t0) / 1000);
      } else if (!on && this.live) this.sound?.stop(250);
      this.live = on && !isPassing();
      return;
    }
    this.wire(v);
    const back = k < this.lastK;
    const fromAfter = this.lastK >= 1;
    this.lastK = k;
    if (on && v.preload !== 'auto') this.warm();
    if (!v.duration) return;
    const d = v.duration;
    if (!on || isPassing()) {
      if (this.live && this.opts.linger && k >= 1 && !v.paused && !v.ended && !isPassing()) return;
      if (this.live) {
        this.live = false;
        clearTimeout(this.rest);
        this.sound?.stop(250);
        if (!v.paused) v.pause();
      }
      // before its range the clip waits on its first frame, after it on its last
      const hold = k <= 0 ? 0 : k >= 1 ? d - 0.05 : -1;
      if (hold >= 0 && !v.seeking && Math.abs(v.currentTime - hold) > 0.15) v.currentTime = hold;
      return;
    }
    const want = Math.min(k * d, d - 0.05);
    if (!this.live) {
      this.live = true;
      this.peak = k;
      const at = fromAfter || (this.opts.follow && want > this.opts.follow) ? want : 0;
      if (Math.abs(v.currentTime - at) > 0.12) v.currentTime = at;
      this.run(v);
      return;
    }
    if (back && k < this.peak - 0.06) {
      // the viewer scrolls back through the shot: the picture follows the hand, and plays on when it rests
      if (!v.paused) v.pause();
      if (want < v.currentTime && !v.seeking) v.currentTime = want;
      clearTimeout(this.rest);
      this.rest = window.setTimeout(() => {
        this.peak = this.lastK;
        if (this.live) this.run(v);
      }, 200);
      return;
    }
    this.peak = Math.max(this.peak, k);
    if (this.opts.follow && want - v.currentTime > this.opts.follow && !v.seeking) {
      v.currentTime = want;
      if (v.paused) this.run(v);
    }
  }

  stop(): void {
    this.live = false;
    clearTimeout(this.rest);
    clearTimeout(this.stall);
    const v = this.get();
    if (v && !v.paused) v.pause();
    this.sound?.stop(300);
  }
}

/** Load the film's clips one after another in the background, so none has to buffer when its scene arrives. */
export function warmClips(): void {
  const vids = [...document.querySelectorAll<HTMLVideoElement>('video')].filter((v) => v.src.includes('/video/'));
  const next = () => {
    const v = vids.shift();
    if (!v) return;
    if (v.readyState >= 4 || !v.paused) return next();
    let went = false;
    const go = () => {
      if (went) return;
      went = true;
      v.removeEventListener('canplaythrough', go);
      setTimeout(next, 300);
    };
    v.addEventListener('canplaythrough', go);
    setTimeout(go, 12000); // never wait forever on one clip
    v.preload = 'auto';
    if (v.readyState < 2) v.load();
  };
  next();
}
