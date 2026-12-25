import { url } from './assets';
import { isMobile } from './quality';
import { state } from './state';
import { isPassing } from './scroll';

/**
 * Audio engine. One AudioContext, one clock, one path to the speakers:
 *
 *   effects · ambience · music · clip sound ─► world (ducks under the narrator) ─► ear ─┐
 *   narrator ──────────────────────────────────────────────────────────────────────────┴─► limiter ─► out
 *
 * - `ear` is Mariam's hearing: muffle(1) closes it, and the whole world is heard the way she hears it.
 * - Every file is decoded ahead of time (see `sounds` on each scene), so a sound starts on its own frame.
 * - A missing file never breaks the film: a small synth plays a stand-in.
 */
export type Channel = 'sfx' | 'ambience' | 'music';
export type SynthId =
  | 'tick'
  | 'leaderTick'
  | 'projector'
  | 'alarm'
  | 'titleHit'
  | 'lowSwell'
  | 'click'
  | 'roomTone'
  | 'lowDrone'
  | 'chime'
  | 'pad';

export interface Handle {
  stop(fadeMs?: number): void;
  setVolume(v: number, fadeMs?: number): void;
  baseVolume: number;
}

const channelVol: Record<Channel, number> = { sfx: 0.8, ambience: 0.55, music: 0.6 };
const active = new Set<Handle>();

let ctx: AudioContext | null = null;
let world: GainNode; // everything in the story's world
let ear: BiquadFilterNode;
let earGain: GainNode;
let free: GainNode; // skips the ear: sounds that only exist inside Mariam's silence
let voice: GainNode; // the narrator
let out: GainNode;

/** Moves a parameter to `v` in about `ms`, from wherever it is now (no clicks, safe to call every frame). */
export function glide(p: AudioParam, v: number, ms: number): void {
  const now = ensureCtx().currentTime;
  p.cancelScheduledValues(now);
  p.setTargetAtTime(v, now, Math.max(0.004, ms / 4000));
}

export function ensureCtx(): AudioContext {
  if (ctx) return ctx;
  // iPhone: play like a film, not like a ringtone (the silent switch must not mute the story)
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) {
    try {
      session.type = 'playback';
    } catch {
      /* older iOS */
    }
  }
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const c = (ctx = new AC({ latencyHint: 'interactive' }));
  const gain = (v = 1) => {
    const g = c.createGain();
    g.gain.value = v;
    return g;
  };
  world = gain();
  ear = c.createBiquadFilter();
  ear.type = 'lowpass';
  ear.frequency.value = EAR_OPEN;
  ear.Q.value = 0.4;
  earGain = gain();
  free = gain();
  voice = gain();
  out = gain(state.soundOn ? 0.9 : 0);
  const limiter = c.createDynamicsCompressor();
  limiter.threshold.value = -4;
  limiter.knee.value = 3;
  limiter.ratio.value = 14;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.16;
  world.connect(ear).connect(earGain).connect(out);
  free.connect(out);
  voice.connect(out);
  out.connect(limiter).connect(c.destination);
  c.addEventListener('statechange', () => {
    if (c.state === 'running') wasUnlocked = true;
  });
  document.addEventListener('visibilitychange', () => {
    // the film holds its breath in a hidden tab, and carries on from the same word
    if (document.hidden) void c.suspend();
    else if (wasUnlocked) void c.resume().catch(() => undefined);
  });
  // calls, headphones and other apps can interrupt the sound: any touch brings it back
  const revive = () => {
    if (c.state !== 'running' && !document.hidden) void c.resume().catch(() => undefined);
  };
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'keydown'] as const) window.addEventListener(ev, revive, { passive: true });
  return c;
}
let wasUnlocked = false;

/** true when the browser is actually letting the page play sound */
export const audioRunning = (): boolean => ensureCtx().state === 'running';

/** Call from a user gesture (the start button). */
export async function unlock(): Promise<void> {
  const c = ensureCtx();
  // resume() can hang until a tap when autoplay is blocked: don't wait for it forever
  if (c.state !== 'running') await Promise.race([c.resume().catch(() => undefined), new Promise((r) => setTimeout(r, 300))]);
}

/** Seconds between a sound leaving the page and reaching the listener (large on Bluetooth headphones). */
export const soundDelay = (): number => {
  const c = ensureCtx();
  return Math.min(0.4, Math.max(0, c.outputLatency || c.baseLatency || 0));
};

