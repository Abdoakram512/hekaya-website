import { Howl, Howler } from 'howler';
import { exists, url } from './assets';
import { state } from './state';
import { isPassing } from './scroll';

/**
 * Audio engine.
 * - Real files (ElevenLabs / Freesound) are played with Howler when present in /public/assets.
 * - When a file is missing, a small Web Audio synth plays a stand-in so the film still "works".
 * - silence() is the signature moment: every channel fades to zero in 150ms.
 */
export type Channel = 'narration' | 'sfx' | 'ambience' | 'music';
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
  readonly channel: Channel;
  baseVolume: number;
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let silenced = false;
const active = new Set<Handle>();
const channelVol: Record<Channel, number> = { narration: 1, sfx: 0.8, ambience: 0.55, music: 0.6 };

function ensureCtx(): AudioContext {
  if (!ctx) {
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = state.soundOn ? 1 : 0;
    master.connect(ctx.destination);
  }
  return ctx;
}

/** Must be called from a user gesture (the start button). */
/** true when the browser is actually letting the page play sound */
export const audioRunning = (): boolean => ensureCtx().state === 'running' && (!Howler.ctx || Howler.ctx.state === 'running');

export async function unlock(): Promise<void> {
  const c = ensureCtx();
  if (c.state !== 'running') {
    // resume() can hang until a tap when autoplay is blocked: don't wait for it forever
    await Promise.race([c.resume(), new Promise((r) => setTimeout(r, 300))]);
  }
  if (Howler.ctx && Howler.ctx.state !== 'running') void Howler.ctx.resume();
  // Howler unlocks itself on the same gesture.
  Howler.autoUnlock = true;
}

let mutedNow = !state.soundOn;
let duckLevel = 1;
let howlerDuck: GainNode | null = null;

export function setMuted(muted: boolean): void {
  mutedNow = muted;
  Howler.mute(muted);
  if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : duckLevel, ctx.currentTime, 0.05);
}

/**
 * Ducking: while the narrator speaks, ambience, effects and music sit lower (about -7 dB)
 * so nothing competes with the voice; they come back up in the pauses after she finishes.
 * The narrator plays outside this bus (HTML5 audio), so she is never ducked herself.
 */
function duckBus(): GainNode | null {
  if (howlerDuck) return howlerDuck;
  const hc = Howler.ctx as AudioContext | undefined;
  const mg = (Howler as unknown as { masterGain?: GainNode }).masterGain;
  if (!hc || !mg) return null;
  howlerDuck = hc.createGain();
  mg.disconnect();
  mg.connect(howlerDuck);
  howlerDuck.connect(hc.destination);
  return howlerDuck;
}
export function duck(on: boolean): void {
  duckLevel = on ? 0.45 : 1;
  const bus = duckBus();
  if (bus) bus.gain.setTargetAtTime(duckLevel, bus.context.currentTime, on ? 0.12 : 0.45);
  if (master && ctx && !mutedNow) master.gain.setTargetAtTime(duckLevel, ctx.currentTime, on ? 0.12 : 0.45);
}

export const isSilenced = (): boolean => silenced;
// the narrator is never silenced: the film's silences are for the world, she speaks over them
export const narrationVolume = (): number => channelVol.narration;

/** Fade ALL channels to 0 — the film's silence. */
export function silence(ms = 150): void {
  silenced = true;
  active.forEach((h) => h.channel !== 'narration' && h.setVolume(0, ms));
}

/** Bring sound back after a silence. */
export function restore(ms = 600): void {
  silenced = false;
  active.forEach((h) => h.setVolume(h.baseVolume, ms));
}

export function stopAll(fadeMs = 300): void {
  active.forEach((h) => h.stop(fadeMs));
}

// ---------------------------------------------------------------- playback

interface PlayOpts {
  channel?: Channel;
  volume?: number;
  loop?: boolean;
  /** play even during silence (used for nothing by default) */
  ignoreSilence?: boolean;
}

