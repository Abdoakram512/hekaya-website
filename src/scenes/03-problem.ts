import { gsap } from 'gsap';
import { Clip } from '../core/clip';
import type { Scene } from '../core/scroll';
import { isPassing, range } from '../core/scroll';
import { ASSETS, mediaVideo, stillOver } from '../core/assets';
import { bed, ClipSound, muffle } from '../core/audio';
import { caption } from '../core/subtitles';
import { film, letterbox, timeline } from '../core/film-ui';
import { frame, Glow } from '../core/frame';
import { lens, type LensShot } from '../core/lens';
import { ear } from '../core/ear';
import { signNarrator } from '../core/sign-narrator';
import { voices } from '../content/narration';
import { bellScene, doorScene, nurseScene } from './art';

/**
 * Three calls. In each clip `beats` are the moments the sound really leaves its source (a mouth opens, the
 * clapper strikes), `from` is where it leaves from, `girl` is Mariam.
 */
const SHOTS = [
  {
    key: 'nurse',
    art: nurseScene,
    video: ASSETS.problem.nurse,
    sound: ASSETS.audio.scene.nurse,
    from: 0.08,
    to: 0.26,
    grey: 0,
    text: 'الممرضة: «مريم؟ يا مريم!»',
    lens: { from: [0.79, 0.17], girl: [0.27, 0.36], bubble: 0.31, beats: [0.2, 0.45, 0.72, 1.4, 1.65, 1.92, 2.18] },
  },
  {
    key: 'bell',
    art: bellScene,
    video: ASSETS.problem.bell,
    sound: ASSETS.audio.scene.bell,
    from: 0.26,
    to: 0.44,
    grey: 0.15,
    text: '(جرس المدرسة بيرن)',
    lens: { from: [0.115, 0.27], girl: [0.73, 0.5], bubble: 0.3, beats: [0, 0.27, 0.93, 1.65] },
  },
  {
    key: 'door',
    art: doorScene,
    video: ASSETS.problem.door,
    sound: ASSETS.audio.scene.door,
    from: 0.44,
    to: 0.62,
    grey: 0.3,
    text: 'ماما: «يا مريم!»',
    lens: { from: [0.655, 0.17], girl: [0.25, 0.42], bubble: 0.31, beats: [0.05, 0.32, 0.62] },
  },
] as const;

/** The same three calls again, as she hears them: quick, colourless, almost silent. */
const ECHO = [0.632, 0.672, 0.712, 0.755] as const;
const LONELY = 1; // the shot that stays: the empty courtyard