export function setMuted(muted: boolean): void {
  ensureCtx();
  glide(out.gain, muted ? 0 : 0.9, 120);
}

/** While the narrator speaks the world sits about 7 dB lower; it comes back up in her pauses. */
export function duck(on: boolean): void {
  ensureCtx();
  glide(world.gain, on ? 0.45 : 1, on ? 260 : 900);
}

const EAR_OPEN = 20000;
const EAR_CLOSED = 230;
let hearingFrom = 0;
let hearingTo = 0;
let hearingAt = 0;
let hearingMs = 1;
/**
 * How the world sounds: 0 = as we hear it, 1 = as Mariam does (only a deep, distant murmur is left).
 * The picture follows the same value through `deafness()`.
 */
export function muffle(k: number, ms = 300): void {
  if (k === hearingTo) return;
  hearingFrom = deafness();
  hearingTo = k;
  hearingAt = performance.now();
  hearingMs = Math.max(1, ms);
  ensureCtx();
  glide(ear.frequency, EAR_OPEN * Math.pow(EAR_CLOSED / EAR_OPEN, k), ms);
  glide(earGain.gain, 1 - 0.62 * k, ms);
}
export const deafness = (): number => {
  const t = Math.min(1, (performance.now() - hearingAt) / hearingMs);
  return hearingFrom + (hearingTo - hearingFrom) * (t * t * (3 - 2 * t));
};

export function stopAll(fadeMs = 300): void {
  [...active].forEach((h) => h.stop(fadeMs));
}

// ---------------------------------------------------------------- files

interface Entry {
  promise: Promise<AudioBuffer | null>;
  buffer: AudioBuffer | null;
  used: number;
}
const files = new Map<string, Entry>();
/** decoded sound is big: keep about this many seconds of it, and drop what was heard longest ago */
const KEEP_SECONDS = isMobile ? 210 : 420;

function trim(): void {
  let total = 0;
  for (const e of files.values()) total += e.buffer?.duration ?? 0;
  if (total <= KEEP_SECONDS) return;
  const old = [...files.entries()].filter(([, e]) => e.buffer).sort((a, b) => a[1].used - b[1].used);
  for (const [path, e] of old) {
    if (total <= KEEP_SECONDS * 0.8 || performance.now() - e.used < 45_000) break;
    total -= e.buffer!.duration;
    files.delete(path);
  }
}

function load(path: string): Entry {
  let e = files.get(path);
  if (!e) {
    const entry: Entry = { buffer: null, used: performance.now(), promise: Promise.resolve(null) };
    entry.promise = (async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const res = await fetch(url(path));
          if (res.status === 404 || (res.headers.get('content-type') || '').includes('text/html')) return null;
          if (res.ok) {
            entry.buffer = await ensureCtx().decodeAudioData(await res.arrayBuffer());
            trim();
            return entry.buffer;
          }
        } catch {
          /* a dropped connection: try again */
        }
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
      files.delete(path); // not found this time: the next call may try again
      return null;
    })();
    files.set(path, entry);
    e = entry;
  }
  e.used = performance.now();
  return e;
}
export const getSound = (path: string): Promise<AudioBuffer | null> => load(path).promise;

/** Download and decode sounds ahead of time, a few at a time, so each fires on its own frame. */
export function warmSounds(paths: readonly string[]): void {
  const queue = [...new Set(paths)].filter((p) => !files.get(p)?.buffer);
  const next = (): void => {
    const p = queue.shift();
    if (p) void getSound(p).then(next);
  };
  for (let i = 0; i < 4; i++) next();
}

/** One playing buffer: starts at `at` seconds, fades in without a click, and can be faded out at any time. */
export interface Take {
  readonly startedAt: number;
  stop(ms?: number): void;
  gain: AudioParam;
}
export function startBuffer(buffer: AudioBuffer, bus: 'voice' | 'world' | 'free', at: number, volume: number, loop = false, onEnd?: () => void): Take {
  const c = ensureCtx();
  const g = c.createGain();
  g.gain.value = at > 0.02 ? 0 : volume;
  g.connect(bus === 'voice' ? voice : bus === 'free' ? free : world);
  const s = c.createBufferSource();
  s.buffer = buffer;
  s.loop = loop;
  s.connect(g);
  let over = false;
  s.onended = () => {
    over = true;
    g.disconnect();
    onEnd?.();
  };
  s.start(0, loop ? at % buffer.duration : Math.min(Math.max(0, at), buffer.duration));
  if (at > 0.02) glide(g.gain, volume, 24);
  return {
    startedAt: c.currentTime,
    gain: g.gain,
    stop(ms = 60) {
      if (over) return;
      glide(g.gain, 0, ms);
      s.stop(c.currentTime + ms / 1000 + 0.02);
    },
  };
}

