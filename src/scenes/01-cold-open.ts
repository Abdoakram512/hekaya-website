import { gsap } from 'gsap';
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
  const intro = narrationBeat(ASSETS.audio.narration.n01, ASSETS.subtitles.n01, ["استنى… بص على الساعة.", "عشرة… واتنين وأربعين دقيقة.", "يوم عادي… في فصل عادي.", "مريم قاعدة في مكانها… بتبني قطة من المكعبات… حتة… حتة.", "بس بعد ثواني… كل حاجة هتتغيّر."], 0.015);
  const alone = narrationBeat(ASSETS.audio.narration.n01b, ASSETS.subtitles.n01b, ["الإنذار بيرن… الكل قام… الكل خرج.", "ومريم؟", "لسه مكانها. مريم… ما سمعتش الإنذار."], 0.8);
  let emptyRoom: HTMLImageElement;
  let mariamAlone: HTMLImageElement;
  let hasEmpty = false;
  const drillSound = new ScrubSound(ASSETS.audio.scene.drill, { volume: 0.85 });
  const crossedBack = (p: number, at: number) => lastP >= at && p < at;

  function mariamCenter() {
    if (hasEmpty && lastP >= 0.45) {
      // her head in the empty-room frame (fractions of the frame)
      const r = mariamAlone.getBoundingClientRect();
      return { x: r.left + r.width * 0.665, y: r.top + r.height * 0.56 };
    }
    const g = mariam.querySelector('#mariam') as SVGGElement | null;
    if (g) {
      const r = g.getBoundingClientRect();
      return { x: r.left + r.width * 0.62, y: r.top + r.height * 0.3 };
    }
    const s = stage.getBoundingClientRect();
    return { x: s.width * MARIAM_FALLBACK_POS.x, y: s.height * MARIAM_FALLBACK_POS.y };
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
    gsap.to(light, { r: Math.max(innerWidth, innerHeight), duration: 1.6, ease: 'power2.inOut', onUpdate: applyLight });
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
        gsap.to(light, { x: m.x, y: m.y, duration: 1.4, ease: 'power2.inOut', onUpdate: applyLight });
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
      if (dir < 0 && lastP > 0.1 && lastP < 0.45) room = play(ASSETS.audio.ambience.roomTone, 'roomTone', { channel: 'ambience', loop: true });
    },
    leave() {
      setLerp();
      clock.show(false);
      room?.stop(600);
      alarm?.stop(600);
      room = alarm = null;
      drillSound.stop();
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
      timeText.textContent = TIME_TEXT.slice(0, typed);
      gsap.set(black, { opacity: p < 0.1 ? 1 : 1 - range(p, 0.1, 0.14) }); // no black tail: the film dissolves into the title
      gsap.set(timeText, { opacity: p < 0.1 ? 1 : 0 });
      clock.show(p > 0.06 && p < 0.96);
      const sec = 7 + range(p, 0.06, 0.95) * 24;
      if (clock.set(sec) && p < 0.45 && p > 0.06) play(ASSETS.audio.sfx.clockTick, 'tick', { volume: 0.7 });

      // ---- Beat 2: classroom, parallax push-in
      const push = range(p, 0.1, 0.8);
      gsap.set(world, { scale: 1 + push * 0.08 + range(p, 0.8, 0.86) * 0.04 });
      if (crossed(p, 0.12)) {
        room = play(ASSETS.audio.ambience.roomTone, 'roomTone', { channel: 'ambience', loop: true });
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
      gsap.set(kids, { opacity: p < 0.3 ? 1 : 1 - drillK });
      // the generated drill clip (children line up and leave) plays over the room; Mariam's layer stays on top
      if (drill) {
        gsap.set(drill, { opacity: p >= 0.29 && p < 0.95 ? range(p, 0.29, 0.31) : 0 });
        if (drill.duration) drill.currentTime = range(p, 0.3, 0.45) * (drill.duration - 0.05);
      }
      drillSound.update(range(p, 0.3, 0.45), p >= 0.3 && p < 0.45);
      if (crossed(p, 0.3)) {
        alarm = play(ASSETS.audio.sfx.alarm, 'alarm', { loop: true, volume: 0.9 });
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
      worldFx.style.filter = pov ? `grayscale(${gray}) blur(${p < 0.6 ? 5 : 2}px) brightness(0.92)` : 'none';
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
      }
      if (crossedBack(p, 0.45)) {
        restore(200);
        silenceOn = false;
      }

      // ---- Beat 5: dark + flashlight
      const darkK = found ? 1 - range(p, 0.74, 0.8) : range(p, 0.6, 0.64);
      gsap.set(dark, { opacity: p >= 0.6 && p < 0.8 ? darkK : 0 });
      if (p >= 0.66 && p < 0.8 && !found && lastP < p && !isPassing()) startGate();
      gsap.set(ring, { opacity: found && p >= 0.6 && p < 0.8 ? 1 : 0 });

      // ---- Beat 6: freeze frame
      const fz = range(p, 0.8, 0.83);
      gsap.set(freeze, { opacity: p >= 0.8 ? fz : 0 });
      gsap.set(flash, { opacity: p >= 0.8 && p < 0.815 ? 1 - range(p, 0.8, 0.815) : 0 });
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
