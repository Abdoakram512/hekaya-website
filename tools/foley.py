"""Foley for scene 03 (المشكلة), timed to what the picture does, frame by frame.

  python tools/foley.py <nurse.mp3> <mama.mp3>

- bell.mp3  : a brass courtyard bell, modelled physically (each vibration mode of the metal rings and
              dies at its own rate, slightly split in two so it "wavers" like cast brass), struck exactly
              when the clapper meets the rim in problem-bell.mp4, inside a stone courtyard.
- nurse.mp3 : her call, moved onto her lips (problem-nurse.mp4 opens at 0.20s and 1.40s), in a corridor.
- door.mp3  : the mother's call, on her lips (0.03s), in a carpeted room, over the clip's own room sound.
"""
import subprocess
import sys

import numpy as np

SR = 44100
OUT = "public/assets/audio/scenes"
rng = np.random.default_rng(1042)


def read(path, stereo=False):
    ch = 2 if stereo else 1
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", str(ch), "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64)
    return x.reshape(-1, 2) if stereo else x


def write(path, x, peak=0.89):
    x = x / max(1e-9, np.abs(x).max()) * peak
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-", "-c:a", "libmp3lame", "-b:a", "160k", path], input=x.astype(np.float32).tobytes(), check=True)


def band(x, lo=None, hi=None, soft=0.25):
    """zero-phase filter with soft shoulders (octave fraction)"""
    n = len(x)
    f = np.fft.rfftfreq(n, 1 / SR) + 1e-9
    g = np.ones_like(f)
    if lo:
        g *= 1 / (1 + (lo / f) ** (2 / soft))
    if hi:
        g *= 1 / (1 + (f / hi) ** (2 / soft))
    return np.fft.irfft(np.fft.rfft(x) * g, n)


def room(seconds, early, damp, density=1.0, predelay=0.0):
    """stereo impulse response: discrete early reflections + a diffuse tail whose highs die first"""
    n = int(SR * (seconds * 1.3 + predelay))
    t = np.arange(n) / SR
    ir = np.zeros((n, 2))
    for ms, g, pan in early:
        i = int(SR * ms / 1000)
        ir[i, 0] += g * (1 - pan)
        ir[i, 1] += g * pan
    for ch in range(2):
        tail = np.zeros(n)
        for lo, hi, k in ((90, 500, 1.15), (500, 2000, 1.0), (2000, 6000, damp), (6000, 14000, damp * 0.55)):
            tail += band(rng.standard_normal(n), lo, hi) * 10 ** (-3 * t / (seconds * k))
        rise = np.clip(t / 0.03, 0, 1)
        ir[:, ch] += tail / np.sqrt((tail**2).sum()) * density * rise
    return ir


def convolve(x, ir):
    n = len(x) + len(ir)
    m = 1 << (n - 1).bit_length()
    X = np.fft.rfft(x, m)
    return np.stack([np.fft.irfft(X * np.fft.rfft(ir[:, c], m), m)[:n] for c in (0, 1)], 1)


def place(dst, src, at, gain=1.0):
    i = int(at * SR)
    k = min(len(src), len(dst) - i)
    if k > 0:
        dst[i : i + k] += src[:k] * gain


# ------------------------------------------------------------------ the bell

# ratio to the strike note, level, seconds to fall 60 dB, how far the mode's twin sits from it (Hz)
MODES = [
    (0.500, 0.42, 6.5, 0.55),  # hum
    (1.000, 0.80, 4.6, 0.90),  # prime
    (1.190, 0.70, 4.0, 1.30),  # minor third: what makes a bell a bell
    (1.505, 0.34, 2.8, 1.10),  # fifth
    (2.000, 1.00, 2.5, 1.70),  # nominal: the note the ear picks
    (2.520, 0.34, 1.7, 2.10),
    (2.670, 0.36, 1.5, 1.90),
    (3.010, 0.52, 1.25, 2.60),
    (4.160, 0.44, 0.85, 3.10),
    (5.430, 0.36, 0.55, 3.90),
    (6.790, 0.28, 0.38, 4.60),
    (8.210, 0.20, 0.26, 5.20),
    (9.700, 0.14, 0.18, 6.00),
    (11.30, 0.10, 0.12, 6.00),
]
STRIKE = 622.0  # a hand-rung bell about 30 cm across


def strike(force, side):
    """One blow. A harder blow is brighter; each side of the rim excites the modes a little differently."""
    n = int(SR * 6.5)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for k, (r, a, t60, split) in enumerate(MODES):
        f = STRIKE * r
        if f > 15000:
            continue
        bright = force ** (0.35 + 0.16 * k)
        shape = 1 + 0.28 * np.sin(2.1 * k + (0 if side > 0 else 1.7))
        env = 10 ** (-3 * t / t60)
        # the contact lasts ~0.4 ms on the high modes and ~1.5 ms on the low ones
        env *= 1 - np.exp(-t / (0.0004 + 0.0011 / (1 + k)))
        ph = rng.uniform(0, 2 * np.pi, 2)
        # the hardest blows start a hair sharp and settle, as real metal does
        bend = 1 + 0.0012 * force * np.exp(-t / 0.05)
        cyc = np.cumsum(f * bend) / SR
        y += a * bright * shape * env * (0.62 * np.sin(2 * np.pi * cyc + ph[0]) + 0.38 * np.sin(2 * np.pi * (cyc + split * t) + ph[1]))
    # the clapper itself: a short dry knock of iron on brass
    m = int(SR * 0.03)
    tk = np.arange(m) / SR
    knock = band(rng.standard_normal(m), 1800, 9000) * np.exp(-tk / 0.0035)
    knock += 0.6 * np.sin(2 * np.pi * 2950 * tk) * np.exp(-tk / 0.006)
    y[:m] += knock * 1.5 * force
    return y