// ---------------------------------------------------------------- playback

interface PlayOpts {
  channel?: Channel;
  volume?: number;
  loop?: boolean;
  /** heard clearly even while the world is muffled (sounds of the silence itself) */
  clear?: boolean;
}

/** Plays a file (or its synth stand-in when the file is missing). Returns a handle immediately. */
export function play(path: string | null, synth: SynthId | null, opts: PlayOpts = {}): Handle {
  const channel = opts.channel ?? 'sfx';
  if (isPassing()) return { baseVolume: 0, stop() {}, setVolume() {} };
  const base = (opts.volume ?? 1) * channelVol[channel];
  const loop = !!opts.loop;
  const bus = opts.clear ? 'free' : 'world';
  const asked = performance.now();
  let vol = base;
  let take: Take | null = null;
  let drawn: Handle | null = null;
  let stopped = false;

  const done = () => active.delete(handle);
  const handle: Handle = {
    baseVolume: base,
    stop(fadeMs = 200) {
      stopped = true;
      done();
      const ms = leavingDir ? Math.max(fadeMs, 1400) : fadeMs; // a scene that is leaving lets its sound breathe out
      take?.stop(ms);
      drawn?.stop(ms);
    },
    setVolume(v, fadeMs = 200) {
      if (Math.abs(v - vol) < 0.004) return;
      vol = v;
      if (take) glide(take.gain, v, fadeMs);
      drawn?.setVolume(v, fadeMs);
    },
  };
  active.add(handle);

  const begin = (buffer: AudioBuffer | null) => {
    if (stopped) return;
    if (!buffer) {
      if (synth) drawn = playSynth(synth, vol, loop, opts.clear ? free : world, done);
      else done();
      return;
    }
    // a sound that had to download joins the picture where it should be by now, never late
    const late = (performance.now() - asked) / 1000;
    if (!loop && late > 0.2 && late > buffer.duration - 0.2) return done();
    take = startBuffer(buffer, bus, !loop && late > 0.2 ? late : 0, vol, loop, loop ? undefined : done);
  };
  const ready = path ? load(path) : null;
  if (!ready || ready.buffer) begin(ready?.buffer ?? null);
  else void ready.promise.then(begin);
  return handle;
}

/**
 * A looping sound that belongs to a stretch of the scene. It is asked about its state on every update, so it is
 * right however the viewer got there: scrolling down, scrolling back, or jumping in from the chapters.
 */
export class Bed {
  private h: Handle | null = null;
  constructor(private readonly make: () => Handle) {}
  set(on: boolean, fadeMs = 400): void {
    if (on && !isPassing()) this.h ??= this.make();
    else if (this.h) {
      this.h.stop(fadeMs);
      this.h = null;
    }
  }
  volume(v: number, ms = 0): void {
    this.h?.setVolume(v, ms);
  }
}
export const bed = (path: string, synth: SynthId | null, opts: PlayOpts = {}): Bed =>
  new Bed(() => play(path, synth, { channel: 'ambience', loop: true, ...opts }));

let leavingDir = 0;
/** set by the scene manager while a scene is leaving: its sounds fade out gently instead of cutting */
export const setLeaving = (dir: number): void => {
  leavingDir = dir;
};

// ---------------------------------------------------------------- synth stand-ins

function noiseBuffer(c: AudioContext, seconds: number, type: 'white' | 'brown' = 'white'): AudioBuffer {
  const buf = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    if (type === 'brown') {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    } else d[i] = w;
  }
  return buf;
}