/**
 * Plays a file if it exists, otherwise the synth stand-in.
 * Returns a handle immediately; the file check runs in the background.
 */
export function play(path: string | null, synth: SynthId | null, opts: PlayOpts = {}): Handle {
  const channel = opts.channel ?? 'sfx';
  if (isPassing()) return { channel, baseVolume: 0, stop() {}, setVolume() {} };
  const base = (opts.volume ?? 1) * channelVol[channel];
  const startVol = silenced && !opts.ignoreSilence ? 0 : base;

  let inner: Handle | null = null;
  let stopped = false;
  const proxy: Handle = {
    channel,
    baseVolume: base,
    stop(fadeMs = 200) {
      stopped = true;
      active.delete(proxy);
      inner?.stop(softFade(fadeMs));
    },
    setVolume(v, fadeMs = 200) {
      inner?.setVolume(v, fadeMs);
    },
  };
  active.add(proxy);

  const start = async () => {
    const hasFile = path ? await exists(path) : false;
    if (stopped) return;
    if (hasFile && path) inner = playFile(path, startVol, !!opts.loop, () => active.delete(proxy));
    else if (synth) inner = playSynth(synth, startVol, !!opts.loop, () => active.delete(proxy));
    else active.delete(proxy);
  };
  void start();
  return proxy;
}

// Every effect is decoded once and kept, so it fires on the exact frame it belongs to
// (a fresh download at the moment of the cut made sounds arrive late).
const howls = new Map<string, Howl>();
function getHowl(path: string): Howl {
  let h = howls.get(path);
  if (!h) {
    h = new Howl({ src: [url(path)], html5: false, preload: true });
    howls.set(path, h);
  }
  return h;
}
/** Download and decode effects ahead of time, a few at a time, without competing with the page. */
export function warmSounds(paths: string[]): void {
  const queue = [...new Set(paths)];
  const next = () => {
    const p = queue.shift();
    if (!p) return;
    void exists(p).then((ok) => {
      if (ok) {
        const h = getHowl(p);
        if (h.state() === 'loaded') next();
        else {
          h.once('load', next);
          h.once('loaderror', next);
        }
      } else next();
    });
  };
  for (let i = 0; i < 3; i++) next();
}

let leavingDir = 0;
/** set by the scene manager while a scene is leaving: its sounds fade out gently instead of cutting */
export const setLeaving = (dir: number): void => {
  leavingDir = dir;
};
export const isLeavingForward = (): boolean => leavingDir > 0;
const softFade = (ms: number) => (leavingDir ? Math.max(ms, 1400) : ms);

function playFile(path: string, vol: number, loop: boolean, onEnd: () => void): Handle {
  const howl = getHowl(path);
  const id = howl.play();
  howl.volume(vol, id);
  howl.loop(loop, id);
  howl.once(
    'end',
    () => {
      if (!loop) onEnd();
    },
    id,
  );
  return {
    channel: 'sfx',
    baseVolume: vol,
    stop(fadeMs = 200) {
      howl.fade(howl.volume(id) as number, 0, fadeMs, id);
      setTimeout(() => howl.stop(id), fadeMs + 50);
    },
    setVolume(v, fadeMs = 200) {
      howl.fade(howl.volume(id) as number, v, fadeMs, id);
    },
  };
}

/** For narration: returns the Howl so subtitles can sync to seek(). */
export async function playNarration(path: string): Promise<Howl | null> {
  if (!(await exists(path))) return null;
  const vol = channelVol.narration;
  // HTML5 audio: the narrator bypasses the duck bus that lowers everything else under her voice
  const howl = new Howl({ src: [url(path)], volume: vol, html5: true });
  howl.play();
  duck(true);
  howl.on('pause', () => duck(false));
  howl.on('play', () => duck(true));
  const h: Handle = {
    channel: 'narration',
    baseVolume: channelVol.narration,
    stop: (ms = 200) => {
      howl.fade(howl.volume() as number, 0, ms);
      setTimeout(() => howl.unload(), ms + 50);
      active.delete(h);
      duck(false);
    },
    setVolume: (v, ms = 200) => howl.fade(howl.volume() as number, v, ms),
  };
  active.add(h);
  howl.once('end', () => {
    active.delete(h);
    duck(false);
  });
  return howl;
}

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

