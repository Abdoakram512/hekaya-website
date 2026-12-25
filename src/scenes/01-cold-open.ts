import { gsap } from 'gsap';
import { Clip } from '../core/clip';
import { tier } from '../core/quality';
import type { Scene } from '../core/scroll';
import { range, isPassing } from '../core/scroll';
import { ASSETS, mediaVideo, url } from '../core/assets';
import { bed, ClipSound, muffle, play } from '../core/audio';
import { caption, suppressSubtitles } from '../core/subtitles';
import { clock, letterbox, grain, ripple, timeline } from '../core/film-ui';
import { frame, Glow, inFrame, offerTurn } from '../core/frame';
import { lens, type LensShot } from '../core/lens';
import { getLenis, pauseScroll, setLerp } from '../core/lenis';
import { isAutoPlaying } from '../core/autoplay';
import { isReduced } from '../core/motion';
import { voices } from '../content/narration';

const TIME_TEXT = 'الساعة ١٠:٤٢ صباحًا';
const FREEZE_TEXT = 'مريم ما سمعتش الإنذار.';

/** Beats of the scene (fractions of its scroll) */
const B = { picture: 0.1, alarm: 0.3, alone: 0.45, dark: 0.6, gate: 0.66, freeze: 0.8 };
/** Where things are in the pictures (fractions of the 16:9 frame) */
const FACE_OPEN = [0.632, 0.57] as const;
const FACE_ALONE = [0.645, 0.6] as const;
const LAMP = [0.41, 0.125] as const;

