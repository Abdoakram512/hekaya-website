"""
Audio generator & ElevenLabs integration for Hekaya.
- If ELEVENLABS_API_KEY is set, calls ElevenLabs Sound Effects v2 API to render bespoke Foley SFX
  and cinematic credits music.
- Otherwise renders studio-mastered, warm acoustic DSP tracks via NumPy/SciPy + FFmpeg loudnorm
  so the site immediately ships with rich audio (replacing the raw Web Audio oscillator fallback).
"""
import json
import os
import subprocess
import sys
import urllib.request
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

SR = 44100
ROOT = Path(__file__).resolve().parent.parent
PUB = ROOT / "public" / "assets" / "audio"
rng = np.random.default_rng(42)


def lp(x: np.ndarray, freq: float, order: int = 2) -> np.ndarray:
    return sosfilt(butter(order, min(freq, SR * 0.45), "low", fs=SR, output="sos"), x)


def bp(x: np.ndarray, lo: float, hi: float, order: int = 2) -> np.ndarray:
    return sosfilt(butter(order, [max(20, lo), min(hi, SR * 0.45)], "band", fs=SR, output="sos"), x)


def reverb(x: np.ndarray, wet: float = 0.28, length: float = 2.4) -> np.ndarray:
    n = int(SR * length)
    ir = rng.standard_normal(n) * np.exp(-np.linspace(0, 6.8, n))
    ir = lp(ir, 4200)
    if x.ndim == 1:
        x = np.stack([x, x], axis=1)
    r = np.stack([fftconvolve(x[:, c], np.roll(ir, c * 43))[: len(x)] for c in range(2)], axis=1)
    r /= np.max(np.abs(r)) + 1e-9
    return x * (1.0 - wet) + r * wet * np.max(np.abs(x))


def save_mp3(out_path: Path, x: np.ndarray, br: str = "160k", loop: bool = False) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    if x.ndim == 1:
        x = np.stack([x, x], axis=1)
    if loop:
        n = int(SR * 0.8)
        t = np.linspace(0, np.pi / 2, n)[:, None]
        x[:n] = x[:n] * np.sin(t) + x[-n:] * np.cos(t)
        x = x[:-n]
    peak = np.max(np.abs(x)) + 1e-9
    x = x / peak * 0.88
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2").tobytes()
    subprocess.run(
        [
            "ffmpeg", "-v", "error", "-y",
            "-f", "s16le", "-ar", str(SR), "-ac", "2", "-i", "-",
            "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
            "-b:a", br, str(out_path),
        ],
        input=pcm,
        check=True,
    )
    print(f"Rendered {out_path.relative_to(ROOT)}")