def bell():
    n = int(SR * 6.2)
    dry = np.zeros(n)
    # clapper positions read off problem-bell.mp4: far right at 0.27s, far left at 0.93s, right again at 1.65s
    for at, force, side in ((0.0, 0.9, -1), (0.27, 1.0, 1), (0.93, 0.86, -1), (1.65, 0.5, 1)):
        i = int(at * SR)
        # when the clapper lands it also chokes the ringing metal for a moment
        dip = 1 - 0.35 * np.exp(-np.arange(n - i) / (SR * 0.05))
        dry[i:] *= dip
        place(dry, strike(force, side), at, 1.0)
    dry = np.tanh(dry * 0.32) / 0.32
    court = room(1.25, [(11, 0.34, 0.2), (19, 0.28, 0.75), (31, 0.22, 0.35), (47, 0.17, 0.8), (68, 0.12, 0.3), (93, 0.09, 0.6)], 0.62, 0.55, 0.0)
    wet = convolve(dry, court)[:n]
    y = np.stack([dry * 0.60, dry * 0.46], 1) + wet * 0.42  # it hangs at the left of the frame
    y /= np.abs(y).max()
    # the children running in: the schoolyard, far behind, leaving as the picture empties
    yard = read(f"{OUT}/yard.mp3", True)[:n]
    fade = np.clip(1 - np.arange(len(yard)) / SR / 4.2, 0.12, 1)[:, None]
    y[: len(yard)] += yard / np.abs(yard).max() * 0.16 * fade
    y *= np.clip((n - np.arange(n)) / (SR * 0.7), 0, 1)[:, None]
    write(f"{OUT}/bell.mp3", y)


# ------------------------------------------------------------------ the voices


def calls(x, floor_db=-34, gap=0.16):
    """start/end (samples) of each call in a take"""
    h = int(SR * 0.01)
    r = np.array([np.sqrt((x[i : i + h] ** 2).mean()) for i in range(0, len(x) - h, h)])
    on = 20 * np.log10(r / r.max() + 1e-9) > floor_db
    out, start, quiet = [], None, 0
    for i, v in enumerate(on):
        if v:
            start = i if start is None else start
            quiet = 0
        elif start is not None:
            quiet += 1
            if quiet * 0.01 > gap:
                out.append((start * h, (i - quiet + 1) * h))
                start = None
    if start is not None:
        out.append((start * h, len(x)))
    return [(max(0, a - int(0.02 * SR)), min(len(x), b + int(0.09 * SR))) for a, b in out if b - a > 0.12 * SR]


def soften(seg):
    k = int(0.008 * SR)
    e = int(0.06 * SR)
    seg = seg.copy()
    seg[:k] *= np.linspace(0, 1, k)
    seg[-e:] *= np.linspace(1, 0, e)
    return seg


def voice(path, at, out, ir, wet, tilt, bed=None, bed_gain=0.0, seconds=5.06):
    x = read(path)
    parts = calls(x)
    print(out, "calls in the take:", [(round(a / SR, 2), round(b / SR, 2)) for a, b in parts])
    if len(parts) > len(at):  # the take breathes inside a call: keep the breath, join the pieces
        parts = parts[: len(at) - 1] + [(parts[len(at) - 1][0], parts[-1][1])]
    n = int(SR * seconds)
    dry = np.zeros(n)
    for (a, b), t in zip(parts, at):
        s = soften(x[a:b])
        place(dry, s / np.sqrt((s**2).mean()) * 0.12, t)
    dry = band(dry, 130, tilt)
    y = np.stack([dry, dry], 1) + convolve(dry, ir)[:n] * wet
    y /= np.abs(y).max()
    if bed is not None:
        b = read(bed, True)[:n]
        y[: len(b)] += b / np.abs(b).max() * bed_gain
    y *= np.clip((n - np.arange(n)) / (SR * 0.25), 0, 1)[:, None]
    write(f"{OUT}/{out}", y)


if __name__ == "__main__":
    nurse, mama = sys.argv[1:3]
    bell()
    # she stands in a doorway down a tiled corridor: bright, a little far
    corridor = room(0.75, [(8, 0.30, 0.7), (15, 0.24, 0.4), (27, 0.16, 0.65), (41, 0.10, 0.5)], 0.7, 0.5, 0.0)
    voice(nurse, [0.18, 1.38], "nurse.mp3", corridor, 0.34, 9000)
    living = room(0.32, [(6, 0.20, 0.6), (12, 0.14, 0.4), (21, 0.08, 0.6)], 0.45, 0.35, 0.0)
    voice(mama, [0.03], "door.mp3", living, 0.26, 7500)