export function coldOpen(): Scene {
  let stage: HTMLElement;
  let world: HTMLElement;
  let aloneEl: HTMLElement;
  let alonePic: HTMLImageElement;
  let openStill: HTMLImageElement;
  let red: HTMLElement;
  let black: HTMLElement;
  let timeText: HTMLElement;
  let dark: HTMLElement;
  let darkCue: HTMLElement;
  let freeze: HTMLElement;
  let freezeText: HTMLElement;
  let flash: HTMLElement;
  let ring: HTMLElement;
  let faceMark: HTMLElement;
  let open: HTMLVideoElement | null = null;
  let drill: HTMLVideoElement | null = null;
  let glow: Glow;

  let lastP = 0;
  let found = false;
  let gating = false;
  let froze = false;
  let vibrated = false;
  let typedShown = 0;
  let cutAt = 0; // when the alone shot began
  let wide = false;
  const light = { x: innerWidth * 0.3, y: innerHeight * 0.5, r: 170 };
  let dwell = 0;
  let gateRaf = 0;
  let rafLast = 0;
  let autoTimer: number | undefined;
  let guideTimer: number | undefined;

  const morning = voices.morning();
  const alarmLines = voices.alarm();
  const drillClip = new Clip(() => drill, new ClipSound(ASSETS.audio.scene.drill, 0.85));
  const room = bed(ASSETS.audio.ambience.roomTone, 'roomTone');
  const alarm = bed(ASSETS.audio.scene.alarmReal, 'alarm', { channel: 'sfx', volume: 0.95 });
  // what is left inside her silence: heard clearly while the rest of the world is muffled
  const hush = bed(ASSETS.audio.scene.muffled, null, { volume: 0.5, clear: true });
  const drone = bed(ASSETS.audio.scene.drone, 'lowDrone', { volume: 0.55, clear: true });

  // the alarm keeps calling: its rings cross the empty room and break on her
  const aloneShot: LensShot = {
    picture: () => alonePic,
    from: LAMP,
    girl: FACE_ALONE,
    bubble: 0.3,
    beats: [0],
    every: 0.85,
    clock: () => (performance.now() - cutAt) / 1000,
    tint: [1, 0.36, 0.24],
    power: () => (lastP < B.dark ? 1 : 0),
  };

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
    applyLight(Math.max(0, Math.min(1, 1 - d / (Math.min(innerWidth, innerHeight) * 0.55))));
  }

  function stopGateLoop() {
    cancelAnimationFrame(gateRaf);
    gateRaf = 0;
  }

  function runGateLoop(t: number) {
    if (!gating || found) return;
    const dt = t - rafLast;
    rafLast = t;
    const m = mariamCenter();
    dwell = Math.hypot(m.x - light.x, m.y - light.y) < light.r * 0.78 ? dwell + dt : 0;
    if (dwell > 550) return markFound();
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
    gsap.to(light, { r: Math.max(innerWidth, innerHeight), duration: 1.4, ease: 'power2.inOut', onUpdate: () => applyLight(1) });
    caption('لقيناها… لسه بتلعب، ومش واخدة بالها.', 2800);
    getLenis().start();
  }

  /** the viewer jumped away while the lights were still out */
  function dropGate() {
    darkCue.classList.add('is-gone');
    if (!gating) return;
    gating = false;
    stopGateLoop();
    clearTimeout(autoTimer);
    clearTimeout(guideTimer);
    getLenis().start();
  }

  function startGate() {
    if (found || gating) return;
    gating = true;
    if (isReduced()) return markFound();
    getLenis().stop();
    light.r = Math.min(170, frame.h * 0.42);
    applyLight();
    darkCue.classList.remove('is-gone');
    caption('النور قطع… دوّر على مريم بالكشّاف', 3800);
    rafLast = performance.now();
    stopGateLoop();
    gateRaf = requestAnimationFrame(runGateLoop);
    if (matchMedia('(pointer: coarse)').matches)
      guideTimer = window.setTimeout(() => {
        const m = mariamCenter();
        gsap.to(light, { x: m.x, y: m.y, duration: 1.3, ease: 'power2.inOut', onUpdate: () => applyLight(0.8) });
      }, 4500);
    autoTimer = window.setTimeout(markFound, isAutoPlaying() ? 4000 : 9000);
  }

  // ---- Camera. On phones the whole picture stays in view; on computers it leans in towards Mariam.
  const io = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  function aimCamera(p: number): void {
    const alone = p >= B.alone;
    const inDrill = p >= B.alarm && !alone;
    let cam: number;
    if (frame.whole) cam = alone ? 1 + io(range(p, B.alone, B.freeze)) * 0.1 : inDrill ? 1.015 : 1;
    else if (inDrill) cam = 1.03 + range(p, B.alarm, B.alone) * 0.04;
    else cam = alone ? 1.02 + io(range(p, B.alone, B.freeze)) * 0.3 : 1.02 + io(range(p, 0.11, 0.29)) * 0.4;
    const [fx, fy] = inDrill ? [0.6, 0.45] : alone ? FACE_ALONE : FACE_OPEN;
    const f = inFrame(fx, fy);
    faceMark.style.left = `${f.x}px`;
    faceMark.style.top = `${f.y}px`;
    const { w: W, h: H } = frame;
    // she drifts towards the middle as the camera closes in, and the picture always covers its box
    const k = Math.min(1, (cam - 1) / 0.3);
    const clamp = (v: number, lo: number, hi: number) => (lo <= hi ? Math.max(lo, Math.min(hi, v)) : (lo + hi) / 2);
    const dx = clamp((W * 0.56 - f.x) * k, (W - f.x) * (1 - cam), f.x * (cam - 1));
    const dy = clamp((H * 0.5 - f.y) * k, (H - f.y) * (1 - cam), f.y * (cam - 1));
    const shake = inDrill && !isReduced() ? (1 - range(p, B.alarm, B.alarm + 0.035)) * (frame.whole ? 0.4 : 1) : 0;
    gsap.set(world, {
      scale: cam,
      x: dx + Math.sin(p * 900) * 5 * shake,
      y: dy + Math.cos(p * 1300) * 3 * shake,
      transformOrigin: `${f.x}px ${f.y}px`,
    });
  }

  return {
    id: '01',
    title: 'الافتتاحية',
    vh: 6,
    chapter: true,
    sounds: [
      ASSETS.audio.scene.digit,
      ASSETS.audio.scene.key,
      ASSETS.audio.sfx.clockTick,
      ASSETS.audio.ambience.roomTone,
      ASSETS.audio.scene.drill,
      ASSETS.audio.scene.alarmReal,
      ASSETS.audio.scene.impact,
      ASSETS.audio.scene.muffled,
      ASSETS.audio.scene.drone,
      ASSETS.audio.scene.shutterFreeze,
      ASSETS.audio.narration.n01b,
    ],
    voice: morning,
    build(s) {
      stage = s;
      stage.classList.add('co');
      stage.innerHTML = `
        <div class="film-frame">
          <div class="co-world">
            <img class="co-pic co-open-still" alt="" src="${url(ASSETS.coldOpen.openStill)}" />
            <div class="co-alone">
              <img class="co-pic" alt="" src="${url(ASSETS.coldOpen.aloneStill)}" />
              <img class="co-pic co-alone__world" alt="" src="${url(ASSETS.coldOpen.aloneStill)}" />
            </div>
            <div class="co-red" aria-hidden="true"></div>
            <i class="co-face" aria-hidden="true"></i>
          </div>
          <div class="co-freeze" aria-hidden="true"></div>
          <div class="co-flash" aria-hidden="true"></div>
        </div>
        <div class="co-dark" aria-hidden="true"></div>
        <div class="co-dark-cue is-gone" aria-hidden="true">حرّك الكشّاف عشان تلاقي مريم</div>
        <div class="co-freeze-text"></div>
        <div class="co-black"><p class="co-time"></p></div>
        <div class="found-ring" aria-hidden="true"></div>`;
      world = stage.querySelector('.co-world')!;
      openStill = stage.querySelector('.co-open-still')!;
      aloneEl = stage.querySelector('.co-alone')!;
      alonePic = aloneEl.querySelector('img')!;
      red = stage.querySelector('.co-red')!;
      black = stage.querySelector('.co-black')!;
      timeText = stage.querySelector('.co-time')!;
      dark = stage.querySelector('.co-dark')!;
      darkCue = stage.querySelector('.co-dark-cue')!;
      freeze = stage.querySelector('.co-freeze')!;
      freezeText = stage.querySelector('.co-freeze-text')!;
      flash = stage.querySelector('.co-flash')!;
      ring = stage.querySelector('.found-ring')!;
      faceMark = stage.querySelector('.co-face')!;
      glow = new Glow(stage, () => (lastP >= B.alone ? alonePic : lastP >= B.alarm ? drill : open?.readyState ? open : openStill));

      const [lx, ly] = LAMP;
      red.style.setProperty('--lx', `${lx * 100}%`);
      red.style.setProperty('--ly', `${ly * 100}%`);
      void mediaVideo(ASSETS.coldOpen.drillVideo, world, 'co-pic co-drill').then((v) => (drill = v));
      void mediaVideo(ASSETS.coldOpen.openVideo, world, 'co-pic co-open').then((v) => {
        open = v;
        if (v) v.loop = true;
      });

      applyLight();
      window.addEventListener('pointermove', onPointer);
      window.addEventListener('pointerdown', onPointer);
      window.addEventListener('resize', () => aimCamera(lastP));
    },
    enter() {
      setLerp(0.055);
      timeline.show(false);
      wide = false;
      letterbox.open(2.39);
      grain.set(0.12);
      glow.on(true);
    },
    leave() {
      setLerp();
      dropGate();
      drillClip.stop();
      open?.pause();
      glow.on(false);
      offerTurn(false);
      lens.hide(aloneShot);
      suppressSubtitles(false);
      clock.show(false);
      alarmLines.leave();
      for (const b of [room, alarm, hush, drone]) b.set(false, 600);
      muffle(0, 1200);
      typedShown = 0;
    },
    update(p, dir) {
      const crossed = (at: number) => lastP < at && p >= at;
      alarmLines.update(p, dir);

      // ---- Beat 1: black, the hour typed letter by letter, the clock
      const typed = Math.round(range(p, 0.012, 0.045) * TIME_TEXT.length);
      if (typed > typedShown && !isPassing()) {
        const digit = /[٠-٩:]/.test(TIME_TEXT[typed - 1] ?? '');
        play(digit ? ASSETS.audio.scene.digit : ASSETS.audio.scene.key, 'tick', { volume: digit ? 0.5 : 0.3 });
      }
      typedShown = typed;
      timeText.textContent = TIME_TEXT.slice(0, typed);
      gsap.set(black, { opacity: 1 - range(p, B.picture, B.picture + 0.035) });
      gsap.set(timeText, { opacity: 1 - range(p, B.picture - 0.02, B.picture) });
      clock.show(p > 0.06 && p < 0.96);
      if (clock.set(7 + range(p, 0.06, 0.95) * 24) && p < B.alone && p > 0.06) play(ASSETS.audio.sfx.clockTick, 'tick', { volume: 0.65 });

      // ---- Beat 2: an ordinary morning — Mariam at her blocks, in one real shot
      const inOpen = p >= 0.06 && p < B.alarm;
      offerTurn(p >= 0.13 && p < B.alarm && !isPassing());
      if (open) {
        if (inOpen && open.paused && !isPassing()) void open.play().catch(() => undefined);
        else if (!inOpen && !open.paused) open.pause();
        open.style.opacity = p < B.alarm ? '1' : '0';
      }

      // ---- Beat 3: the drill — a hard cut, then the same frame again without the others
      const inDrill = p >= B.alarm && p < B.alone;
      if (drill) drill.style.opacity = inDrill ? '1' : '0';
      drillClip.update(range(p, B.alarm, B.alone), inDrill);
      if (crossed(B.alarm)) {
        play(ASSETS.audio.scene.impact, null, { volume: 0.7 });
        caption('(إنذار الطوارئ بيرن)', 3200);
        const ua = (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }).userActivation;
        if (!vibrated && !isPassing() && 'vibrate' in navigator && (!ua || ua.hasBeenActive)) {
          vibrated = true;
          navigator.vibrate([200, 100, 200]);
        }
      }

      // ---- Beat 4: everyone has left. We hear the alarm the way she does: hardly at all.
      const alone = p >= B.alone;
      if (alone && !cutAt) cutAt = performance.now();
      if (!alone) cutAt = 0;
      aloneEl.style.opacity = alone ? '1' : '0';
      if (alone !== wide && !isPassing()) {
        // the frame opens up around the silence, so the calling lamp and Mariam are both in it
        wide = alone;
        letterbox.open(alone ? 1.9 : 2.39, 0.9);
      }
      stage.classList.toggle('is-deaf', alone);
      if (crossed(B.alone)) caption('(صمت)', 2600);
      if (!isPassing()) muffle(alone ? 1 : 0, alone ? 420 : 250);
      if (alone && p < B.freeze && !isPassing()) lens.show(world, aloneShot);
      else lens.hide(aloneShot);
      red.classList.toggle('is-on', p >= B.alarm && p < B.dark);
      red.classList.toggle('is-lamp', alone);

      room.set(p >= B.picture && p < B.alone);
      alarm.set(p >= B.alarm && p < B.dark, 700);
      hush.set(alone && p < B.freeze, p >= B.freeze ? 120 : 300);
      drone.set(p >= B.dark && p < B.freeze, p >= B.freeze ? 120 : 400);

      aimCamera(p);

      // ---- Beat 5: the light goes out — find her with the torch
      const darkK = found ? 1 - range(p, 0.74, B.freeze) : range(p, B.dark, B.dark + 0.04);
      gsap.set(dark, { opacity: p >= B.dark && p < B.freeze ? darkK : 0 });
      if (p >= B.gate && p < B.freeze && !found && lastP < p && !isPassing()) startGate();
      if (p >= B.freeze || p < B.dark) dropGate();
      gsap.set(ring, { opacity: found && p >= B.dark && p < B.freeze ? 1 : 0 });

      // ---- Beat 6: freeze frame (the giant line replaces the subtitle)
      if (crossed(B.freeze)) play(ASSETS.audio.scene.shutterFreeze, 'titleHit', { volume: 0.75, clear: true });
      gsap.set(freeze, { opacity: p >= B.freeze ? range(p, B.freeze, B.freeze + 0.02) : 0 });
      gsap.set(flash, { opacity: p >= B.freeze && p < B.freeze + 0.015 ? 1 - range(p, B.freeze, B.freeze + 0.015) : 0 });
      const ft = Math.round(range(p, 0.82, 0.88) * FREEZE_TEXT.length);
      freezeText.textContent = p >= 0.82 ? FREEZE_TEXT.slice(0, ft) : '';
      freezeText.classList.toggle('is-on', p >= 0.82 && ft > 0);
      suppressSubtitles(p >= 0.82 && p < 1);
      grain.set(p >= B.freeze ? 0.2 : 0.12);
      if (crossed(0.9) && !froze && !isPassing()) {
        froze = true;
        void pauseScroll(1400);
      }
      if (tier === 0) dark.classList.toggle('is-soft', p >= B.dark);

      lastP = p;
    },
  };
}
