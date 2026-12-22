import { gsap } from 'gsap';
import type { Scene } from '../core/scroll';
import { range } from '../core/scroll';
import { narrationBeat, stopNarration } from '../core/subtitles';
import { ASSETS, exists, url } from '../core/assets';
import { getLenis, onVelocity } from '../core/lenis';
import { letterbox } from '../core/film-ui';
import { play, type Handle } from '../core/audio';
import { isReduced } from '../core/motion';
import { LEVELS, situations, type Situation } from '../content/situations';

const ar = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function poster(s: Situation): string {
  return `
    <article class="poster poster--l${s.level}" data-n="${s.n}" tabindex="0" aria-label="${esc(s.title)}">
      <div class="poster__inner">
        <div class="poster__front">
          <div class="poster__art"></div>
          <span class="poster__num">${ar(s.n)}</span>
          <span class="poster__badge">${LEVELS[s.level]}</span>
          ${s.storyboard ? '<button class="poster__trailer">▶ تريلر</button>' : ''}
          <div class="poster__meta"><h3>${esc(s.title)}</h3><p>${esc(s.place)}</p></div>
        </div>
        <div class="poster__back">
          <p class="poster__label">الهدف التدريبي</p>
          <p class="poster__goal">${esc(s.goal)}</p>
          <p class="poster__place">${esc(s.place)} · ${LEVELS[s.level]}</p>
        </div>
      </div>
    </article>`;
}

export function library(): Scene {
  let track: HTMLElement;
  let posters: HTMLElement[] = [];
  let dialog: HTMLDialogElement;
  let title: HTMLElement;

  function openTrailer(n: number) {
    const s = situations.find((x) => x.n === n);
    if (!s?.storyboard) return;
    const sb = s.storyboard;
    dialog.innerHTML = `
      <div class="trailer">
        <button class="trailer__close" aria-label="إغلاق">✕</button>
        <p class="trailer__eyebrow">ستوري بورد — الموقف ${ar(s.n)} — ${LEVELS[s.level]}</p>
        <h3>${esc(sb.title)}</h3>
        <div class="trailer__frames">
          ${sb.frames
            .map(
              ([h, t], i) => `
            <figure>
              <div class="trailer__img" data-src="${ASSETS.library.storyboard(s.n, i + 1)}"><span>${ar(i + 1)}</span></div>
              <figcaption><b>${esc(h)}</b>${esc(t)}</figcaption>
            </figure>`,
            )
            .join('')}
        </div>
        <p class="trailer__q">سؤال القرار: <b>${esc(sb.question)}</b></p>
      </div>`;
    dialog.querySelectorAll<HTMLElement>('.trailer__img').forEach(async (el) => {
      const p = el.dataset.src!;
      if (await exists(p)) el.style.backgroundImage = `url(${url(p)})`;
    });
    dialog.querySelector('.trailer__close')!.addEventListener('click', () => dialog.close());
    getLenis().stop();
    dialog.showModal();
  }

  let bed: Handle | null = null;
  let isActive = false;
  let cachedDist = 0;
  const shelf = narrationBeat(
    ASSETS.audio.narration.n08,
    ASSETS.subtitles.n08,
    ['خمستاشر موقف… من الحياة اليومية.', 'تلات مستويات.', 'من البيت… للمدرسة… للمستشفى.', 'كل موقف بيعلّم الطفل… يلاحظ… يفهم… ويتصرّف.'],
    0.03,
  );
  let lastPage = -1;
  let lastFlip = 0;

  const measureTrack = () => {
    if (!track) return;
    cachedDist = Math.max(0, track.scrollWidth - innerWidth + innerWidth * 0.14);
  };

  return {
    id: '08',
    snap: { points: Array.from({ length: 15 }, (_, i) => 0.08 + (i / 14) * 0.87), window: 0.03 },
    title: 'مكتبة المواقف',
    vh: 6,
    chapter: true,
    build(stage) {
      stage.classList.add('lib');
      const groups = ([1, 2, 3] as const)
        .map(
          (lv) => `
          <div class="lib-divider"><span>المستوى ${['', 'الأول', 'الثاني', 'الثالث'][lv]}</span><b>${LEVELS[lv]}</b></div>
          ${situations.filter((s) => s.level === lv).map(poster).join('')}`,
        )
        .join('');
      stage.innerHTML = `
        <header class="lib-title"><p>المكتبة</p><h2>١٥ موقف في ٣ مستويات</h2></header>
        <div class="lib-track">${groups}</div>`;
      track = stage.querySelector('.lib-track')!;
      title = stage.querySelector('.lib-title')!;
      posters = [...stage.querySelectorAll<HTMLElement>('.poster')];

      posters.forEach(async (p) => {
        const n = Number(p.dataset.n);
        const art = p.querySelector<HTMLElement>('.poster__art')!;
        const path = ASSETS.library.poster(n);
        if (await exists(path)) art.style.backgroundImage = `url(${url(path)})`;
        const toggleFlip = () => {
          const flipped = p.classList.toggle('is-flipped');
          p.setAttribute('aria-pressed', String(flipped));
        };
        p.addEventListener('click', (e) => {
          if ((e.target as HTMLElement).closest('.poster__trailer')) return openTrailer(n);
          toggleFlip();
        });
        p.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggleFlip();
          }
        });
      });

      dialog = document.createElement('dialog');
      dialog.className = 'trailer-dialog';
      dialog.addEventListener('close', () => getLenis().start());
      dialog.addEventListener('click', (e) => e.target === dialog && dialog.close());
      document.body.appendChild(dialog);

      measureTrack();
      window.addEventListener('resize', measureTrack);

      // Only tilt posters while Scene 08 is actually on screen (zero wasted GSAP tweens on other scenes!)
      const tilt = gsap.quickTo(posters, 'rotationY', { duration: 0.85, ease: 'elastic.out(1, 0.45)' });
      onVelocity((v) => {
        if (isActive && !isReduced()) tilt(Math.max(-7, Math.min(7, v * 0.32)));
      });
    },
    enter() {
      isActive = true;
      measureTrack();
      letterbox.open(2.39);
      bed = play(ASSETS.audio.sfx.projector, 'projector', { channel: 'ambience', loop: true, volume: 0.16 });
    },
    leave() {
      isActive = false;
      bed?.stop(500);
      bed = null;
      stopNarration();
      shelf.reset();
    },
    update(p) {
      shelf(p);
      const page = Math.floor(range(p, 0.08, 0.95) * situations.length);
      if (page !== lastPage && performance.now() - lastFlip > 380) {
        if (lastPage >= 0) play(ASSETS.audio.scene.pageFlip, null, { volume: 0.35 });
        lastFlip = performance.now();
      }
      lastPage = page;
      const dist = cachedDist || Math.max(0, track.scrollWidth - innerWidth + innerWidth * 0.14);
      gsap.set(track, { x: range(p, 0.08, 0.95) * dist });
      gsap.set(title, { opacity: 1 - range(p, 0.12, 0.2) * 0.55 });
    },
  };
}
