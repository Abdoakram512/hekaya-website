import { gsap } from 'gsap';
import type { Scene } from '../core/scroll';
import { range } from '../core/scroll';
import { ASSETS } from '../core/assets';
import { bed, play } from '../core/audio';
import { setView, type View } from '../core/three-stage';
import { letterbox } from '../core/film-ui';
import { isPassing } from '../core/scroll';
import { voices } from '../content/narration';
import { signNarrator } from '../core/sign-narrator';

export function device(): Scene {
  let view: View | null = null;
  let loading: Promise<void> | null = null;
  let isActive = false;
  let lines: HTMLElement[] = [];
  let putOn: HTMLElement;
  let blackout: HTMLElement;
  let progress = 0;
  let lastP = 0;
  let signed = false;
  const hum = bed(ASSETS.audio.scene.deviceHum, 'lowDrone', { volume: 0.05 });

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
    sounds: [ASSETS.audio.sfx.lowSwell, ASSETS.audio.scene.whoosh, ASSETS.audio.scene.deviceHum, ASSETS.audio.scene.headsetSeal],
    voice: voices.device(),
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
      hum.set(false, 300);
      signNarrator.hide();
      signed = false;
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
      hum.set(p >= 0.05 && p < 0.95, p >= 0.95 ? 120 : 400);
      hum.volume((0.05 + range(p, 0.05, 0.9) * 0.25) * 0.55, 60);
      if (lastP < 0.7 && p >= 0.7) play(ASSETS.audio.scene.whoosh, null, { volume: 0.45 });
      if (p >= 0.14 && !signed && !isPassing()) {
        signed = true;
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
