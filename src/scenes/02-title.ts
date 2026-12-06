import { gsap } from 'gsap';
import type { Scene } from '../core/scroll';
import { range } from '../core/scroll';
import { ASSETS } from '../core/assets';
import { play } from '../core/audio';
import { letterbox, timeline } from '../core/film-ui';
import { signNarrator } from '../core/sign-narrator';
import { affiliation, credits } from '../content/credits';

export function title(): Scene {
  let word: HTMLElement;
  let tagline: HTMLElement;
  let cards: HTMLElement[] = [];
  let lastP = 0;

  return {
    id: '02',
    title: 'العنوان',
    vh: 3.4,
    chapter: true,
    build(stage) {
      stage.classList.add('ti');
      stage.innerHTML = `
        <div class="ti-center">
          <h1 class="ti-word">حكاية</h1>
          <p class="ti-tagline">من الحكاية إلى الموقف الحقيقي</p>
        </div>
        <div class="ti-cards"></div>`;
      word = stage.querySelector('.ti-word')!;
      tagline = stage.querySelector('.ti-tagline')!;
      const box = stage.querySelector('.ti-cards')!;
      const lines = [
        `${credits.presenters}${affiliation() ? ` — ${affiliation()}` : ''} يقدّمون`,
        `تحت إشراف ${credits.supervisor.name}`,
        'فيلم عن الصمت… والحكايات',
      ];
      cards = lines.map((t) => {
        const c = document.createElement('p');
        c.className = 'ti-card';
        c.textContent = t;
        box.appendChild(c);
        return c;
      });
    },
    enter() {
      letterbox.open(2.39);
      signNarrator.play(ASSETS.signs.title);
      signNarrator.expand();
    },
    leave() {
      signNarrator.hide();
    },
    update(p) {
      // Title fades in, a gold light sweeps across the letters with scroll.
      const show = range(p, 0.02, 0.14);
      const out = range(p, 0.42, 0.5);
      gsap.set(word, {
        opacity: show * (1 - out),
        scale: 0.94 + show * 0.06,
        '--sweep': `${-40 + range(p, 0.05, 0.42) * 180}%`,
      });
      gsap.set(tagline, { opacity: range(p, 0.2, 0.28) * (1 - out), y: (1 - range(p, 0.2, 0.28)) * 12 });
      // the title lands on a real cinematic hit, after a short rise
      if (lastP < 0.03 && p >= 0.03) play(ASSETS.audio.scene.riser, null, { volume: 0.5 });
      if (lastP < 0.12 && p >= 0.12) {
        play(ASSETS.audio.scene.impact, 'titleHit', { volume: 0.95 });
        play(ASSETS.audio.sfx.titleHit, null, { volume: 0.4 });
      }
      if (p > 0.45) signNarrator.collapse();
      else if (p > 0.02) signNarrator.expand();

      // Opening credits: three cards, one after another.
      cards.forEach((c, i) => {
        const a = 0.5 + i * 0.15;
        const k = range(p, a, a + 0.05) * (1 - range(p, a + 0.11, a + 0.15));
        gsap.set(c, { opacity: k, y: (1 - k) * 10, filter: `blur(${(1 - k) * 6}px)` });
      });
      timeline.show(p > 0.9);
      lastP = p;
    },
  };
}
