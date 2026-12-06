import { gsap } from 'gsap';
import { Clip } from '../core/clip';
import { tier } from '../core/quality';
import type { Scene } from '../core/scroll';
import { range, isPassing } from '../core/scroll';
import { ASSETS, mediaImage, mediaVideo, exists, url } from '../core/assets';
import { play, silence, restore, type Handle, ScrubSound } from '../core/audio';
import { caption, clearSubtitles, narrationBeat, stopNarration } from '../core/subtitles';
import { clock, letterbox, grain, ripple, timeline } from '../core/film-ui';
import { getLenis, pauseScroll, setLerp } from '../core/lenis';
import { isAutoPlaying } from '../core/autoplay';
import { isReduced } from '../core/motion';
import { classroomBg, kidsLayer, mariamLayer } from './art';

const TIME_TEXT = 'الساعة ١٠:٤٢ صباحًا';
const FREEZE_TEXT = 'مريم ما سمعتش الإنذار.';
/** Where Mariam sits when real images replace the drawing (fraction of the stage). */
const MARIAM_FALLBACK_POS = { x: 0.76, y: 0.66 };

/** Where an object-fit: cover picture really lies inside its element's own (untransformed) box. */
function coverBox(el: HTMLImageElement): { ox: number; oy: number; dw: number; dh: number } | null {
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const nw = el.naturalWidth;
  const nh = el.naturalHeight;
  if (!w || !h || !nw || !nh) return null;
  const k = Math.max(w / nw, h / nh);
  const [px, py] = getComputedStyle(el)
    .objectPosition.split(' ')
    .map((v) => (v.endsWith('%') ? parseFloat(v) / 100 : 0.5));
  return {
    ox: (w - nw * k) * px,
    oy: (h - nh * k) * py,
    dw: nw * k,
    dh: nh * k,
  };
}
/** A point given in picture fractions, in the element's own box. */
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
  let autoTimer: number | undefined;
  let guideTimer: number | undefined;

  const crossed = (p: number, at: number) => lastP < at && p >= at;
  // the narrator opens the film over the clock, and returns when Mariam is found alone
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
  let hasEmpty = false;
  const drillClip = new Clip(() => drill);
  // the drill clip's own camera move (tracked offline: scale, x, y per frame, relative to frame 0)
  let track: { fps: number; t: number[][] } | null = null;
  void fetch(url(ASSETS.coldOpen.drillTrack))
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => (track = j))
    .catch(() => undefined);
  let followRaf = 0;
  const placeMariam = () => {
    const img = mariam.querySelector<HTMLImageElement>('img:not([hidden])');
    if (!drill || !track || !img) return;
    const f = Math.min(track.t.length - 1, Math.max(0, drill.currentTime * track.fps));
    const i = Math.floor(f);
    const a = track.t[i];
    const b = track.t[Math.min(i + 1, track.t.length - 1)];
    const m = f - i;
    const [s, tx, ty] = [0, 1, 2].map((c) => a[c] + (b[c] - a[c]) * m);
    // both pictures are 16:9 and laid out the same way (cover + the same object-position)
    const bw = img.offsetWidth;
    const bh = img.offsetHeight;
    const k = Math.max(bw / 16, bh / 9);
    const dw = 16 * k;
    const dh = 9 * k;
    const [px, py] = getComputedStyle(img)
      .objectPosition.split(' ')
      .map((v) => (v.endsWith('%') ? parseFloat(v) / 100 : 0.5));
    const ox = (bw - dw) * px;
    const oy = (bh - dh) * py;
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
  const crossedBack = (p: number, at: number) => lastP >= at && p < at;

  function mariamCenter() {
    // a marker that rides inside the camera-moved world, placed on her face every frame
    const r = faceMark.getBoundingClientRect();
    return { x: r.left + 1, y: r.top + 1 };
  }

  function applyLight() {
    dark.style.setProperty('--mx', `${light.x}px`);
    dark.style.setProperty('--my', `${light.y}px`);
    dark.style.setProperty('--r', `${light.r}px`);
  }

  function onPointer(e: PointerEvent) {
    if (!gating) return;
    light.x = e.clientX;
    light.y = e.clientY;
    applyLight();
  }

  function checkFound(dt: number) {
    if (!gating || found) return;
    const m = mariamCenter();
    const d = Math.hypot(m.x - light.x, m.y - light.y);
    dwell = d < light.r * 0.7 ? dwell + dt : 0;
    if (dwell > 600) markFound();
  }

  function markFound() {
    if (found) return;
    found = true;
    gating = false;
    clearTimeout(autoTimer);
    clearTimeout(guideTimer);
    const m = mariamCenter();
    ring.style.left = `${m.x}px`;
    ring.style.top = `${m.y}px`;
    gsap.fromTo(ring, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.6, ease: 'back.out(2)' });
    ripple(m.x, m.y, 3);
    gsap.to(light, {
      r: Math.max(innerWidth, innerHeight),
      duration: 1.6,
      ease: 'power2.inOut',
      onUpdate: applyLight,
    });
    caption('لقيناها… لسه بتلعب، ومش واخدة بالها.', 3000);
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
    caption('النور قطع… دوّر على مريم بالكشّاف', 4000);
    const touch = matchMedia('(pointer: coarse)').matches;
    // On touch: after 6s guide the light to her. Everywhere: auto-find after 10s.
    if (touch)
      guideTimer = window.setTimeout(() => {
        const m = mariamCenter();
        gsap.to(light, {
          x: m.x,
          y: m.y,
          duration: 1.4,
          ease: 'power2.inOut',
          onUpdate: applyLight,
        });
      }, 6000);
    // while the film plays itself, the light finds her sooner
    autoTimer = window.setTimeout(markFound, isAutoPlaying() ? 4500 : 10000);
  }

  let rafLast = performance.now();
  const loop = (t: number) => {
    checkFound(t - rafLast);
    rafLast = t;
    requestAnimationFrame(loop);
  };

  // ---- Camera: it stays on Mariam (also called every frame while the drill clip plays)
  let mTrack = { s: 1, x: 0, y: 0 };
  let camP = 0;
  function aimCamera(p: number): void {
    camP = p;
    // Wide on the room → slow push to a medium shot of her →
    // the alarm knocks it back (a short shake) → slow push on her, alone, after everyone has gone.
    const io = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
    let cam = 1;
    if (p < 0.29) cam = 1 + io(range(p, 0.11, 0.29)) * 0.55;
    else if (p < 0.45) cam = 1.55 - io(range(p, 0.29, 0.315)) * 0.47;
    else cam = 1.08 + io(range(p, 0.45, 0.8)) * 0.36 + range(p, 0.8, 0.86) * 0.04;
    const shakeK = p >= 0.3 && p < 0.34 && !isReduced() ? 1 - range(p, 0.3, 0.34) : 0;
    // where Mariam's face is in the unscaled frame (layout geometry, never the moving camera)
    const isAlone = hasEmpty && p >= 0.45;
    const faceImg = isAlone ? mariamAlone : mariam.querySelector<HTMLImageElement>('img:not([hidden])');
    const box = faceImg ? coverBox(faceImg) : null;
    const raw = (faceImg && coverPoint(faceImg, isAlone ? 0.665 : 0.82, isAlone ? 0.56 : 0.58)) || {
      x: innerWidth * MARIAM_FALLBACK_POS.x,
      y: innerHeight * MARIAM_FALLBACK_POS.y,
    };
    // during the drill she rides the clip's own camera move (see placeMariam)
    const mt = isAlone ? { s: 1, x: 0, y: 0 } : mTrack;
    const f = { x: mt.x + mt.s * raw.x, y: mt.y + mt.s * raw.y };
    // reframe: scale around her face, then slide her toward the frame's sweet spot,
    // never so far that the edge of the picture shows
    faceMark.style.left = `${f.x}px`;
    faceMark.style.top = `${f.y}px`;
    const W = innerWidth;
    const H = innerHeight;
    const portrait = H > W;
    // on a phone the frame is narrow, so it always keeps her centred; on a wide screen it eases toward her
    const k = portrait ? 1 : Math.min(1, (cam - 1) / 0.3);
    const tx = W * (portrait ? 0.5 : 0.6);
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    // the room's picture (not just the screen) bounds the move, so its edge never shows
    const m = box ? { l: box.ox, t: box.oy, r: box.ox + box.dw, b: box.oy + box.dh } : { l: 0, t: 0, r: W, b: H };
    const dx = clamp((tx - f.x) * k, W - f.x - (m.r - f.x) * cam, -(f.x + (m.l - f.x) * cam));
    const dy = clamp((H * 0.5 - f.y) * k, H - f.y - (m.b - f.y) * cam, -(f.y + (m.t - f.y) * cam));
    gsap.set(world, {
      scale: cam,
      x: dx + Math.sin(p * 900) * 7 * shakeK,
      y: dy + Math.cos(p * 1300) * 5 * shakeK,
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
      freeze = stage.querySelector('.co-freeze')!;
      freezeText = stage.querySelector('.co-freeze-text')!;
      flash = stage.querySelector('.co-flash')!;
      ring = stage.querySelector('.found-ring')!;

      const bg = stage.querySelector('.co-bg') as HTMLElement;
      void mediaImage(ASSETS.coldOpen.classroomBg, bg.querySelector('img')!, bg.querySelector('svg'), stage);
      void mediaImage(ASSETS.coldOpen.kidsLayer, kids.querySelector('img')!, kids.querySelector('svg'), stage);
      void mediaImage(ASSETS.coldOpen.mariamLayer, mariam.querySelector('img')!, mariam.querySelector('svg'), stage);
      void mediaVideo(ASSETS.coldOpen.drillVideo, worldFx, 'layer co-drill').then((v) => {
        drill = v;
        // the empty room after the drill sits above the clip
        if (v) worldFx.appendChild(emptyRoom);
      });
      // After the drill: the same room, empty, with Mariam still at her blocks (one frame, so nothing slides apart)
      emptyRoom = stage.querySelector('.co-empty')!;
      mariamAlone = stage.querySelector('.co-mariam-empty')!;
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
      requestAnimationFrame(loop);
    },
    enter(dir) {
      setLerp(0.05); // heavy, tense scroll
      timeline.show(false);
      letterbox.open(2.39);
      grain.set(0.12);
      if (dir < 0 && lastP > 0.1 && lastP < 0.45)
        room = play(ASSETS.audio.ambience.roomTone, 'roomTone', {
          channel: 'ambience',
          loop: true,
        });
    },
    leave() {
      setLerp();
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
      // each character lands with its own sound: a soft key for letters, a crisp digital beep for the time
      if (typed > typedShown && !isPassing()) {
        const ch = TIME_TEXT[typed - 1] ?? '';
        play(/[٠-٩:]/.test(ch) ? ASSETS.audio.scene.digit : ASSETS.audio.scene.key, 'tick', { volume: /[٠-٩:]/.test(ch) ? 0.55 : 0.32 });
      }
      typedShown = typed;
      timeText.textContent = TIME_TEXT.slice(0, typed);
      gsap.set(black, { opacity: p < 0.1 ? 1 : 1 - range(p, 0.1, 0.14) }); // no black tail: the film dissolves into the title
      gsap.set(timeText, { opacity: p < 0.1 ? 1 : 0 });
      clock.show(p > 0.06 && p < 0.96);
      const sec = 7 + range(p, 0.06, 0.95) * 24;
      if (clock.set(sec) && p < 0.45 && p > 0.06) play(ASSETS.audio.sfx.clockTick, 'tick', { volume: 0.7 });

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
      const drillK = range(p, 0.3, 0.42);
      gsap.set(red, { opacity: p >= 0.3 && p < 0.8 ? 1 : 0 });
      stage.classList.toggle('is-alarm', p >= 0.3 && p < 0.8);
      // the classmates' layer never slides (their desks are painted in it); the drill clip takes over the room
      void drillK;
      // the drill is a hard cut on the alarm's hit (no double exposure of two different rooms)
      const inDrill = !!drill && p >= 0.3 && p < 0.95;
      gsap.set(kids, { opacity: inDrill ? 0 : 1 });
      // the generated drill clip (children line up and leave) plays at its own speed; Mariam's layer stays on top
      // and follows the clip's camera, so she and her desk stay planted in the room
      if (drill) {
        gsap.set(drill, { opacity: inDrill ? 1 : 0 });
        drillClip.update(range(p, 0.3, 0.45), p >= 0.3 && p < 0.45);
        followDrill(p >= 0.3 && p < 0.45);
      }
      drillSound.update(range(p, 0.3, 0.45), p >= 0.3 && p < 0.45);
      if (crossed(p, 0.3)) {
        // the drill hits at once: a real school fire bell, full level, and a low impact under the cut
        alarm = play(ASSETS.audio.scene.alarmReal, 'alarm', {
          loop: true,
          volume: 1,
        });
        play(ASSETS.audio.scene.impact, null, { volume: 0.7 });
        caption('تدريب طوارئ… الكل بيقف في صف ورا المعلمة.', 3200);
        if (!vibrated && 'vibrate' in navigator) {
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
      // the blur is the costliest effect in the film: full on desktop, lighter on phones
      const blurPx = tier === 0 ? (p < 0.6 ? 5 : 2) : p < 0.6 ? 2 : 0;
      const fx = pov ? `grayscale(${gray.toFixed(2)}) blur(${blurPx}px) brightness(0.92)` : 'none';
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
        // what Mariam hears: almost nothing — the world through cotton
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
      // the search in the dark: a low, slow pulse of tension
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
      // the freeze is true silence — only the narrator's voice
      if (crossed(p, 0.8)) {
        muffled?.stop(120);
        muffled = null;
        play(ASSETS.audio.scene.impact, null, {
          volume: 0.45,
          ignoreSilence: true,
        });
      }

      // ---- Beat 5: dark + flashlight
      const darkK = found ? 1 - range(p, 0.74, 0.8) : range(p, 0.6, 0.64);
      gsap.set(dark, { opacity: p >= 0.6 && p < 0.8 ? darkK : 0 });
      if (p >= 0.66 && p < 0.8 && !found && lastP < p && !isPassing()) startGate();
      gsap.set(ring, { opacity: found && p >= 0.6 && p < 0.8 ? 1 : 0 });

      // ---- Beat 6: freeze frame
      const fz = range(p, 0.8, 0.83);
      gsap.set(freeze, { opacity: p >= 0.8 ? fz : 0 });
      gsap.set(flash, {
        opacity: p >= 0.8 && p < 0.815 ? 1 - range(p, 0.8, 0.815) : 0,
      });
      const ft = Math.round(range(p, 0.82, 0.88) * FREEZE_TEXT.length);
      freezeText.textContent = p >= 0.82 ? FREEZE_TEXT.slice(0, ft) : '';
      grain.set(p >= 0.8 ? 0.2 : 0.12);
      if (crossed(p, 0.8)) clearSubtitles();
      if (crossed(p, 0.88) && !froze && !isPassing()) {
        froze = true;
        void pauseScroll(2200);
      }

      lastP = p;
    },
  };
}

let silenceOn = false;
