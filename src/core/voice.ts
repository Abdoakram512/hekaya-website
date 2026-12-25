import { audioRunning, duck, ensureCtx, getSound, soundDelay, startBuffer, type Take } from './audio';
import { isPassing } from './scroll';
import { say } from './subtitles';

/**
 * The narrator, locked to the scroll line by line.
 *
 * Each sentence belongs to a moment of its scene (`at`, scene progress 0..1). It is spoken when the scroll
 * reaches that moment, and the recording waits in the pause after it until the next moment comes.
 * - The film plays by itself: the scroll takes its speed from her (see `voicePace`), so picture and words arrive together.
 * - The viewer scrolls fast: she finishes the sentence, or stops at the next breath, then joins at the right one.
 * - The viewer scrolls back: she stops at the next breath, and says the line again when they return to it.
 * A word is never cut, and two sentences are never heard at once.
 */
export interface Line {
  /** scene progress (0..1) where the line belongs */
  at: number;
  /** where the line really starts and ends in the recording, in seconds */
  start: number;
  end: number;
  text: string;
  /** silent moments inside the line (seconds), where it may be left without clipping a word */
  breaks?: readonly (readonly [number, number])[];
  /** the self-playing film doesn't go past this progress before the line ends (default: the next line's `at`) */
  until?: number;
}

const LEAD_IN = 0.05;
const TAIL = 0.14;
/** the shortest breath between two lines spoken back to back */
const BREATH = 0.28;

const voices = new Set<Voice>();
let floor: Voice | null = null; // whoever is speaking now
let ticking = 0;
let last = 0;

function tick(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  for (const v of voices) v.step(dt);
  ticking = voices.size ? requestAnimationFrame(tick) : 0;
}
function run(v: Voice): void {
  voices.add(v);
  if (!ticking) {
    last = performance.now();
    ticking = requestAnimationFrame(tick);
  }
}

export class Voice {
  private p = 0;
  private done = -1; // last line already told (or passed)
  private now = -1; // line being told
  private take: Take | null = null;
  private from = 0; // recording time when the take started
  private silent = 0; // clock used when the browser gives no sound: subtitles still run on time
  private buffer: AudioBuffer | null = null;
  private asked = 0;
  private closing = false;
  private fresh = true;
  private cues: { t: number; run: () => void; fired: boolean }[] = [];

  constructor(
    readonly scene: string,
    private readonly path: string,
    private readonly lines: readonly Line[],
    /** where the self-playing film may stand while the last line is told */
    private readonly until = 0.985,
  ) {}

  /** Decode the recording before its scene arrives. */
  warm(): void {
    if (this.buffer) return;
    void getSound(this.path).then((b) => (this.buffer = b));
  }

  /** Run something on a word (seconds into the recording). */
  cue(t: number, fn: () => void): this {
    this.cues.push({ t, run: fn, fired: false });
    return this;
  }

  /** Call from the scene's update(p). */
  update(p: number, dir = 1): void {
    if (isPassing()) return;
    this.p = p;
    this.closing = false;
    if (this.fresh) {
      this.fresh = false;
      if (dir < 0) this.done = this.due(); // coming back into the scene from its end: it was all told already
    }
    if (!this.buffer && !this.asked) {
      this.asked = performance.now();
      this.warm();
    }
    run(this);
  }

  /** The scene is over: she finishes her sentence, then leaves the floor. */
  leave(): void {
    this.closing = true;
    this.fresh = true;
    this.done = -1;
    this.asked = 0;
    this.cues.forEach((c) => (c.fired = false));
    if (this.now < 0) this.retire();
  }

  /** Stop at once (the film starts over). */
  cut(ms = 200): void {
    this.hush(ms);
    this.leave();
  }