function playSynth(id: SynthId, vol: number, loop: boolean, bus: AudioNode, onEnd: () => void): Handle {
  const c = ensureCtx();
  const out = c.createGain();
  out.gain.value = vol;
  out.connect(bus);
  const t = c.currentTime;
  const nodes: AudioScheduledSourceNode[] = [];
  let timer: number | undefined;

  const osc = (type: OscillatorType, freq: number, dest: AudioNode = out) => {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.connect(dest);
    nodes.push(o);
    return o;
  };
  const noise = (dest: AudioNode, type: 'white' | 'brown' = 'white', seconds = 2, loopIt = false) => {
    const s = c.createBufferSource();
    s.buffer = noiseBuffer(c, seconds, type);
    s.loop = loopIt;
    s.connect(dest);
    nodes.push(s);
    return s;
  };
  const env = (peak: number, attack: number, decay: number) => {
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(out);
    return g;
  };

  switch (id) {
    case 'tick': {
      const hp = c.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 3000;
      hp.connect(env(0.5, 0.001, 0.04));
      noise(hp, 'white', 0.1).start(t);
      break;
    }
    case 'click': {
      const g = env(0.4, 0.001, 0.06);
      const o = osc('triangle', 1800, g);
      o.start(t);
      o.stop(t + 0.08);
      break;
    }
    case 'leaderTick': {
      const g = env(0.35, 0.005, 0.12);
      const o = osc('sine', 1000, g);
      o.start(t);
      o.stop(t + 0.15);
      break;
    }
    case 'chime': {
      [660, 990, 1320].forEach((f, i) => {
        const g = c.createGain();
        g.gain.setValueAtTime(0, t + i * 0.08);
        g.gain.linearRampToValueAtTime(0.18, t + i * 0.08 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.08 + 1.6);
        g.connect(out);
        const o = osc('sine', f, g);
        o.start(t + i * 0.08);
        o.stop(t + 2);
      });
      break;
    }
    case 'pad': {
      // Soft piano-like arpeggio over a warm pad (C – Am – F – G), looping every 16s.
      const chords = [
        [261.6, 329.6, 392.0],
        [220.0, 261.6, 329.6],
        [174.6, 220.0, 261.6],
        [196.0, 246.9, 293.7],
      ];
      const bar = 4;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2200;
      lp.connect(out);
      for (let rep = 0; rep < 8; rep++)
        chords.forEach((ch, ci) => {
          const t0 = t + (rep * 4 + ci) * bar;
          const pad = c.createGain();
          pad.gain.setValueAtTime(0, t0);
          pad.gain.linearRampToValueAtTime(0.05, t0 + 1.2);
          pad.gain.linearRampToValueAtTime(0, t0 + bar + 0.6);
          pad.connect(lp);
          ch.forEach((f) => {
            const o = osc('sine', f / 2, pad);
            o.start(t0);
            o.stop(t0 + bar + 0.7);
          });
          [0, 1, 2, 1].forEach((k, i) => {
            const g = c.createGain();
            const ti = t0 + i * 1;
            g.gain.setValueAtTime(0, ti);
            g.gain.linearRampToValueAtTime(0.09, ti + 0.01);
            g.gain.exponentialRampToValueAtTime(0.0001, ti + 1.8);
            g.connect(lp);
            const o = osc('triangle', ch[k] * 2, g);
            o.start(ti);
            o.stop(ti + 1.9);
          });
        });
      break;
    }
    case 'titleHit': {
      const g = env(0.9, 0.01, 2.4);
      const o = osc('sine', 55, g);
      o.frequency.setValueAtTime(70, t);
      o.frequency.exponentialRampToValueAtTime(38, t + 2);
      o.start(t);
      o.stop(t + 2.6);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 400;
      lp.connect(env(0.4, 0.005, 0.8));
      noise(lp, 'brown', 1).start(t);
      break;
    }
    case 'lowSwell': {
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.5, t + 3.5);
      g.gain.linearRampToValueAtTime(0, t + 5);
      g.connect(out);
      const o1 = osc('sine', 48, g);
      const o2 = osc('sine', 72.5, g);
      o1.frequency.linearRampToValueAtTime(62, t + 4);
      o1.start(t);
      o2.start(t);
      o1.stop(t + 5.2);
      o2.stop(t + 5.2);
      break;
    }
    case 'alarm': {
      // A calm, slightly muffled school alarm: two tones alternating, not shrill.
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1400;
      lp.connect(out);
      const g = c.createGain();
      g.gain.value = 0.16;
      g.connect(lp);
      const o = osc('square', 640, g);
      const step = 0.42;
      for (let i = 0; i < 120; i++) o.frequency.setValueAtTime(i % 2 ? 860 : 640, t + i * step);
      o.start(t);
      if (!loop) o.stop(t + 6);
      break;
    }
    case 'projector': {
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 900;
      bp.Q.value = 0.7;
      const flutter = c.createGain();
      flutter.gain.value = 0.12;
      bp.connect(flutter).connect(out);
      const lfo = osc('square', 18, c.createGain());
      const lfoGain = c.createGain();
      lfoGain.gain.value = 0.05;
      lfo.disconnect();
      lfo.connect(lfoGain).connect(flutter.gain);
      noise(bp, 'white', 2, true).start(t);
      lfo.start(t);
      break;
    }
    case 'roomTone': {
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 500;
      const g = c.createGain();
      g.gain.value = 0.35;
      lp.connect(g).connect(out);
      noise(lp, 'brown', 4, true).start(t);
      break;
    }
    case 'lowDrone': {
      const g = c.createGain();
      g.gain.value = 0.22;
      g.connect(out);
      const a = osc('sine', 65, g);
      const b = osc('sine', 97.5, g);
      const lfo = osc('sine', 0.15, c.createGain());
      const lg = c.createGain();
      lg.gain.value = 0.08;
      lfo.disconnect();
      lfo.connect(lg).connect(g.gain);
      a.start(t);
      b.start(t);
      lfo.start(t);
      break;
    }
  }

  if (!loop) timer = window.setTimeout(onEnd, 6500);

  return {
    baseVolume: vol,
    stop(fadeMs = 200) {
      glide(out.gain, 0, fadeMs);
      setTimeout(() => {
        for (const n of nodes) {
          try {
            n.stop();
          } catch {
            /* already stopped */
          }
        }
        out.disconnect();
      }, fadeMs + 60);
      clearTimeout(timer);
      onEnd();
    },
    setVolume: (v, fadeMs = 200) => glide(out.gain, v, fadeMs),
  };
}