export function problem(): Scene {
  let card: HTMLElement;
  let shots: HTMLElement[] = [];
  const videos: (HTMLVideoElement | null)[] = [null, null, null];
  const stills: (HTMLImageElement | null)[] = [null, null, null];
  let finalLine: HTMLElement;
  let shade: HTMLElement;
  let glow: Glow;
  let shown = -1;
  let echoing = -1;
  const sounds = SHOTS.map((s) => new ClipSound(s.sound, 1.15));
  const clips = SHOTS.map((_, i) => new Clip(() => videos[i], sounds[i]));
  const ward = bed(ASSETS.audio.scene.hospital, null, { volume: 0.4 });
  const drone = bed(ASSETS.audio.ambience.lowDrone, 'lowDrone', { volume: 0.3, clear: true });

  const lensShots: LensShot[] = SHOTS.map((s, i) => ({
    ...s.lens,
    grey: s.grey,
    picture: () => videos[i] ?? stills[i],
    clock: () => videos[i]?.currentTime ?? 9,
  }));

  /** hard cuts: one shot on screen at a time */
  const cutTo = (i: number) => {
    if (i === shown) return;
    shown = i;
    shots.forEach((s, k) => (s.style.visibility = k === i ? 'inherit' : 'hidden'));
    if (i < 0) return lensShots.forEach((l) => lens.hide(l));
    const drawn = !!videos[i] && lens.show(shots[i], lensShots[i]);
    shots[i].style.filter = drawn ? 'none' : `grayscale(${SHOTS[i].grey})`;
  };

  const echo = (i: number) => {
    if (i === echoing) return;
    if (echoing >= 0) {
      videos[echoing]?.pause();
      sounds[echoing].stop(120);
    }
    echoing = i;
    const v = videos[i];
    if (i < 0 || !v) return;
    v.currentTime = 0;
    v.playbackRate = 1;
    const t0 = performance.now();
    void v.play().then(
      () => echoing === i && sounds[i].start(() => v.currentTime),
      () => echoing === i && sounds[i].start(() => (performance.now() - t0) / 1000),
    );
  };

  return {
    id: '03',
    snap: { points: [0.045], window: 0.04 },
    title: 'المشكلة',
    vh: 5.5,
    chapter: true,
    sounds: [...SHOTS.map((s) => s.sound), ASSETS.audio.scene.hospital, ASSETS.audio.ambience.lowDrone],
    voice: voices.problem(),
    build(stage) {
      stage.classList.add('pr');
      stage.innerHTML = `
        <div class="film-frame">
          ${SHOTS.map((s) => `<div class="pr-shot pr-shot--${s.key}">${s.art}</div>`).join('')}
        </div>
        <div class="pr-shade" aria-hidden="true"></div>
        <div class="pr-card"><p>قبلها بـ٣ شهور…</p></div>
        <div class="pr-final"><p>طب نعلّمهم إزاي يتصرفوا… من غير ما نحطّهم في الخطر؟</p></div>`;
      card = stage.querySelector('.pr-card')!;
      shots = [...stage.querySelectorAll<HTMLElement>('.pr-shot')];
      finalLine = stage.querySelector('.pr-final')!;
      shade = stage.querySelector('.pr-shade')!;
      glow = new Glow(stage, () => (shown < 0 ? null : (videos[shown] ?? stills[shown])));
      SHOTS.forEach((s, i) => {
        void stillOver(ASSETS.stills[s.key], shots[i], 'pr-still').then((img) => (stills[i] = img));
        void mediaVideo(s.video, shots[i], 'pr-video').then((v) => (videos[i] = v));
      });
    },
    preload: () => clips.forEach((c) => c.warm()),
    enter() {
      letterbox.open(2);
      timeline.show(true);
      glow.on(true);
    },
    leave() {
      ward.set(false, 300);
      drone.set(false, 500);
      echo(-1);
      cutTo(-1);
      clips.forEach((c) => c.stop());
      film.scratches(false);
      signNarrator.hide();
      ear.offer(false);
      muffle(0, 700);
      glow.on(false);
    },
    update(p) {
      // Flashback chapter card with an old-film burn.
      gsap.set(card, { opacity: range(p, 0.005, 0.03) * (1 - range(p, 0.065, 0.08)) });
      film.scratches(p < 0.08);

      // ---- three calls
      const idx = SHOTS.findIndex((s) => p >= s.from && p < s.to);
      const again = p >= ECHO[0] && p < ECHO[3] ? ECHO.findIndex((_, i) => p < ECHO[i + 1]) : -1;
      const after = p >= ECHO[3];
      if (idx >= 0 && idx !== shown) caption(SHOTS[idx].text, 2800);
      if (!isPassing()) echo(again);
      cutTo(idx >= 0 ? idx : again >= 0 ? again : after ? LONELY : -1);
      SHOTS.forEach((s, i) => {
        const k = range(p, s.from, s.to);
        if (!frame.whole) gsap.set(shots[i], { scale: 1.02 + (after ? 0.06 + range(p, ECHO[3], 1) * 0.05 : k * 0.05) });
        else gsap.set(shots[i], { scale: 1 });
        if (i !== again) clips[i].update(k, i === idx);
      });

      // ---- and the same calls as they reach her
      const deaf = p >= SHOTS[2].to && p < 0.97;
      if (!isPassing() && !ear.held) muffle(deaf ? 1 : 0, deaf ? 160 : 600);
      ear.offer(idx >= 0 && !isPassing());
      // the nurse's shot lives in a hospital: a heart monitor keeps time under her call
      ward.set(idx === 0, 350);
      drone.set(p >= 0.08 && p < 0.97, p >= 0.97 ? 1100 : 400);

      // ---- the question over the empty courtyard
      gsap.set(shade, { opacity: range(p, 0.885, 0.925) * 0.72 });
      gsap.set(finalLine, { opacity: range(p, 0.9, 0.94) });
      if (after && !isPassing()) signNarrator.play(ASSETS.signs.n03, { scrub: true });
      else signNarrator.hide();
      signNarrator.progress(range(p, ECHO[3], 0.97));
    },
  };
}
