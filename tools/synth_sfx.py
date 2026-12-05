"""Renders the site's synthesized cinematic effects to WAV, then MP3 via ffmpeg."""
import subprocess, sys
import numpy as np

SR = 44100
OUT = sys.argv[1]
rng = np.random.default_rng(7)


def lp(x, f):
    a = np.exp(-2 * np.pi * f / SR)
    y = np.empty_like(x); s = 0.0
    for i, v in enumerate(x):
        s = (1 - a) * v + a * s; y[i] = s
    return y


def lp_fast(x, f, order=2):
    from scipy.signal import butter, sosfilt
    return sosfilt(butter(order, f, 'low', fs=SR, output='sos'), x)


def bp(x, lo, hi, order=2):
    from scipy.signal import butter, sosfilt
    return sosfilt(butter(order, [lo, hi], 'band', fs=SR, output='sos'), x)


def reverb(x, wet=0.3, length=2.2):
    n = int(SR * length)
    ir = rng.standard_normal(n) * np.exp(-np.linspace(0, 7, n))
    ir = lp_fast(ir, 5000)
    from scipy.signal import fftconvolve
    if x.ndim == 1:
        r = fftconvolve(x, ir)[: len(x)]
    else:
        r = np.stack([fftconvolve(x[:, c], np.roll(ir, c * 37))[: len(x)] for c in range(2)], 1)
    r /= np.max(np.abs(r)) + 1e-9
    return x * (1 - wet) + r * wet * np.max(np.abs(x))


def save(name, x, br='128k', loop=False):
    if x.ndim == 1:
        x = np.stack([x, x], 1)
    if loop:  # equal-power crossfade tail into head for a seamless loop
        n = int(SR * 0.6)
        t = np.linspace(0, np.pi / 2, n)[:, None]
        x[:n] = x[:n] * np.sin(t) + x[-n:] * np.cos(t)
        x = x[:-n]
    x = x / (np.max(np.abs(x)) + 1e-9) * 0.89
    pcm = (x * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-',
                    '-b:a', br, f'{OUT}/{name}.mp3'], input=pcm, check=True)


def t_(sec):
    return np.arange(int(SR * sec)) / SR


# 1. whoosh: band-passed noise sweeping up, panned left → right
def whoosh():
    d = 1.8; t = t_(d); n = rng.standard_normal(len(t))
    env = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 2
    out = np.zeros_like(t)
    seg = 2048
    for i in range(0, len(t), seg):
        c = 250 * (14 ** (i / len(t)))
        out[i:i + seg] = bp(n[max(0, i - 4096):i + seg], c * 0.6, min(c * 1.6, 18000))[-len(out[i:i + seg]):]
    out *= env
    sub = np.sin(2 * np.pi * (40 + 30 * t / d) * t) * env * 0.5
    x = out / np.max(np.abs(out)) + sub
    pan = t / d
    st = np.stack([x * np.cos(pan * np.pi / 2), x * np.sin(pan * np.pi / 2)], 1)
    save('whoosh', reverb(st, 0.25, 1.6))


# 2. device hum: soft electrical hum with slow shimmer (loop)
def hum():
    d = 8.6; t = t_(d)
    x = sum(a * np.sin(2 * np.pi * f * t + p) for f, a, p in [(55, 1, 0), (110, .45, 1), (165, .2, 2), (220, .12, .5)])
    x *= 0.8 + 0.2 * np.sin(2 * np.pi * 0.23 * t)
    air = bp(rng.standard_normal(len(t)), 2000, 6000) * 0.04 * (1 + np.sin(2 * np.pi * .11 * t))
    shimmer = 0.08 * np.sin(2 * np.pi * 880 * t) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.17 * t)) ** 4
    save('device-hum', np.stack([x + air + shimmer, x * .96 + air + shimmer], 1), loop=True)


