import { gsap } from 'gsap';
import { Clip } from '../core/clip';
import type { Scene } from '../core/scroll';
import { isPassing, range } from '../core/scroll';
import { ASSETS, mediaImage, mediaVideo, url } from '../core/assets';
import { bed, ClipSound, muffle, play } from '../core/audio';
import { caption } from '../core/subtitles';
import { clock, letterbox } from '../core/film-ui';
import { frame, Glow } from '../core/frame';
import { lens, type LensShot } from '../core/lens';
import { signNarrator } from '../core/sign-narrator';
import { addSticker } from '../core/state';
import { voices } from '../content/narration';
import { assemblyYard } from './art';

const OLD = 'مريم ما سمعتش الإنذار.';
const NEW = 'مريم ما سمعتش الإنذار… بس شافته.';

/** `clip` starts just before the narrator says she lifts her eyes: her eyes rise on the word. */
const B = { alarm: 0.1, clip: 0.226, clipEnd: 0.43, yard: 0.465 };
const LAMP = [0.3975, 0.119] as const;
const FACE = [0.632, 0.57] as const;

/** Scene 07 — the same 10:42 moment as the cold open, after training. This time the alarm is a light. */
export function resolution(): Scene {
  let stage: HTMLElement;
  let card: HTMLElement;
  let world: HTMLElement;
  let still: HTMLImageElement;
  let red: HTMLElement;
  let yard: HTMLElement;
  let callback: HTMLElement;
  let oldLine: HTMLElement;
  let newLine: HTMLElement;
  let open: HTMLVideoElement | null = null;
  let video: HTMLVideoElement | null = null;
  let glow: Glow;
  let lastP = 0;
  let alarmAt = 0;
  const clip = new Clip(() => video, new ClipSound(ASSETS.audio.scene.resolution, 0.9), { follow: 2 });
  const alarm = bed(ASSETS.audio.scene.alarmReal, 'alarm', { channel: 'sfx', volume: 0.8 });
  const courtyard = bed(ASSETS.audio.scene.yard, 'roomTone', { volume: 0.7 });
  const picture = () => (lastP < B.clip ? (open ?? still) : (video ?? still));

  // the rings that used to break on her silence are light now, and they reach her
  const light: LensShot = {
    picture,
    from: LAMP,
    girl: FACE,
    bubble: 0.3,
    beats: [0],
    every: 0.95,
    clock: () => (performance.now() - alarmAt) / 1000,
    reach: 1,
    tint: [1, 0.62, 0.3],
  };

  return {
    id: '07',
    title: 'بعد التدريب',
    vh: 5.5,
    chapter: true,
    sounds: [ASSETS.audio.scene.alarmReal, ASSETS.audio.scene.resolution, ASSETS.audio.scene.yard, ASSETS.audio.scene.reveal],
    voice: voices.resolution(),
    build(s) {
      stage = s;
      stage.classList.add('co', 'rs');
      stage.innerHTML = `
        <div class="film-frame">
          <div class="co-world rs-world">
            <img class="co-pic co-open-still" alt="" src="${url(ASSETS.coldOpen.openStill)}" />
            <div class="co-red is-lamp" aria-hidden="true"></div>
          </div>
          <div class="layer rs-yard"><img alt="" hidden />${assemblyYard}</div>
        </div>
        <div class="rs-callback">
          <p class="rs-old">${OLD}</p>
          <p class="rs-new">${NEW}</p>
        </div>
        <div class="pr-card rs-card"><p>الساعة ١٠:٤٢ صباحًا… بعد التدريب</p></div>`;
      card = stage.querySelector('.rs-card')!;
      world = stage.querySelector('.rs-world')!;
      still = stage.querySelector('.co-open-still')!;
      red = stage.querySelector('.co-red')!;
      yard = stage.querySelector('.rs-yard')!;
      callback = stage.querySelector('.rs-callback')!;
      oldLine = stage.querySelector('.rs-old')!;
      newLine = stage.querySelector('.rs-new')!;
      red.style.setProperty('--lx', `${LAMP[0] * 100}%`);
      red.style.setProperty('--ly', `${LAMP[1] * 100}%`);
      const yardImg = yard.querySelector('img')!;
      glow = new Glow(stage, () => (lastP > B.yard + 0.02 ? yardImg : picture()));
      void mediaImage(ASSETS.resolution.yard, yardImg, yard.querySelector('svg'), stage);
      // the opening's own shot, then the clip that continues it: the callback is the very same moment
      void mediaVideo(ASSETS.resolution.video, world, 'co-pic co-drill').then((v) => (video = v));
      void mediaVideo(ASSETS.coldOpen.openVideo, world, 'co-pic co-open').then((v) => {
        open = v;
        if (v) v.loop = true;
      });
    },
    preload: () => clip.warm(),
    enter() {
      letterbox.open(1.85);
      glow.on(true);
    },
    leave() {
      clock.show(false);
      alarm.set(false, 400);
      courtyard.set(false, 400);
      clip.stop();
      open?.pause();
      lens.hide(light);
      glow.on(false);
      signNarrator.hide();
      muffle(0, 500);
    },
    update(p) {
      const crossed = (at: number) => lastP < at && p >= at;
      const crossedBack = (at: number) => lastP >= at && p < at;

      gsap.set(card, { opacity: range(p, 0, 0.02) * (1 - range(p, 0.065, 0.085)) });
      clock.show(p > 0.06 && p < 0.45);
      clock.set(7 + range(p, 0.06, 0.45) * 20);

      // ---- the alarm is back. We hear it; she sees it.
      const alarmOn = p >= B.alarm && p < B.yard;
      if (alarmOn && !alarmAt) alarmAt = performance.now();
      if (!alarmOn) alarmAt = 0;
      red.classList.toggle('is-on', alarmOn);
      alarm.set(alarmOn, 700);
      if (crossed(B.alarm)) caption('(الإنذار بيرن… والنور بينوّر)', 3000);
      if (p >= B.alarm && p < B.yard + 0.05 && !isPassing()) lens.show(world, light);
      else lens.hide(light);

      // ---- her eyes rise, she turns to the light, stands up and walks out with the others
      const waiting = p >= 0.05 && p < B.clip;
      if (open) {
        if (waiting && open.paused && !isPassing()) void open.play().catch(() => undefined);
        else if (!waiting && !open.paused) open.pause();
        open.style.opacity = p < B.clip ? '1' : '0';
      }
      if (video) video.style.opacity = p >= B.clip ? '1' : '0';
      clip.update(range(p, B.clip, B.clipEnd), p >= B.clip && p < B.clipEnd);
      gsap.set(world, { scale: frame.whole ? 1 : 1.02 + range(p, B.alarm, B.yard) * 0.05, transformOrigin: '60% 55%' });

      // ---- the assembly point
      gsap.set(yard, { opacity: range(p, B.yard, B.yard + 0.045), scale: frame.whole ? 1 : 1.06 - range(p, B.yard, 0.75) * 0.06 });
      courtyard.set(p >= B.yard, 300);
      if (crossed(B.yard)) play(ASSETS.audio.scene.reveal, null, { channel: 'music', volume: 0.8 });
      if (crossed(0.57)) {
        caption('(المعلمة بترفع إيدها لمريم: برافو!)', 3200); // a gesture she can see, not a voice
        signNarrator.play(ASSETS.signs.bravo);
      }
      if (crossedBack(0.57) || crossed(0.75)) signNarrator.hide();

      // ---- the freeze-frame line, rewritten
      gsap.set(callback, { opacity: range(p, 0.755, 0.79) });
      oldLine.style.setProperty('--strike', `${range(p, 0.83, 0.86) * 100}%`);
      gsap.set(newLine, { opacity: range(p, 0.86, 0.885), y: (1 - range(p, 0.86, 0.885)) * 12 });
      if (crossed(0.87)) addSticker('visual-alert');
      lastP = p;
    },
  };
}