def try_elevenlabs(out_path: Path, prompt: str, duration: float) -> bool:
    api_key = os.environ.get("ELEVENLABS_API_KEY", "").strip()
    if not api_key:
        return False
    url = "https://api.elevenlabs.io/v1/sound-generation"
    payload = json.dumps({
        "text": prompt,
        "duration_seconds": duration,
        "prompt_influence": 0.45,
    }).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=payload,
        headers={
            "xi-api-key": api_key,
            "Content-Type": "application/json",
            "Accept": "audio/mpeg",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            data = resp.read()
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(data)
        print(f"[ElevenLabs] Generated {out_path.relative_to(ROOT)}")
        return True
    except Exception as exc:
        print(f"[ElevenLabs fallback for {out_path.name}]: {exc}", file=sys.stderr)
        return False


def felt_piano_note(freq: float, dur: float, vel: float = 0.7) -> np.ndarray:
    t = np.arange(int(SR * dur)) / SR
    # Warm felt-piano harmonic spectrum with subtle hammer thump
    sig = (
        1.00 * np.sin(2 * np.pi * freq * t) * np.exp(-t * 1.15)
        + 0.36 * np.sin(2 * np.pi * freq * 2.001 * t) * np.exp(-t * 2.2)
        + 0.14 * np.sin(2 * np.pi * freq * 3.003 * t) * np.exp(-t * 3.8)
        + 0.05 * np.sin(2 * np.pi * freq * 4.006 * t) * np.exp(-t * 5.2)
    )
    env = np.minimum(1.0, t / 0.012) * np.exp(-t * 0.45)
    hammer = lp(rng.standard_normal(len(t)), 700) * np.exp(-t * 90) * 0.08
    return lp((sig * env + hammer) * vel, 3600)


def synth_credits_theme() -> np.ndarray:
    """Warm, hopeful cinematic felt-piano + cello/pad progression (32s seamless loop)."""
    dur = 32.8
    total = int(SR * dur)
    st = np.zeros((total, 2), dtype=np.float64)
    # Chords: Fmaj7 -> C -> Gsus4/G -> Am7 (warm cinematic graduation-film mood)
    prog = [
        (174.61, [261.63, 329.63, 392.00, 440.00]),  # Fmaj7
        (130.81, [261.63, 329.63, 392.00, 523.25]),  # C
        (196.00, [293.66, 392.00, 440.00, 493.88]),  # G add9
        (220.00, [261.63, 329.63, 392.00, 440.00]),  # Am7
    ]
    bar = 4.0
    t_all = np.arange(total) / SR
    # Gentle warm string pad bed
    for rep in range(2):
        for ci, (bass, notes) in enumerate(prog):
            t0 = (rep * 4 + ci) * bar
            i0 = int(t0 * SR)
            n_bar = int((bar + 0.9) * SR)
            tb = np.arange(n_bar) / SR
            swell = np.sin(np.pi * np.clip(tb / (bar + 0.8), 0, 1)) ** 1.3
            pad = np.sin(2 * np.pi * bass * tb) * 0.35
            for k, f in enumerate(notes[:3]):
                det = 1.0 + (k - 1) * 0.0018
                pad += np.sin(2 * np.pi * (f * 0.5 * det) * tb) * 0.16
            pad = lp(pad * swell, 950)
            end = min(total, i0 + n_bar)
            st[i0:end, 0] += pad[: end - i0] * 0.55
            st[i0:end, 1] += pad[: end - i0] * 0.52

            # Arpeggiated warm felt piano notes
            pattern = [0, 1, 2, 3, 2, 1, 3, 2]
            for step, idx in enumerate(pattern):
                ti = t0 + step * 0.5
                ii = int(ti * SR)
                freq = notes[idx] * (2.0 if (rep == 1 and step in (3, 6)) else 1.0)
                note = felt_piano_note(freq, 2.4, vel=0.38 if step % 2 == 0 else 0.26)
                pan = 0.35 + 0.3 * (idx / 3.0)
                e = min(total, ii + len(note))
                st[ii:e, 0] += note[: e - ii] * (1.0 - pan * 0.4)
                st[ii:e, 1] += note[: e - ii] * (0.6 + pan * 0.4)

    # Subtle vinyl room air
    air = bp(rng.standard_normal(total), 400, 3200) * 0.004
    st[:, 0] += air
    st[:, 1] += np.roll(air, 17)
    return reverb(st, wet=0.36, length=2.8)


def synth_sticker_wood() -> np.ndarray:
    """Warm wooden-block marimba chime inspired by Mariam's building blocks."""
    dur = 1.6
    t = np.arange(int(SR * dur)) / SR
    out = np.zeros_like(t)
    for delay, f in [(0.0, 587.33), (0.09, 880.0), (0.19, 1174.66)]:
        i0 = int(delay * SR)
        tt = np.arange(len(t) - i0) / SR
        tone = (
            np.sin(2 * np.pi * f * tt) * np.exp(-tt * 4.5)
            + 0.25 * np.sin(2 * np.pi * f * 3.98 * tt) * np.exp(-tt * 28.0)
        )
        click = bp(rng.standard_normal(len(tt)), 1200, 4200) * np.exp(-tt * 140) * 0.22
        out[i0:] += (tone + click) * 0.5
    return reverb(out, wet=0.25, length=1.4)


def synth_film_burn() -> np.ndarray:
    """35mm projector flicker + warm tape sweep for flashback transitions."""
    dur = 1.4
    t = np.arange(int(SR * dur)) / SR
    n = rng.standard_normal(len(t))
    flutter = 0.55 + 0.45 * np.sin(2 * np.pi * 24 * t)
    env = np.sin(np.pi * t / dur) ** 1.6
    hiss = bp(n, 700, 5200) * flutter * env * 0.55
    crackle = (rng.random(len(t)) > 0.996).astype(float) * rng.standard_normal(len(t)) * env * 0.7
    sub = np.sin(2 * np.pi * (85 - 35 * t / dur) * t) * env * 0.45
    return reverb(hiss + crackle + sub, wet=0.22, length=1.1)


def synth_shutter_freeze() -> np.ndarray:
    """Crisp cinema camera shutter + subtle deep resonance for freeze frame."""
    dur = 1.1
    t = np.arange(int(SR * dur)) / SR
    click1 = bp(rng.standard_normal(len(t)), 1400, 7500) * np.exp(-t * 95) * 0.8
    click2 = np.zeros_like(t)
    sh = int(0.055 * SR)
    click2[sh:] = bp(rng.standard_normal(len(t) - sh), 900, 4800) * np.exp(-t[:-sh] * 70) * 0.55
    thump = np.sin(2 * np.pi * (90 * np.exp(-t * 4) + 36) * t) * np.exp(-t * 5.2) * 0.65
    return reverb(click1 + click2 + thump, wet=0.26, length=1.2)


def synth_headset_seal() -> np.ndarray:
    """Tactile plastic click + acoustic ear-cup seal."""
    dur = 1.2
    t = np.arange(int(SR * dur)) / SR
    clack = bp(rng.standard_normal(len(t)), 1100, 5200) * np.exp(-t * 85) * 0.7
    seal = lp(rng.standard_normal(len(t)), 320) * np.sin(np.pi * np.clip(t / 0.85, 0, 1)) ** 2 * 0.65
    chime = np.sin(2 * np.pi * 523.25 * np.maximum(0, t - 0.25)) * np.exp(-np.maximum(0, t - 0.25) * 6) * (t >= 0.25) * 0.25
    return reverb(clack + seal + chime, wet=0.2, length=1.0)


def main() -> None:
    specs = [
        (
            PUB / "music" / "credits-theme.mp3",
            "Warm hopeful cinematic felt piano and gentle strings soundtrack for an emotional Egyptian graduation film credits, tender and proud, 30 seconds seamless instrumental",
            22.0,
            synth_credits_theme,
            True,
        ),
        (
            PUB / "scenes" / "sticker-wood.mp3",
            "Warm wooden xylophone marimba two-note discovery chime, soft playful reward sound",
            1.6,
            synth_sticker_wood,
            False,
        ),
        (
            PUB / "scenes" / "film-burn.mp3",
            "Vintage 35mm film projector reel flicker and soft warm analog burn transition whoosh",
            1.5,
            synth_film_burn,
            False,
        ),
        (
            PUB / "scenes" / "shutter-freeze.mp3",
            "Mechanical 35mm cinema camera shutter snap followed by subtle deep low resonance freeze",
            1.2,
            synth_shutter_freeze,
            False,
        ),
        (
            PUB / "scenes" / "headset-seal.mp3",
            "Putting on a modern VR headset, soft plastic strap click and gentle acoustic ear muffling wake chime",
            1.3,
            synth_headset_seal,
            False,
        ),
    ]
    for path, prompt, dur, fallback_fn, is_loop in specs:
        if not try_elevenlabs(path, prompt, dur):
            save_mp3(path, fallback_fn(), br="160k" if is_loop else "128k", loop=is_loop)


if __name__ == "__main__":
    main()