  /** a line of hers is due and waits for the floor */
  get waiting(): boolean {
    const i = this.due();
    return !this.closing && this.now < 0 && i > this.done && this.p <= this.limit(i);
  }
  get speaking(): boolean {
    return this.now >= 0;
  }
  /** seconds into the recording, as heard (-1 when she is quiet) */
  get time(): number {
    if (this.now < 0) return -1;
    return this.take ? this.from + (ensureCtx().currentTime - this.take.startedAt) - soundDelay() : this.silent;
  }
  /** what the scroll needs to know: where to be, and when */
  get pace(): { scene: string; to: number; left: number } | null {
    if (this.now < 0 || this.closing) return null;
    const l = this.lines[this.now];
    const next = this.lines[this.now + 1];
    return {
      scene: this.scene,
      to: l.until ?? next?.at ?? this.until,
      left: Math.max(0.05, l.end - this.time + (next ? Math.max(BREATH, Math.min(0.7, next.start - l.end)) : 0.25)),
    };
  }

  private retire(): void {
    voices.delete(this);
    if (floor === this) {
      floor = null;
      duck(false);
    }
  }

  private hush(ms: number): void {
    this.take?.stop(ms);
    this.take = null;
    if (this.now >= 0) say('');
    this.now = -1;
  }

  /** the last point of the scene where line `i` still makes sense */
  private limit(i: number): number {
    const l = this.lines[i];
    return (l?.until ?? this.lines[i + 1]?.at ?? this.until) + 0.012;
  }

  /** the line that belongs to where the scroll is */
  private due(): number {
    let i = -1;
    while (i + 1 < this.lines.length && this.p >= this.lines[i + 1].at) i++;
    return i;
  }

  private begin(i: number): void {
    if (floor && floor !== this) return; // another scene's sentence is still ending
    const l = this.lines[i];
    if (!this.buffer && audioRunning() && performance.now() - this.asked < 1500) return; // still arriving
    floor = this;
    this.now = i;
    const from = Math.max(0, l.start - LEAD_IN);
    this.silent = from;
    this.from = from;
    if (this.buffer && audioRunning()) this.take = startBuffer(this.buffer, 'voice', from, 1);
    duck(true);
    say(l.text);
  }

  step(dt: number): void {
    if (document.hidden) return;
    const due = this.closing ? -1 : this.due();

    if (this.now < 0) {
      if (this.closing) return this.retire();
      if (due < this.done) this.done = due; // scrolled back: those lines may be told again
      if (due > this.done && this.p <= this.limit(due)) {
        this.begin(due);
        if (this.now >= 0) this.done = due;
      } else if (floor === this) {
        floor = null;
        duck(false);
      }
      return;
    }

    if (!this.take) this.silent += dt;
    const l = this.lines[this.now];
    const t = this.time;
    for (const c of this.cues) {
      if (!c.fired && t >= c.t && t < c.t + 1) {
        c.fired = true;
        c.run();
      }
    }

    if (t >= l.end) {
      const next = this.lines[this.now + 1];
      const follow = !this.closing && next && due === this.now + 1 && this.p <= this.limit(due);
      if (follow && next.start - l.end < 1.1) {
        // the next line is already due: let the recording breathe and run on, no cut at all
        if (t >= next.start - LEAD_IN) {
          this.now++;
          this.done = this.now;
          say(next.text);
        } else if (t >= l.end + 0.35) say('');
        return;
      }
      if (t >= l.end + Math.min(TAIL, next ? (next.start - l.end) * 0.6 : TAIL)) this.hush(60);
      return;
    }

    // the viewer is somewhere else now: leave at the next breath, unless the sentence is about to end
    const away = this.closing ? someoneWaits(this) : due < this.now || this.p > this.limit(Math.min(this.now + 1, this.lines.length - 1));
    if (away && l.end - t > 0.9 && l.breaks?.some(([a, b]) => t >= a + 0.03 && t <= b - 0.05)) this.hush(40);
  }
}

const someoneWaits = (me: Voice): boolean => {
  for (const v of voices) if (v !== me && v.waiting) return true;
  return false;
};

export const isNarrating = (): boolean => !!floor?.speaking;
export const voicePace = (): { scene: string; to: number; left: number } | null => floor?.pace ?? null;
export function silenceVoices(ms = 200): void {
  [...voices].forEach((v) => v.cut(ms));
  say('');
}
