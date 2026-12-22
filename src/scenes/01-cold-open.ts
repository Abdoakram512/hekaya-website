import { gsap } from 'gsap';
import { Clip } from '../core/clip';
import { tier } from '../core/quality';
import type { Scene } from '../core/scroll';
import { range, isPassing } from '../core/scroll';
import { ASSETS, mediaImage, mediaVideo, exists, url } from '../core/assets';
import { play, silence, restore, type Handle, ScrubSound } from '../core/audio';
import { caption, narrationBeat, stopNarration, suppressSubtitles } from '../core/subtitles';
import { clock, letterbox, grain, ripple, timeline } from '../core/film-ui';
import { getLenis, pauseScroll, setLerp } from '../core/lenis';
import { isAutoPlaying } from '../core/autoplay';
import { isReduced } from '../core/motion';
import { classroomBg, kidsLayer, mariamLayer } from './art';

const TIME_TEXT = 'الساعة ١٠:٤٢ صباحًا';
const FREEZE_TEXT = 'مريم ما سمعتش الإنذار.';
const MARIAM_FALLBACK_POS = { x: 0.76, y: 0.66 };

type CoverBox = { ox: number; oy: number; dw: number; dh: number; bw: number; bh: number; px: number; py: number };

const boxCache = new WeakMap<HTMLImageElement, CoverBox>();

function computeCoverBox(el: HTMLImageElement): CoverBox | null {
  const bw = el.offsetWidth;
  const bh = el.offsetHeight;
  const nw = el.naturalWidth;
  const nh = el.naturalHeight;
  if (!bw || !bh || !nw || !nh) return null;
  const k = Math.max(bw / nw, bh / nh);
  const [px, py] = getComputedStyle(el)
    .objectPosition.split(' ')
    .map((v) => (v.endsWith('%') ? parseFloat(v) / 100 : 0.5));
  const dw = nw * k;
  const dh = nh * k;
  const box: CoverBox = { ox: (bw - dw) * px, oy: (bh - dh) * py, dw, dh, bw, bh, px, py };
  boxCache.set(el, box);
  return box;
}

function coverBox(el: HTMLImageElement): CoverBox | null {
  return boxCache.get(el) ?? computeCoverBox(el);
}

function coverPoint(el: HTMLImageElement, fx: number, fy: number): { x: number; y: number } | null {
  const b = coverBox(el);
  return b && { x: b.ox + fx * b.dw, y: b.oy + fy * b.dh };
}