function playSynth(id: SynthId, vol: number, loop: boolean, onEnd: () => void): Handle {
  const c = ensureCtx();
  const out = c.createGain();
  out.gain.value = vol;
  out.connect(master!);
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

  const longest = nodes.length ? 3 : 0;
  if (!loop && longest) timer = window.setTimeout(onEnd, 6500);

  return {
    channel: 'sfx',
    baseVolume: vol,
    stop(fadeMs = 200) {
      const now = c.currentTime;
      out.gain.cancelScheduledValues(now);
      out.gain.setValueAtTime(out.gain.value, now);
      out.gain.linearRampToValueAtTime(0, now + fadeMs / 1000);
      setTimeout(
        () => {
          nodes.forEach((n) => {
            try {
              n.stop();
            } catch {
              /* already stopped */
            }
          });
          out.disconnect();
        },
        fadeMs + 60,
      );
      if (timer) clearTimeout(timer);
      onEnd();
    },
    setVolume(v, fadeMs = 200) {
      const now = c.currentTime;
      out.gain.cancelScheduledValues(now);
      out.gain.setValueAtTime(out.gain.value, now);
      out.gain.linearRampToValueAtTime(v, now + fadeMs / 1000);
    },
  };
}

// ---------------------------------------------------------------- scroll-driven sound

/**
 * Sound follows the scroll: every scroll, wheel or touch marks activity.
 * Narration and scrubbed scene sounds only run while the reader is moving through the film.
 */
let lastScrollAt = -1e9;
const markScroll = () => {
  lastScrollAt = performance.now();
};
if (typeof window !== 'undefined') {
  for (const ev of ['scroll', 'wheel', 'touchmove'] as const) window.addEventListener(ev, markScroll, { passive: true });
  window.addEventListener('keydown', (e) => {
    if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' ', 'End', 'Home'].includes(e.key)) markScroll();
  });
}
export const scrollIdleMs = (): number => performance.now() - lastScrollAt;

const buffers = new Map<string, Promise<AudioBuffer | null>>();
function loadBuffer(path: string): Promise<AudioBuffer | null> {
  let b = buffers.get(path);
  if (!b) {
    b = (async () => {
      if (!(await exists(path))) return null;
      const data = await fetch(url(path)).then((r) => r.arrayBuffer());
      return await ensureCtx().decodeAudioData(data);
    })().catch(() => null);
    buffers.set(path, b);
  }
  return b;
}

/** Warm the decode cache for a scene's sounds. */
export const preloadSound = (path: string): void => void loadBuffer(path);

export interface ScrubOpts {
  volume?: number;
  channel?: Channel;
  /** ms of no scrolling before the sound fades out */
  idleMs?: number;
  /** how far (seconds) the playhead may drift from the scroll before it re-seeks */
  slack?: number;
}

/**
 * A sound tied to a scroll range, like the scrubbed video it belongs to.
 * update(pos) maps scroll progress (0–1) to a point in the sound; it plays at normal speed
 * while the reader scrolls, re-seeks if the scroll jumps, and fades out when scrolling stops.
 */
export class ScrubSound {
  private buf: AudioBuffer | null = null;
  private src: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;
  private startedAt = 0;
  private offset = 0;
  private on = false;
  private played = false;
  private rate = 1;
  private watch = 0;
  private readonly base: number;
  private readonly slack: number;
  private readonly handle: Handle;

