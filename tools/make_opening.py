"""Builds the opening shot from the film's own generated clip, so Mariam is really in the room.

frames 0..20 of resolution-mariam.mp4 (Mariam quietly building, before she lifts her eyes)
-> alarm lamp switched off -> slowed 4x with optical flow -> played forward and back = a seamless loop.
"""
import subprocess, sys
import cv2, numpy as np

SRC = "public/assets/video/resolution-mariam.mp4"
OUT = sys.argv[1]
N = 21          # source frames used
SLOW = 4        # in-between frames per source frame

cap = cv2.VideoCapture(SRC)
frames = []
while len(frames) < N:
    ok, f = cap.read()
    if not ok: break
    frames.append(f)
H, W = frames[0].shape[:2]

# --- switch the red lamp off: take its glow (red above the wall's own colour) out, and darken the bulb
LX, LY = int(0.3975 * W), int(0.119 * H)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
d = np.hypot((xx - LX), (yy - LY))
wide = np.clip(1 - (d - 60) / 130, 0, 1)[..., None]
wide = wide * wide * (3 - 2 * wide)
wall = np.array([frames[0][LY + dy, LX + dx] for dx, dy in ((-190, 0), (190, -10), (-170, 30), (175, 25), (-150, -60), (150, -70))], np.float32).mean(0)
wall_ratio = wall[2] / max(1.0, (wall[0] + wall[1]) / 2)

def lamp_off(f):
    x = f.astype(np.float32)
    gb = (x[..., 0] + x[..., 1]) / 2
    over = np.clip(x[..., 2] - gb * wall_ratio, 0, None)
    # the lit bulb: strongly red, or the white-hot core inside it
    hot = ((over > 70) & (d < 46)).astype(np.uint8)
    hot = cv2.morphologyEx(hot, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31)))
    bulb = cv2.GaussianBlur(hot.astype(np.float32), (0, 0), 1.6)
    y = x.copy()
    y[..., 2] = x[..., 2] - over * (1 - 0.0)
    # unlit red plastic: dark, slightly red
    lum = x.mean(-1)
    shade = np.clip(1.15 - ((xx - LX + 10) / 60 + (yy - LY + 14) / 70), 0.45, 1.35)  # light comes from the window, left
    dark = np.stack([22 * shade, 20 * shade, 92 * shade], -1)
    y = y * (1 - bulb[..., None]) + dark * bulb[..., None]
    return np.clip(x * (1 - wide) + y * wide, 0, 255).astype(np.uint8)

frames = [lamp_off(f) for f in frames]

# --- slow motion: dense flow between neighbours, warped from both sides
dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
gx, gy = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))
seq = []
for a, b in zip(frames[:-1], frames[1:]):
    ga, gb_ = cv2.cvtColor(a, cv2.COLOR_BGR2GRAY), cv2.cvtColor(b, cv2.COLOR_BGR2GRAY)
    ab, ba = dis.calc(ga, gb_, None), dis.calc(gb_, ga, None)
    for i in range(SLOW):
        t = i / SLOW
        if i == 0:
            seq.append(a); continue
        wa = cv2.remap(a, gx - ab[..., 0] * t, gy - ab[..., 1] * t, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        wb = cv2.remap(b, gx - ba[..., 0] * (1 - t), gy - ba[..., 1] * (1 - t), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        seq.append(cv2.addWeighted(wa, 1 - t, wb, t, 0))
seq.append(frames[-1])

# ease the turn-around so the loop breathes instead of bouncing
n = len(seq)
M = 150
order = [int(round((n - 1) * (0.5 - 0.5 * np.cos(2 * np.pi * k / M)))) for k in range(M)]

def enc(size, crf, path):
    return subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", "30", "-i", "-",
        "-vf", f"scale={size}:-2:flags=lanczos", "-an", "-c:v", "libx264", "-preset", "medium", "-crf", str(crf), "-pix_fmt", "yuv420p",
        "-g", "30", "-movflags", "+faststart", path], stdin=subprocess.PIPE)
ps = [enc(1920, 20, f"{OUT}/cold-open-mariam.mp4"), enc(1280, 22, f"{OUT}/cold-open-mariam-720.mp4")]
for k in order:
    raw = seq[k].tobytes()
    for p in ps: p.stdin.write(raw)
for p in ps: p.stdin.close()
for p in ps: p.wait()
cv2.imwrite(f"{OUT}/opening-first.png", seq[0])
cv2.imwrite(f"{OUT}/opening-mid.png", seq[n // 2 + 1])
print("loop frames", M, "source span", n)
