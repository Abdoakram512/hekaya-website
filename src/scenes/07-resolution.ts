import { gsap } from 'gsap';
import { isReduced } from '../core/motion';
import { Clip } from '../core/clip';
import type { Scene } from '../core/scroll';
import { range } from '../core/scroll';
import { ASSETS, mediaImage, mediaVideo } from '../core/assets';
import { play, restore, ScrubSound, type Handle } from '../core/audio';
import { caption, narrationBeat, stopNarration } from '../core/subtitles';
import { clock, letterbox, ripple } from '../core/film-ui';
import { signNarrator } from '../core/sign-narrator';
import { addSticker } from '../core/state';
import { assemblyYard, classroomBg, kidsLayer, mariamLayer } from './art';

const OLD = 'مريم ما سمعتش الإنذار.';
const NEW = 'مريم ما سمعتش الإنذار… بس شافته.';

/** Scene 07 — the same 10:42 moment as the cold open, after training. */
export function resolution(): Scene {
  let stage: HTMLElement;
  let card: HTMLElement;
  let world: HTMLElement;
  let kids: HTMLElement;
  let mariam: HTMLElement;
  let light: HTMLElement;
  let notice: HTMLElement;
  let alarmRing: HTMLElement;
  let yard: HTMLElement;
  let callback: HTMLElement;
  let oldLine: HTMLElement;
  let newLine: HTMLElement;
  let video: HTMLVideoElement | null = null;
  let alarm: Handle | null = null;
  let room: Handle | null = null;
  let lastP = 0;
  const seen = narrationBeat(ASSETS.audio.narration.n07, ASSETS.subtitles.n07, ["الإنذار… رجع تاني.", "المرة دي… مريم رفعت عينها.", "وشافت النور!", "شافت علامة الخروج… ومشيت مع زمايلها لحد نقطة التجمع.", "مريم ما سمعتش الإنذار… بس شافته."], 0.12);
  const clipSound = new ScrubSound(ASSETS.audio.scene.resolution, { volume: 0.9 });
  const clip = new Clip(() => video, clipSound);
  let pushing = false;
  const unpush = () => {
    if (!video) return;
    pushing = false;
    gsap.killTweensOf(video);
    gsap.set(video, { scale: 1 });
  };
  // where the red light sits in the generated clip (fraction of the frame)
  const LIGHT = { x: 0.401, y: 0.108 };

  const placeRing = () => {
    if (video?.videoWidth) {
      // object-fit: cover — map the light's spot in the frame to the screen
      const r = video.getBoundingClientRect();
      const k = Math.max(r.width / video.videoWidth, r.height / video.videoHeight);
      const w = video.videoWidth * k;
      const h = video.videoHeight * k;
      alarmRing.style.left = `${r.left + (r.width - w) / 2 + LIGHT.x * w}px`;
      alarmRing.style.top = `${r.top + (r.height - h) / 2 + LIGHT.y * h}px`;
      return;
    }
    const g = stage.querySelector('#alarm-light') as SVGGElement | null;
    const r = g?.getBoundingClientRect();
    if (!r || !r.width) return;
    alarmRing.style.left = `${r.left + r.width / 2}px`;
    alarmRing.style.top = `${r.top + r.height / 2}px`;
  };

  return {
    id: '07',
    title: 'بعد التدريب',
    vh: 5.5,
    chapter: true,
    build(s) {
      stage = s;
      stage.classList.add('co', 'rs');
      stage.innerHTML = `
        <div class="co-world rs-world">
          <div class="layer co-bg"><img alt="" hidden />${classroomBg}</div>
          <div class="layer co-kids"><img alt="" hidden />${kidsLayer}</div>
          <div class="co-red rs-light" aria-hidden="true"></div>
          <div class="layer co-mariam"><img alt="" hidden />${mariamLayer}<span class="rs-notice">!</span></div>
        </div>
        <div class="layer rs-yard"><img alt="" hidden />${assemblyYard}</div>
        <div class="found-ring rs-ring" aria-hidden="true"></div>
        <div class="rs-callback">
          <p class="rs-old">${OLD}</p>
          <p class="rs-new">${NEW}</p>
        </div>
        <div class="pr-card rs-card"><p>الساعة ١٠:٤٢ صباحًا… بعد التدريب</p></div>`;
      card = stage.querySelector('.rs-card')!;
      world = stage.querySelector('.rs-world')!;
      kids = stage.querySelector('.co-kids')!;
      mariam = stage.querySelector('.co-mariam')!;
      light = stage.querySelector('.rs-light')!;
      notice = stage.querySelector('.rs-notice')!;
      alarmRing = stage.querySelector('.rs-ring')!;
      yard = stage.querySelector('.rs-yard')!;
      callback = stage.querySelector('.rs-callback')!;
      oldLine = stage.querySelector('.rs-old')!;
      newLine = stage.querySelector('.rs-new')!;
      void mediaImage(ASSETS.resolution.yard, yard.querySelector('img')!, yard.querySelector('svg'), stage);
      // same classroom art as the cold open, so the callback reads as the same moment
      const bgEl = stage.querySelector('.co-bg') as HTMLElement;
      void mediaImage(ASSETS.coldOpen.classroomBg, bgEl.querySelector('img')!, bgEl.querySelector('svg'), stage);
      void mediaImage(ASSETS.coldOpen.kidsLayer, kids.querySelector('img')!, kids.querySelector('svg'), stage);
      void mediaImage(ASSETS.coldOpen.mariamLayer, mariam.querySelector('img')!, mariam.querySelector('svg'), stage);
      void mediaVideo(ASSETS.resolution.video, world, 'layer co-drill').then((v) => {
        video = v;
        // when the clip has played out, the camera keeps creeping in on Mariam as she heads for the door,
        // so the last frame never looks frozen while the narrator finishes
        v?.addEventListener('ended', () => {
          if (!v || isReduced()) return;
          pushing = true;
          gsap.to(v, { scale: 1.14, duration: 14, ease: 'sine.out', transformOrigin: '57% 62%' });
        });
        // the clip is the whole shot: the same classroom, Mariam at her blocks, the light, the walk to the door
        if (v) stage.classList.add('rs-clip');
      });
    },
    enter() {
      // a taller frame when the clip is here, so its alarm light (top of the shot) stays in view
      letterbox.open(video ? 1.85 : 2.39);
      restore(100);
    },
    leave(dir) {
      if (dir < 0) unpush();
      clock.show(false);
      alarm?.stop(400);
      room?.stop(400);
      alarm = room = null;
      clipSound.stop();
      signNarrator.hide();
      stopNarration();
      seen.reset();
    },
    update(p) {
      seen(p);
      const crossed = (at: number) => lastP < at && p >= at;
      const crossedBack = (at: number) => lastP >= at && p < at;

      gsap.set(card, { opacity: range(p, 0, 0.02) * (1 - range(p, 0.07, 0.1)) });
      clock.show(p > 0.06 && p < 0.45);
      clock.set(7 + range(p, 0.06, 0.45) * 20);

      // drill: same light as the cold open…
      const alarmOn = p >= 0.1 && p < 0.45;
      stage.classList.toggle('is-alarm', alarmOn && p < 0.38);
      gsap.set(light, { opacity: alarmOn ? 1 : 0 });
      // …but this time it turns warm gold once she has followed it
      light.classList.toggle('is-gold', p >= 0.38);
      // the same alarm as the opening: it starts at once, full level — no fade-in
      if (crossed(0.1)) alarm = play(ASSETS.audio.scene.alarmReal, 'alarm', { loop: true, volume: 0.95 });
      // the class walks out in order
      if (crossed(0.3)) play(ASSETS.audio.scene.footsteps, null, { volume: 0.7 });
      // at the assembly point the score finally opens: the one warm musical moment of the film
      if (crossed(0.47)) play(ASSETS.audio.scene.reveal, null, { channel: 'music', volume: 0.8 });
      if (crossedBack(0.1) || crossed(0.45)) {
        alarm?.stop(500);
        alarm = null;
      }

      // she looks up and notices the light
      const look = range(p, 0.16, 0.2);
      gsap.set(notice, { opacity: look * (1 - range(p, 0.42, 0.45)), scale: 0.6 + look * 0.4 });
      gsap.set(alarmRing, { opacity: p >= 0.17 && p < 0.38 ? 1 : 0 });
      if (p >= 0.17 && p < 0.38) placeRing();
      if (crossed(0.17)) {
        caption('مريم رفعت عينها… وشافت الضوء.', 2800);
        const r = alarmRing.getBoundingClientRect();
        ripple(r.left + r.width / 2, r.top + r.height / 2, 3);
      }

      // she joins the line and follows the exit sign
      const walk = range(p, 0.26, 0.44);
      gsap.set(kids, { x: `${-range(p, 0.12, 0.3) * 38}%`, opacity: 1 - range(p, 0.12, 0.3) * 0.6 });
      gsap.set(mariam, { x: `${-walk * 62}%`, y: -walk * 30 });
      gsap.set(world, { x: `${walk * 8}%`, scale: 1.04 });
      if (crossed(0.28)) caption('شافت علامة الخروج… ومشيت مع الصف.', 2800);
      // the generated clip (Mariam stands up and joins the line) takes over the walk
      if (video) {
        gsap.set(video, { opacity: p < 0.46 ? 1 : 0 });
        clip.update(range(p, 0.14, 0.45), p >= 0.14 && p < 0.45);
        // back before the end of the clip: the camera returns to the wide frame
        if (pushing && p < 0.42 && video.currentTime < video.duration - 0.2) unpush();
      }

      // assembly point
      const atYard = range(p, 0.45, 0.5);
      gsap.set(yard, { opacity: atYard, scale: 1.06 - range(p, 0.45, 0.75) * 0.06 });
      if (crossed(0.47)) {
        room = play(ASSETS.audio.scene.yard, 'roomTone', { channel: 'ambience', loop: true, volume: 0.7 });
        play(null, 'chime', { volume: 0.8 });
        caption('وصلت نقطة التجمع. المعلمة بتقولها: برافو.', 3200);
      }
      if (crossed(0.55)) signNarrator.play(ASSETS.signs.bravo);
      if (crossedBack(0.55) || crossed(0.75)) signNarrator.hide();
      if (crossedBack(0.47)) {
        room?.stop(300);
        room = null;
      }

      // callback to the freeze-frame line
      gsap.set(callback, { opacity: range(p, 0.76, 0.8) });
      oldLine.style.setProperty('--strike', `${range(p, 0.82, 0.86) * 100}%`);
      gsap.set(newLine, { opacity: range(p, 0.86, 0.9), y: (1 - range(p, 0.86, 0.9)) * 12 });
      if (crossed(0.87)) addSticker('visual-alert');
      lastP = p;
    },
  };
}