// ---------------------------------------------------------------- picture-locked sound

/**
 * The sound of one film clip. It follows the picture's own clock: it can be asked to start before the
 * file has arrived (it joins in at the right point), and `keepWith` pulls it back if the two ever part.
 */
export class ClipSound {
  private take: Take | null = null;
  private offset = 0;
  private wanted: (() => number) | null = null;
  private lastFix = 0;
  private readonly volume: number;

  constructor(
    readonly path: string,
    volume = 1,
  ) {
    this.volume = volume * channelVol.sfx;
  }

  warm(): void {
    void getSound(this.path);
  }

  /** Follow `clock` (the picture's time in seconds) from now on. */
  start(clock: () => number): void {
    this.wanted = clock;
    const pos = this.position();
    if (pos >= 0 && Math.abs(pos - clock()) < 0.45) return; // already with the picture
    const e = load(this.path);
    if (e.buffer) this.begin(e.buffer);
    else void e.promise.then((b) => b && this.wanted === clock && this.begin(b));
  }

  private begin(buffer: AudioBuffer): void {
    this.take?.stop(40);
    this.take = null;
    if (!this.wanted) return;
    // at the top of a shot the sound is always heard from its very first instant, even if the picture
    // is already a few frames in (the picture waits for it)
    const now = this.wanted();
    const at = now < 0.4 ? 0 : now + soundDelay();
    if (at >= buffer.duration - 0.03) return;
    this.offset = at;
    this.lastFix = performance.now();
    const t = startBuffer(buffer, 'world', at, this.volume, false, () => {
      if (this.take === t) this.take = null;
    });
    this.take = t;
  }

  /** What the listener is hearing now, in seconds into the sound (-1 when silent). */
  position(): number {
    return this.take ? Math.max(0, this.offset + (ensureCtx().currentTime - this.take.startedAt) - soundDelay()) : -1;
  }

  /** Called while the picture runs: starts the sound if it is missing, moves it if it drifted. */
  keepWith(time: number): void {
    const buffer = files.get(this.path)?.buffer;
    if (!this.wanted || !buffer || !audioRunning() || performance.now() - this.lastFix < 600) return;
    const pos = this.position();
    if (pos < 0 ? time < buffer.duration - 0.15 : Math.abs(pos - time) > 0.7) this.begin(buffer);
  }

  stop(ms = 250): void {
    this.wanted = null;
    this.take?.stop(leavingDir ? Math.max(ms, 900) : ms);
    this.take = null;
  }
}