# 3. school yard: breeze + distant birds (loop)
def yard():
    d = 12.6; t = t_(d)
    breeze = lp_fast(rng.standard_normal(len(t)), 600) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.07 * t + 1)) * 0.6
    breeze = np.stack([breeze, np.roll(breeze, 2000)], 1)
    birds = np.zeros((len(t), 2))
    for _ in range(26):
        st = rng.uniform(0, d - 0.6); f0 = rng.uniform(2600, 4600); notes = rng.integers(2, 5)
        pan = rng.uniform(0.15, 0.85); amp = rng.uniform(0.25, 0.6)
        for k in range(notes):
            nd = rng.uniform(0.05, 0.12); tt = t_(nd)
            f = f0 * (1 + 0.25 * np.sin(np.pi * tt / nd)) * rng.uniform(.9, 1.1)
            ch = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * tt / nd) ** 2 * amp
            i = int((st + k * nd * 1.4) * SR)
            if i + len(ch) < len(t):
                birds[i:i + len(ch), 0] += ch * (1 - pan); birds[i:i + len(ch), 1] += ch * pan
    save('yard', reverb(breeze * 0.5 + birds * 0.5, 0.35, 2.5), loop=True)


# 4. page flips: three paper flicks
def pages():
    d = 2.4; t = t_(d); x = np.zeros(len(t))
    for st in (0.1, 0.85, 1.55):
        nd = 0.32; tt = t_(nd)
        env = (tt / nd) ** 0.5 * np.exp(-tt * 14) + 0.6 * np.exp(-((tt - 0.2) * 40) ** 2)
        n = bp(rng.standard_normal(len(tt)), 1500, 9000) * env
        i = int(st * SR); x[i:i + len(n)] += n
    save('page-flip', reverb(x, 0.2, 1.0))


# 5. soft UI tick for the choice cards
def ui():
    t = t_(0.35)
    x = (np.sin(2 * np.pi * 1320 * t) * 0.6 + np.sin(2 * np.pi * 1980 * t) * 0.3) * np.exp(-t * 22)
    save('ui-select', reverb(x, 0.25, 0.8))


# 6. credits theme: warm piano-like arpeggio over pads, C–Am–F–G (loop)
def theme():
    bar = 3.2; bars = 8; d = bar * bars; t = t_(d)
    chords = [[261.6, 329.6, 392.0], [220.0, 261.6, 329.6], [174.6, 220.0, 261.6], [196.0, 246.9, 293.7]]
    out = np.zeros((len(t), 2))
    for b in range(bars):
        ch = chords[b % 4]; t0 = b * bar
        i0 = int(t0 * SR); seg = t_(bar + 1.2); n = min(len(seg), len(t) - i0)
        pad_env = np.minimum(1, seg / 1.0) * np.minimum(1, np.maximum(0, (bar + 1.2 - seg) / 1.2))
        pad = sum(np.sin(2 * np.pi * f / 2 * seg) + 0.3 * np.sin(2 * np.pi * f * 1.003 * seg) for f in ch) * pad_env * 0.06
        out[i0:i0 + n, 0] += pad[:n]; out[i0:i0 + n, 1] += pad[:n] * 0.95
        bass = np.sin(2 * np.pi * ch[0] / 4 * seg) * np.exp(-seg * 1.2) * 0.25
        out[i0:i0 + n] += bass[:n, None]
        pattern = [0, 1, 2, 1, 2, 1] if b % 2 == 0 else [0, 2, 1, 2, 0, 1]
        for k, idx in enumerate(pattern):
            ts = t0 + k * bar / 6; i = int(ts * SR); nt = t_(2.2)
            f = ch[idx] * 2
            note = (np.sin(2 * np.pi * f * nt) + 0.35 * np.sin(2 * np.pi * 2 * f * nt) * np.exp(-nt * 4)
                    + 0.12 * np.sin(2 * np.pi * 3 * f * nt) * np.exp(-nt * 6)) * np.exp(-nt * 2.4) * np.minimum(1, nt / 0.004) * 0.16
            m = min(len(nt), len(t) - i); pan = 0.35 + 0.3 * (idx / 2)
            out[i:i + m, 0] += note[:m] * (1 - pan) * 1.4; out[i:i + m, 1] += note[:m] * pan * 1.4
    save('credits-theme', reverb(out, 0.38, 3.0), br='160k', loop=True)


for fn in (whoosh, hum, yard, pages, ui, theme):
    fn(); print('ok', fn.__name__)
