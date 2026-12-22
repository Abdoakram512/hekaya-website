import { gsap } from 'gsap';
import { Clip } from '../core/clip';
import type { Scene } from '../core/scroll';
import { range } from '../core/scroll';
import { ASSETS, mediaVideo, stillOver } from '../core/assets';
import { play, ScrubSound, type Handle } from '../core/audio';
import { caption, narrate, paced, stopNarration } from '../core/subtitles';
import { film, letterbox, ripple, timeline } from '../core/film-ui';
import { signNarrator } from '../core/sign-narrator';
import { bellScene, doorScene, nurseScene } from './art';

const SHOTS = [
  { key: 'nurse', art: nurseScene, video: ASSETS.problem.nurse, from: 0.08, to: 0.26, gray: 0.25, text: 'الممرضة بتنادي على مريم…' },
  { key: 'bell', art: bellScene, video: ASSETS.problem.bell, from: 0.26, to: 0.44, gray: 0.55, text: 'الجرس بيرن…' },
  { key: 'door', art: doorScene, video: ASSETS.problem.door, from: 0.44, to: 0.62, gray: 0.85, text: 'ماما بتنادي عليها…' },
] as const;

const N03 = ['كل يوم… في أماكن كتير… العالم بيتكلم.', 'وفيه أطفال مش بيوصلهم الكلام.'];

export function problem(): Scene {
  let card: HTMLElement;
  let shots: HTMLElement[] = [];
  const videos: (HTMLVideoElement | null)[] = [null, null, null];
  let finalLine: HTMLElement;
  let drone: Handle | null = null;
  let ward: Handle | null = null;
  let lastP = 0;
  let activeShot = -1;
  let knock: number | undefined;
  let narrated = false;
  // each shot's own sound (the nurse calling, the bell, the knock) moves with the scroll, like its clip
  const shotSounds = [ASSETS.audio.scene.nurse, ASSETS.audio.scene.bell, ASSETS.audio.scene.door].map((a) => new ScrubSound(a, { volume: 0.95 }));
  const clips = [0, 1, 2].map((i) => new Clip(() => videos[i], shotSounds[i]));

  const setShot = (i: number) => {
    if (i === activeShot) return;
    activeShot = i;
    // hard cuts: no fades between shots
    shots.forEach((s, k) => (s.style.visibility = k === i ? 'visible' : 'hidden'));
    clearInterval(knock);
    if (i >= 0) {
      caption(SHOTS[i].text, 2600);
      drone?.setVolume(0.25 + i * 0.25, 400);
    }
    if (i === 2) {
      // knocks shown as visual ripples on the door
      const door = shots[2].querySelector('#door') as SVGGElement | null;
      const knockAt = () => {
        const r = door?.getBoundingClientRect();
        if (r) ripple(r.left + r.width * 0.45, r.top + r.height * 0.35, 2, '#f7e3b5');
      };
      knockAt();
      knock = window.setInterval(knockAt, 1300);
    }
  };

  return {
    id: '03',
    snap: { points: [0.045], window: 0.04 },
    title: 'المشكلة',
    vh: 5.5,
    chapter: true,
    build(stage) {
      stage.classList.add('pr');
      stage.innerHTML = `
        <div class="pr-card"><p>قبلها بـ٣ شهور…</p></div>
        ${SHOTS.map((s) => `<div class="pr-shot pr-shot--${s.key}">${s.art}</div>`).join('')}
        <div class="pr-final"><p>طب نعلّمهم إزاي يتصرفوا… من غير ما نحطّهم في الخطر؟</p></div>`;
      card = stage.querySelector('.pr-card')!;
      shots = [...stage.querySelectorAll<HTMLElement>('.pr-shot')];
      finalLine = stage.querySelector('.pr-final')!;
      SHOTS.forEach((s, i) => {
        const portraitKey = `${s.key}Portrait` as 'nursePortrait' | 'bellPortrait' | 'doorPortrait';
        const landscapeKey = s.key as 'nurse' | 'bell' | 'door';
        const isPortrait = matchMedia('(max-aspect-ratio: 1/1)').matches;
        void stillOver(isPortrait ? ASSETS.stills[portraitKey] : ASSETS.stills[landscapeKey], shots[i], 'pr-still');
        if (!isPortrait) void mediaVideo(s.video, shots[i], 'pr-video').then((v) => (videos[i] = v));
      });
    },
    enter() {
      letterbox.open(2.39);
      timeline.show(true);
      shotSounds.forEach((s) => s.warm());
    },
    leave() {
      ward?.stop(300);
      ward = null;
      drone?.stop(500);
      drone = null;
      setShot(-1);
      shotSounds.forEach((s) => s.stop());
      film.scratches(false);
      stopNarration();
      signNarrator.hide();
      narrated = false;
    },
    update(p) {
      // Flashback chapter card with an old-film burn.
      const c = range(p, 0.005, 0.03) * (1 - range(p, 0.065, 0.085));
      gsap.set(card, { opacity: c });
      film.scratches(p < 0.085);

      // Montage
      const idx = SHOTS.findIndex((s) => p >= s.from && p < s.to);
      setShot(idx);
      SHOTS.forEach((s, i) => {
        const k = range(p, s.from, s.to);
        gsap.set(shots[i], { filter: `grayscale(${s.gray})`, scale: 1.02 + k * 0.06 });
        if (videos[i]) clips[i].update(k, i === idx);
        else shotSounds[i].update(k, i === idx);
      });
      // the nurse's shot lives in a hospital: a heart monitor keeps time under her call
      const inWard = idx === 0;
      if (inWard && !ward) ward = play(ASSETS.audio.scene.hospital, null, { channel: 'ambience', loop: true, volume: 0.45 });
      if (!inWard && ward) {
        ward.stop(350);
        ward = null;
      }
      if (lastP < 0.08 && p >= 0.08 && !drone) drone = play(ASSETS.audio.ambience.lowDrone, 'lowDrone', { channel: 'ambience', loop: true, volume: 0.25 });
      if (lastP >= 0.08 && p < 0.08) {
        drone?.stop(400);
        drone = null;
      }

      // Narration over the fading memory of the last shot (never an empty black screen)
      if (p >= 0.62) {
        const mem = shots[2];
        mem.style.visibility = 'visible';
        gsap.set(mem, { opacity: 0.3 - range(p, 0.62, 0.97) * 0.14, filter: 'grayscale(1) brightness(0.62)', scale: 1.08 + range(p, 0.62, 1) * 0.04 });
      } else gsap.set(shots[2], { opacity: 1 });
      if (p >= 0.62 && !narrated) {
        narrated = true;
        void narrate(ASSETS.audio.narration.n03, ASSETS.subtitles.n03, paced(N03, 0.3));
        signNarrator.play(ASSETS.signs.n03, { scrub: true });
      }
      if (p < 0.62 && narrated) {
        narrated = false;
        stopNarration();
        signNarrator.hide();
      }
      signNarrator.progress(range(p, 0.62, 0.97));

      // Final question
      gsap.set(finalLine, { opacity: range(p, 0.9, 0.94) });
      if (lastP < 0.97 && p >= 0.97) {
        drone?.stop(1100); // the drone falls away
        drone = null;
      }
      lastP = p;
    },
  };
}
