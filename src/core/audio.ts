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
export async function unlock(): Promise<void> {
  const c = ensureCtx();
  if (c.state !== 'running') await c.resume();
  // Howler unlocks itself on the same gesture.
  Howler.autoUnlock = true;
}

export function setMuted(muted: boolean): void {
  Howler.mute(muted);
  if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.05);
}

export const isSilenced = (): boolean => silenced;

/** Fade ALL channels to 0 — the film's silence. */
export function silence(ms = 150): void {
  silenced = true;
  active.forEach((h) => h.setVolume(0, ms));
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
      inner?.stop(fadeMs);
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

function playFile(path: string, vol: number, loop: boolean, onEnd: () => void): Handle {
  const howl = new Howl({ src: [url(path)], volume: vol, loop, html5: false });
  const id = howl.play();
  howl.once('end', () => {
    if (!loop) onEnd();
  });
  return {
    channel: 'sfx',
    baseVolume: vol,
    stop(fadeMs = 200) {
      howl.fade(howl.volume() as number, 0, fadeMs, id);
      setTimeout(() => howl.unload(), fadeMs + 50);
    },
    setVolume(v, fadeMs = 200) {
      howl.fade(howl.volume() as number, v, fadeMs, id);
    },
  };
}

/** For narration: returns the Howl so subtitles can sync to seek(). */
export async function playNarration(path: string): Promise<Howl | null> {
  if (!(await exists(path))) return null;
  const vol = silenced ? 0 : channelVol.narration;
  const howl = new Howl({ src: [url(path)], volume: vol });
  howl.play();
  const h: Handle = {
    channel: 'narration',
    baseVolume: channelVol.narration,
    stop: (ms = 200) => {
      howl.fade(howl.volume() as number, 0, ms);
      setTimeout(() => howl.unload(), ms + 50);
      active.delete(h);
    },
    setVolume: (v, ms = 200) => howl.fade(howl.volume() as number, v, ms),
  };
  active.add(h);
  howl.once('end', () => active.delete(h));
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