export function coldOpen(): Scene {
  let stage: HTMLElement;
  let world: HTMLElement;
  let worldFx: HTMLElement;
  let kids: HTMLElement;
  let mariam: HTMLElement;
  let red: HTMLElement;
  let black: HTMLElement;
  let timeText: HTMLElement;
  let dark: HTMLElement;
  let darkCue: HTMLElement;
  let freeze: HTMLElement;
  let freezeText: HTMLElement;
  let flash: HTMLElement;
  let ring: HTMLElement;
  let drill: HTMLVideoElement | null = null;

  let room: Handle | null = null;
  let alarm: Handle | null = null;
  let lastP = 0;
  let found = false;
  let gating = false;
  let froze = false;
  let vibrated = false;
  const light = { x: innerWidth * 0.3, y: innerHeight * 0.5, r: 170 };
  let dwell = 0;
  let gateRaf = 0;
  let rafLast = 0;
  let autoTimer: number | undefined;
  let guideTimer: number | undefined;

  const crossed = (p: number, at: number) => lastP < at && p >= at;
  const intro = narrationBeat(
    ASSETS.audio.narration.n01,
    ASSETS.subtitles.n01,
    [
      'استنى… بص على الساعة.',
      'عشرة… واتنين وأربعين دقيقة.',
      'يوم عادي… في فصل عادي.',
      'مريم قاعدة في مكانها… بتبني قطة من المكعبات… حتة… حتة.',
      'بس بعد ثواني… كل حاجة هتتغيّر.',
    ],
    0.015,
  );
  const alone = narrationBeat(
    ASSETS.audio.narration.n01b,
    ASSETS.subtitles.n01b,
    ['الإنذار بيرن… الكل قام… الكل خرج.', 'ومريم؟', 'لسه… قاعدة في مكانها.', 'مريم… ما سمعتش الإنذار.'],
    0.8,
  );
  let typedShown = 0;
  let faceMark: HTMLElement;
  let muffled: Handle | null = null;
  let drone: Handle | null = null;
  let emptyRoom: HTMLImageElement;
  let mariamAlone: HTMLImageElement;
  let mariamImg: HTMLImageElement;
  let hasEmpty = false;
  let track: { fps: number; t: number[][] } | null = null;
  void fetch(url(ASSETS.coldOpen.drillTrack))
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => (track = j))
    .catch(() => undefined);
  let followRaf = 0;

  const invalidateBoxes = () => {
    if (mariamImg) boxCache.delete(mariamImg);
    if (mariamAlone) boxCache.delete(mariamAlone);
  };

  const placeMariam = () => {
    if (!drill || !track || !mariamImg || mariamImg.hidden) return;
    const box = coverBox(mariamImg);
    if (!box) return;
    const f = Math.min(track.t.length - 1, Math.max(0, drill.currentTime * track.fps));
    const i = Math.floor(f);
    const a = track.t[i];
    const b = track.t[Math.min(i + 1, track.t.length - 1)];
    const m = f - i;
    const s = a[0] + (b[0] - a[0]) * m;
    const tx = a[1] + (b[1] - a[1]) * m;
    const ty = a[2] + (b[2] - a[2]) * m;
    const k = Math.max(box.bw / 16, box.bh / 9);
    const dw = 16 * k;
    const dh = 9 * k;
    const ox = (box.bw - dw) * box.px;
    const oy = (box.bh - dh) * box.py;
    mTrack = { s, x: (1 - s) * ox + tx * dw, y: (1 - s) * oy + ty * dh };
    mariam.style.transformOrigin = '0 0';
    mariam.style.transform = `translate(${mTrack.x}px, ${mTrack.y}px) scale(${s})`;
  };
  const followDrill = (on: boolean) => {
    if (on && !followRaf) {
      const loop = () => {
        placeMariam();
        aimCamera(camP);
        followRaf = drill && !drill.paused ? requestAnimationFrame(loop) : 0;
      };
      followRaf = requestAnimationFrame(loop);
    }
    if (!on) {
      cancelAnimationFrame(followRaf);
      followRaf = 0;
    }
    placeMariam();
  };
  const drillSound = new ScrubSound(ASSETS.audio.scene.drill, { volume: 0.85 });
  const drillClip = new Clip(() => drill, drillSound);
  const crossedBack = (p: number, at: number) => lastP >= at && p < at;

  function mariamCenter() {
    const r = faceMark.getBoundingClientRect();
    return { x: r.left + 1, y: r.top + 1 };
  }

  function applyLight(warmth = 0) {
    dark.style.setProperty('--mx', `${light.x}px`);
    dark.style.setProperty('--my', `${light.y}px`);
    dark.style.setProperty('--r', `${light.r}px`);
    dark.style.setProperty('--warmth', warmth.toFixed(2));
  }

  function onPointer(e: PointerEvent) {
    if (!gating) return;
    light.x = e.clientX;
    light.y = e.clientY;
    darkCue.classList.add('is-gone');
    const m = mariamCenter();
    const d = Math.hypot(m.x - light.x, m.y - light.y);
    const warmth = Math.max(0, Math.min(1, 1 - d / (Math.min(innerWidth, innerHeight) * 0.55)));
    applyLight(warmth);
  }

  function stopGateLoop() {
    if (gateRaf) {
      cancelAnimationFrame(gateRaf);
      gateRaf = 0;
    }
  }

  function runGateLoop(t: number) {
    if (!gating || found) {
      gateRaf = 0;
      return;
    }
    const dt = t - rafLast;
    rafLast = t;
    const m = mariamCenter();
    const d = Math.hypot(m.x - light.x, m.y - light.y);
    dwell = d < light.r * 0.78 ? dwell + dt : 0;
    if (dwell > 550) {
      markFound();
      return;
    }
    gateRaf = requestAnimationFrame(runGateLoop);
  }

  function markFound() {
    if (found) return;
    found = true;
    gating = false;
    stopGateLoop();
    clearTimeout(autoTimer);
    clearTimeout(guideTimer);
    darkCue.classList.add('is-gone');
    const m = mariamCenter();
    ring.style.left = `${m.x}px`;
    ring.style.top = `${m.y}px`;
    gsap.fromTo(ring, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.6, ease: 'back.out(2)' });
    ripple(m.x, m.y, 3);
    gsap.to(light, {
      r: Math.max(innerWidth, innerHeight),
      duration: 1.4,
      ease: 'power2.inOut',
      onUpdate: () => applyLight(1),
    });
    caption('لقيناها… لسه بتلعب، ومش واخدة بالها.', 2800);
    getLenis().start();
  }

  function startGate() {
    if (found || gating) return;
    gating = true;
    if (isReduced()) {
      markFound();
      return;
    }
    getLenis().stop();
    darkCue.classList.remove('is-gone');
    caption('النور قطع… دوّر على مريم بالكشّاف', 3800);
    rafLast = performance.now();
    stopGateLoop();
    gateRaf = requestAnimationFrame(runGateLoop);
    const touch = matchMedia('(pointer: coarse)').matches;
    if (touch)
      guideTimer = window.setTimeout(() => {
        const m = mariamCenter();
        gsap.to(light, {
          x: m.x,
          y: m.y,
          duration: 1.3,
          ease: 'power2.inOut',
          onUpdate: () => applyLight(0.8),
        });
      }, 4500);
    autoTimer = window.setTimeout(markFound, isAutoPlaying() ? 4000 : 9000);
  }

  // ---- Camera: stays locked on Mariam without ever exposing an empty screen edge
  let mTrack = { s: 1, x: 0, y: 0 };
  let camP = 0;
  function aimCamera(p: number): void {
    camP = p;
    const io = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
    let cam = 1.02;
    if (p < 0.29) cam = 1.02 + io(range(p, 0.11, 0.29)) * 0.52;
    else if (p < 0.45) cam = 1.54 - io(range(p, 0.29, 0.315)) * 0.44;
    else cam = 1.1 + io(range(p, 0.45, 0.8)) * 0.34 + range(p, 0.8, 0.86) * 0.04;
    const shakeK = p >= 0.3 && p < 0.34 && !isReduced() ? 1 - range(p, 0.3, 0.34) : 0;
    const isAlone = hasEmpty && p >= 0.45;
    const faceImg = isAlone ? mariamAlone : mariamImg && !mariamImg.hidden ? mariamImg : null;
    const box = faceImg ? coverBox(faceImg) : null;
    const raw = (faceImg && coverPoint(faceImg, isAlone ? 0.665 : 0.82, isAlone ? 0.56 : 0.58)) || {
      x: innerWidth * MARIAM_FALLBACK_POS.x,
      y: innerHeight * MARIAM_FALLBACK_POS.y,
    };
    const mt = isAlone ? { s: 1, x: 0, y: 0 } : mTrack;
    const f = { x: mt.x + mt.s * raw.x, y: mt.y + mt.s * raw.y };
    faceMark.style.left = `${f.x}px`;
    faceMark.style.top = `${f.y}px`;
    const W = innerWidth;
    const H = innerHeight;
    const portrait = H > W;
    const k = portrait ? 1 : Math.min(1, (cam - 1.02) / 0.3);
    const tx = W * (portrait ? 0.5 : 0.6);
    const safeClamp = (v: number, lo: number, hi: number) => (lo <= hi ? Math.max(lo, Math.min(hi, v)) : (lo + hi) * 0.5);
    // Bound strictly inside the stage element [0..W, 0..H] so scaling/panning NEVER reveals a black border gap
    const minDx = W - f.x - (W - f.x) * cam;
    const maxDx = -(f.x + (0 - f.x) * cam);
    const minDy = H - f.y - (H - f.y) * cam;
    const maxDy = -(f.y + (0 - f.y) * cam);
    void box;
    const dx = safeClamp((tx - f.x) * k, minDx, maxDx);
    const dy = safeClamp((H * 0.5 - f.y) * k, minDy, maxDy);
    gsap.set(world, {
      scale: cam,
      x: dx + Math.sin(p * 900) * 6 * shakeK,
      y: dy + Math.cos(p * 1300) * 4 * shakeK,
      transformOrigin: `${f.x}px ${f.y}px`,
    });
  }

  return {
    id: '01',
    title: 'الافتتاحية',
    vh: 6,
    chapter: true,
    build(s) {
      stage = s;
      stage.classList.add('co');
      stage.innerHTML = `
        <div class="co-world">
          <div class="co-fx">
            <div class="layer co-bg"><img alt="" hidden />${classroomBg}</div>
            <div class="layer co-kids"><img alt="" hidden />${kidsLayer}</div>
            <div class="co-red" aria-hidden="true"></div>
            <img class="layer co-empty" alt="" hidden />
          </div>
          <div class="layer co-mariam"><img alt="" hidden />${mariamLayer}</div>
          <img class="layer co-mariam-empty" alt="" hidden />
          <i class="co-face" aria-hidden="true"></i>
        </div>
        <div class="co-dark" aria-hidden="true"></div>
        <div class="co-dark-cue is-gone" aria-hidden="true">حرّك الكشّاف عشان تلاقي مريم</div>
        <div class="co-freeze" aria-hidden="true"></div>
        <div class="co-flash" aria-hidden="true"></div>
        <div class="co-freeze-text"></div>
        <div class="co-black"><p class="co-time"></p></div>
        <div class="found-ring" aria-hidden="true"></div>`;
      world = stage.querySelector('.co-world')!;
      worldFx = stage.querySelector('.co-fx')!;
      kids = stage.querySelector('.co-kids')!;
      mariam = stage.querySelector('.co-mariam')!;
      red = stage.querySelector('.co-red')!;
      black = stage.querySelector('.co-black')!;
      timeText = stage.querySelector('.co-time')!;
      dark = stage.querySelector('.co-dark')!;
      darkCue = stage.querySelector('.co-dark-cue')!;
      freeze = stage.querySelector('.co-freeze')!;
      freezeText = stage.querySelector('.co-freeze-text')!;
      flash = stage.querySelector('.co-flash')!;
      ring = stage.querySelector('.found-ring')!;

      const bg = stage.querySelector('.co-bg') as HTMLElement;
      mariamImg = mariam.querySelector('img')!;
      mariamImg.addEventListener('load', invalidateBoxes);
      void mediaImage(ASSETS.coldOpen.classroomBg, bg.querySelector('img')!, bg.querySelector('svg'), stage);
      void mediaImage(ASSETS.coldOpen.kidsLayer, kids.querySelector('img')!, kids.querySelector('svg'), stage);
      void mediaImage(ASSETS.coldOpen.mariamLayer, mariamImg, mariam.querySelector('svg'), stage);
      void mediaVideo(ASSETS.coldOpen.drillVideo, worldFx, 'layer co-drill').then((v) => {
        drill = v;
        if (v) worldFx.appendChild(emptyRoom);
      });
      emptyRoom = stage.querySelector('.co-empty')!;
      mariamAlone = stage.querySelector('.co-mariam-empty')!;
      mariamAlone.addEventListener('load', invalidateBoxes);
      faceMark = stage.querySelector('.co-face')!;
      void exists(ASSETS.coldOpen.classroomEmpty).then((ok) => {
        if (!ok) return;
        emptyRoom.src = url(ASSETS.coldOpen.classroomEmpty);
        mariamAlone.src = url(ASSETS.coldOpen.mariamEmpty);
        emptyRoom.hidden = mariamAlone.hidden = false;
        hasEmpty = true;
      });

      applyLight();
      window.addEventListener('pointermove', onPointer);
      window.addEventListener('resize', invalidateBoxes);
    },
    enter(dir) {
      setLerp(0.055);
      timeline.show(false);
      letterbox.open(2.39);
      grain.set(0.12);
      drillSound.warm();
      if (dir < 0 && lastP > 0.1 && lastP < 0.45)
        room = play(ASSETS.audio.ambience.roomTone, 'roomTone', {
          channel: 'ambience',
          loop: true,
        });
    },
    leave() {
      setLerp();
      stopGateLoop();
      followDrill(false);
      suppressSubtitles(false);
      clock.show(false);
      room?.stop(600);
      alarm?.stop(600);
      room = alarm = null;
      drillSound.stop();
      muffled?.stop(300);
      drone?.stop(300);
      muffled = drone = null;
      typedShown = 0;
      stopNarration();
      intro.reset();
      alone.reset();
      if (silenceOn) {
        restore(200);
        silenceOn = false;
      }
    },
    update(p) {
      intro(p);
      alone(p);
      // ---- Beat 1: black + typewriter time + clock
      const typed = Math.round(range(p, 0.015, 0.08) * TIME_TEXT.length);
      if (typed > typedShown && !isPassing()) {
        const ch = TIME_TEXT[typed - 1] ?? '';
        play(/[٠-٩:]/.test(ch) ? ASSETS.audio.scene.digit : ASSETS.audio.scene.key, 'tick', { volume: /[٠-٩:]/.test(ch) ? 0.5 : 0.3 });
      }
      typedShown = typed;
      timeText.textContent = TIME_TEXT.slice(0, typed);
      gsap.set(black, { opacity: p < 0.1 ? 1 : 1 - range(p, 0.1, 0.14) });
      gsap.set(timeText, { opacity: p < 0.1 ? 1 : 0 });
      clock.show(p > 0.06 && p < 0.96);
      const sec = 7 + range(p, 0.06, 0.95) * 24;
      if (clock.set(sec) && p < 0.45 && p > 0.06) play(ASSETS.audio.sfx.clockTick, 'tick', { volume: 0.65 });

      aimCamera(p);
      if (crossed(p, 0.12)) {
        room = play(ASSETS.audio.ambience.roomTone, 'roomTone', {
          channel: 'ambience',
          loop: true,
        });
        caption('مريم بتبني قطة من المكعبات.', 3000);
      }
      if (crossedBack(p, 0.12)) {
        room?.stop(400);
        room = null;
      }

      // ---- Beat 3: the drill
      gsap.set(red, { opacity: p >= 0.3 && p < 0.8 ? 1 : 0 });
      stage.classList.toggle('is-alarm', p >= 0.3 && p < 0.8);
      const inDrill = !!drill && p >= 0.3 && p < 0.95;
      gsap.set(kids, { opacity: inDrill ? 0 : 1 });
      if (drill) {
        gsap.set(drill, { opacity: inDrill ? 1 : 0 });
        drillClip.update(range(p, 0.3, 0.45), p >= 0.3 && p < 0.45);
        followDrill(p >= 0.3 && p < 0.45);
      }
      if (crossed(p, 0.3)) {
        alarm = play(ASSETS.audio.scene.alarmReal, 'alarm', {
          loop: true,
          volume: 0.95,
        });
        play(ASSETS.audio.scene.impact, null, { volume: 0.7 });
        caption('تدريب طوارئ… الكل بيقف في صف ورا المعلمة.', 3200);
        const ua = (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }).userActivation;
        if (!vibrated && 'vibrate' in navigator && (!ua || ua.hasBeenActive)) {
          vibrated = true;
          try {
            navigator.vibrate([200, 100, 200]);
          } catch {
            /* iOS: not supported */
          }
        }
      }
      if (crossedBack(p, 0.3)) {
        alarm?.stop(300);
        alarm = null;
      }

      // ---- Beat 4: POV cut — silence. Only Mariam keeps her colour.
      const pov = p >= 0.45 ? 1 : 0;
      const gray = Math.max(pov, range(p, 0.8, 0.86));
      // Keep fullscreen blur strictly on desktop tier 0 so mobile/tablet stays silky 60fps
      const blurPx = tier === 0 ? (p < 0.6 ? 4 : 1.5) : 0;
      const fx = pov ? `grayscale(${gray.toFixed(2)})${blurPx ? ` blur(${blurPx}px)` : ''} brightness(0.88)` : 'none';
      if (worldFx.style.filter !== fx) worldFx.style.filter = fx;
      const mGray = p >= 0.8 ? `grayscale(${range(p, 0.8, 0.86)})` : 'none';
      mariam.style.filter = mGray;
      if (hasEmpty) {
        const after = p >= 0.45;
        emptyRoom.style.opacity = after ? '1' : '0';
        mariamAlone.style.opacity = after ? '1' : '0';
        mariamAlone.style.filter = mGray;
        mariam.style.opacity = after ? '0' : '1';
      }
      if (crossed(p, 0.45)) {
        silence(150);
        silenceOn = true;
        caption('(صمت)', 2600);
        muffled = play(ASSETS.audio.scene.muffled, null, {
          channel: 'ambience',
          loop: true,
          volume: 0.5,
          ignoreSilence: true,
        });
      }
      if (crossedBack(p, 0.45)) {
        restore(200);
        silenceOn = false;
        muffled?.stop(300);
        muffled = null;
      }
      if (crossed(p, 0.6))
        drone = play(ASSETS.audio.scene.drone, 'lowDrone', {
          channel: 'ambience',
          loop: true,
          volume: 0.55,
          ignoreSilence: true,
        });
      if (crossedBack(p, 0.6) || crossed(p, 0.8)) {
        drone?.stop(p >= 0.8 ? 120 : 400);
        drone = null;
      }
      if (crossed(p, 0.8)) {
        muffled?.stop(120);
        muffled = null;
        play(ASSETS.audio.scene.shutterFreeze, 'titleHit', {
          volume: 0.6,
          ignoreSilence: true,
        });
      }

      // ---- Beat 5: dark + flashlight
      const darkK = found ? 1 - range(p, 0.74, 0.8) : range(p, 0.6, 0.64);
      gsap.set(dark, { opacity: p >= 0.6 && p < 0.8 ? darkK : 0 });
      if (p >= 0.66 && p < 0.8 && !found && lastP < p && !isPassing()) startGate();
      gsap.set(ring, { opacity: found && p >= 0.6 && p < 0.8 ? 1 : 0 });

      // ---- Beat 6: freeze frame (suppress duplicate subtitle pill while giant freeze line is on screen)
      const fz = range(p, 0.8, 0.83);
      gsap.set(freeze, { opacity: p >= 0.8 ? fz : 0 });
      gsap.set(flash, {
        opacity: p >= 0.8 && p < 0.815 ? 1 - range(p, 0.8, 0.815) : 0,
      });
      const ft = Math.round(range(p, 0.82, 0.88) * FREEZE_TEXT.length);
      freezeText.textContent = p >= 0.82 ? FREEZE_TEXT.slice(0, ft) : '';
      freezeText.classList.toggle('is-on', p >= 0.82 && ft > 0);
      suppressSubtitles(p >= 0.82);
      grain.set(p >= 0.8 ? 0.2 : 0.12);
      if (crossed(p, 0.88) && !froze && !isPassing()) {
        froze = true;
        void pauseScroll(1600);
      }

      lastP = p;
    },
  };
}

let silenceOn = false;