  constructor(path: string, opts: ScrubOpts = {}) {
    const channel = opts.channel ?? 'sfx';
    this.base = (opts.volume ?? 1) * channelVol[channel];
    this.slack = opts.slack ?? 0.45;
    void loadBuffer(path).then((b) => (this.buf = b));
    this.handle = {
      channel,
      baseVolume: this.base,
      stop: (ms) => this.stop(ms),
      setVolume: (v, ms = 200) => this.ramp(v, ms),
    };
  }

  private ramp(v: number, ms: number): void {
    if (!this.gain || !ctx) return;
    const now = ctx.currentTime;
    this.gain.gain.cancelScheduledValues(now);
    this.gain.gain.setValueAtTime(this.gain.gain.value, now);
    this.gain.gain.linearRampToValueAtTime(v, now + ms / 1000);
  }

  private head(): number {
    return this.src && ctx ? this.offset + (ctx.currentTime - this.startedAt) * this.rate : this.offset;
  }

  private start(at: number): void {
    if (!this.buf) return;
    const c = ensureCtx();
    this.halt(60);
    const g = c.createGain();
    g.gain.value = 0;
    g.connect(master!);
    const s = c.createBufferSource();
    s.buffer = this.buf;
    s.connect(g);
    const t = Math.min(Math.max(0, at), this.buf.duration - 0.05);
    s.playbackRate.value = this.rate;
    s.start(0, t);
    s.onended = () => {
      if (this.src === s) this.src = null;
    };
    this.src = s;
    this.gain = g;
    this.offset = t;
    this.startedAt = c.currentTime;
    this.ramp(silenced ? 0 : this.base, 120);
    active.add(this.handle);
    if (!this.watch) this.watch = window.setInterval(() => this.idleCheck(), 80);
  }

  private halt(ms: number): void {
    const s = this.src;
    const g = this.gain;
    if (s && g && ctx) {
      const now = ctx.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(g.gain.value, now);
      g.gain.linearRampToValueAtTime(0, now + ms / 1000);
      setTimeout(() => {
        try {
          s.stop();
        } catch {
          /* already stopped */
        }
        g.disconnect();
      }, ms + 40);
    }
    this.offset = this.head();
    this.src = null;
    this.gain = null;
  }

  private idleCheck(): void {
    // the clip's sound plays through like the picture does; it never stops just because the scroll rests
    if (!this.on && !this.src) {
      clearInterval(this.watch);
      this.watch = 0;
    }
  }

  /** pos: 0–1 through the sound; on: whether the scene is inside this sound's range */
  update(pos: number, on = true): void {
    this.on = on && !isPassing();
    if (!this.on) {
      if (this.src) this.halt(250);
      this.played = false;
      active.delete(this.handle);
      return;
    }
    if (!this.buf) return;
    const d = this.buf.duration;
    const want = pos * d;
    if (!this.src) {
      // start once when the story arrives; after it has played to its end, stay quiet
      if (!this.played && want < d - 0.1) {
        this.played = true;
        this.start(want);
      }
      return;
    }
    // re-sync only when the viewer jumps far from where the sound is
    if (Math.abs(this.head() - want) > Math.max(this.slack, 1.2, d * 0.35)) this.start(want);
  }

  stop(ms = 250): void {
    this.on = false;
    this.played = false;
    this.halt(softFade(ms));
    active.delete(this.handle);
  }

  /** start (or re-sync) the sound at a time in seconds — used to lock it to its clip's picture */
  /** follow the picture's playback speed */
  setRate(r: number): void {
    this.rate = r;
    if (this.src) this.src.playbackRate.value = r;
  }
  startAt(sec: number): void {
    if (!this.buf || sec >= this.buf.duration - 0.05) return;
    this.on = true;
    this.played = true;
    this.start(sec);
  }
  /** seconds into the sound right now, or -1 when silent */
  position(): number {
    return this.src ? this.head() : -1;
  }
}
