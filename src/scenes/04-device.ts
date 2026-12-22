import { gsap } from 'gsap';
import type { Scene } from '../core/scroll';
import { range } from '../core/scroll';
import { ASSETS } from '../core/assets';
import { play, type Handle } from '../core/audio';
import { setView, type View } from '../core/three-stage';
import { letterbox } from '../core/film-ui';
import { narrate, paced, stopNarration } from '../core/subtitles';
import { signNarrator } from '../core/sign-narrator';

const N04 = ['الإجابة كانت حكاية.', 'حكاية يدخلها الطفل… ويعيشها.'];

export function device(): Scene {
  let view: View | null = null;
  let loading: Promise<void> | null = null;
  let isActive = false;
  let lines: HTMLElement[] = [];
  let putOn: HTMLElement;
  let blackout: HTMLElement;
  let progress = 0;
  let lastP = 0;
  let narrated = false;
  let hum: Handle | null = null;

  function ensure3D(stage: HTMLElement): Promise<void> {
    if (view) return Promise.resolve();
    if (!loading) {
      loading = import('./04-device-3d')
        .then((m) => m.createDeviceView(stage, () => progress))
        .then((v) => {
          view = v;
          if (isActive) setView(v);
        });
    }
    return loading;
  }

  return {
    id: '04',
    title: 'الجهاز',
    vh: 4.2,
    chapter: true,
    build(stage) {
      stage.classList.add('dev3d');
      stage.innerHTML = `
        <div class="dv-lines">
          <p>مش لعبة.</p><p>مش فيديو.</p><p class="dv-gold">عالم.</p>
        </div>
        <div class="dv-puton">البس النظارة</div>
        <div class="dv-black"></div>`;
      lines = [...stage.querySelectorAll<HTMLElement>('.dv-lines p')];
      putOn = stage.querySelector('.dv-puton')!;
      blackout = stage.querySelector('.dv-black')!;
    },
    preload() {
      const stage = document.querySelector('#scene-04 .stage') as HTMLElement | null;
      if (stage) void ensure3D(stage);
    },
    enter() {
      isActive = true;
      const stage = document.querySelector('#scene-04 .stage') as HTMLElement;
      void ensure3D(stage);
      if (view) setView(view);
      letterbox.open(2.39);
    },
    leave(dir) {
      isActive = false;
      if (dir < 0) setView(null);
      hum?.stop(300);
      hum = null;
      stopNarration();
      signNarrator.hide();
      narrated = false;
    },
    update(p) {
      progress = p;
      const portrait = innerHeight > innerWidth;
      lines.forEach((l, i) => {
        const a = 0.1 + i * 0.12;
        const k = range(p, a, a + 0.06) * (1 - range(p, 0.58, 0.64));
        gsap.set(l, { opacity: k, x: portrait ? 0 : (1 - k) * -20, y: portrait ? (1 - k) * 14 : 0 });
      });
      if (lastP < 0.05 && p >= 0.05) {
        play(ASSETS.audio.sfx.lowSwell, 'lowSwell', { volume: 0.85 });
        play(ASSETS.audio.scene.whoosh, null, { volume: 0.65 });
      }
      if (p >= 0.05 && p < 0.95 && !hum) hum = play(ASSETS.audio.scene.deviceHum, 'lowDrone', { channel: 'ambience', loop: true, volume: 0.05 });
      if ((p < 0.05 || p >= 0.95) && hum) {
        hum.stop(p >= 0.95 ? 120 : 400);
        hum = null;
      }
      // Instant volume update (fadeMs = 0) instead of spawning 60 Howler fades/sec
      hum?.setVolume((0.05 + range(p, 0.05, 0.9) * 0.25) * 0.55, 0);
      if (lastP < 0.7 && p >= 0.7) play(ASSETS.audio.scene.whoosh, null, { volume: 0.45 });
      if (p >= 0.14 && !narrated) {
        narrated = true;
        void narrate(ASSETS.audio.narration.n04, ASSETS.subtitles.n04, paced(N04, 0.2));
        signNarrator.play(ASSETS.signs.n04, { scrub: true });
      }
      signNarrator.progress(range(p, 0.14, 0.55));
      if (p > 0.6) signNarrator.hide();

      gsap.set(putOn, { opacity: range(p, 0.68, 0.75) * (1 - range(p, 0.86, 0.9)) });
      gsap.set(blackout, { opacity: range(p, 0.92, 0.96) });
      if (lastP < 0.92 && p >= 0.92) play(ASSETS.audio.scene.headsetSeal, 'click', { volume: 0.85 });
      lastP = p;
    },
  };
}
