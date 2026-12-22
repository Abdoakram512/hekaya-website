import { gsap } from 'gsap';
import type { Scene } from '../core/scroll';
import { isPassing, range } from '../core/scroll';
import { ASSETS, url } from '../core/assets';
import { play, type Handle } from '../core/audio';
import { letterbox, grain } from '../core/film-ui';
import { narrate, paced, stopNarration } from '../core/subtitles';
import { affiliation, developers } from '../content/credits';
import { state } from '../core/state';
import { stopCreditsMusic } from './09-credits';

/**
 * Scene 11 — the developers, just before the story ends (after the team, before the post-credits). The house goes dark, the narrator names them, and a spotlight
 * comes on over each one in turn; then the contact line. Their photos are only cut out and
 * lit to match the film — faces and bodies are untouched.
 */
export function developersScene(): Scene {
  let stage: HTMLElement;
  let people: HTMLElement[] = [];
  let title: HTMLElement;
  let contact: HTMLElement;
  let endCard: HTMLElement;
  let theEnd: HTMLElement;
  let idleHint: HTMLElement;
  let idle: number | undefined;
  let applauded = false;
  let room: Handle | null = null;
  let narrated = false;
  let timers: number[] = [];
  const lit = new Set<number>();

  const light = (i: number) => {
    if (lit.has(i) || !people[i]) return;
    lit.add(i);
    people[i].classList.add('is-lit');
    if (!isPassing()) play(ASSETS.audio.scene.spotlight, 'click', { volume: 0.75 });
  };
  const dark = (i: number) => {
    lit.delete(i);
    people[i]?.classList.remove('is-lit');
  };
  const clearTimers = () => {
    timers.forEach(clearTimeout);
    timers = [];
  };

  return {
    id: '11',
    title: developers.title,
    vh: 4,
    chapter: true,
    build(s) {
      stage = s;
      stage.classList.add('devs');
      const tel = developers.phone.replace(/^0/, '+20');
      stage.innerHTML = `
        <div class="dv-floor" aria-hidden="true"></div>
        <p class="dv-title">${developers.title}</p>
        <div class="dv-people">
          ${developers.people
            .map(
              (d) => `
            <figure class="dv-person" data-slug="${d.slug}">
              <div class="dv-beam" aria-hidden="true"></div>
              <img alt="" src="${url(ASSETS.team.developer(d.slug))}" decoding="async" loading="lazy" />
              <figcaption><strong></strong><span></span></figcaption>
            </figure>`,
            )
            .join('')}
        </div>
        <div class="dv-contact">
          <span>للتواصل</span>
          <a href="tel:${tel}" dir="ltr">${developers.phone}</a>
        </div>
        <div class="dv-end">
          ${affiliation() ? `<p class="dv-small">${affiliation()}</p>` : ''}
          <p class="dv-heart">اتعملت بحب… عشان كل طفل يشوف العالم، ويفهمه، ويعيش حكايته.</p>
          <p class="dv-thanks"></p>
          <p class="dv-the-end">النهاية</p>
          <p class="dv-idle">استنّى… لسه فيه حاجة</p>
        </div>`;
      people = [...stage.querySelectorAll<HTMLElement>('.dv-person')];
      people.forEach((el, i) => {
        el.querySelector('strong')!.textContent = developers.people[i].name;
        el.querySelector('figcaption span')!.textContent = developers.people[i].role;
        el.querySelector('img')!.alt = developers.people[i].name;
      });
      title = stage.querySelector('.dv-title')!;
      endCard = stage.querySelector('.dv-end')!;
      theEnd = stage.querySelector('.dv-the-end')!;
      idleHint = stage.querySelector('.dv-idle')!;
      contact = stage.querySelector('.dv-contact')!;
    },
    enter() {
      letterbox.close(1);
      grain.set(0.06);
      if (!room) room = play(ASSETS.audio.scene.auditorium, null, { channel: 'ambience', loop: true, volume: 0.25 });
      stage.querySelector('.dv-thanks')!.textContent = state.visitorName
        ? `وشكر خاص لـ ${state.visitorName}، لأنه شاف الحكاية للآخر.`
        : 'وشكر خاص ليك، لأنك شفت الحكاية للآخر.';
    },
    leave(dir) {
      room?.stop(900);
      room = null;
      clearTimers();
      if (dir > 0) stopCreditsMusic(1100);
      if (dir < 0) {
        stopNarration();
        narrated = false;
        people.forEach((_, i) => dark(i));
      }
    },
    update(p) {
      if (p > 0.03 && !narrated && !isPassing()) {
        narrated = true;
        void narrate(ASSETS.audio.narration.n10, ASSETS.subtitles.n10, paced(['ورا الشاشة…', 'مطوّرين المشروع.', 'أكرم… وأبو القاسم.'], 0.1));
        timers.push(window.setTimeout(() => light(0), 2600), window.setTimeout(() => light(1), 4000));
      }
      if (p >= 0.28) light(0);
      if (p >= 0.42) light(1);
      if (p < 0.03) {
        clearTimers();
        narrated = false;
        people.forEach((_, i) => dark(i));
      }
      // Smoothly dim the stage portraits right down to 0.10 before the closing dedication card appears (zero text collision!)
      const e = range(p, 0.72, 0.8);
      stage.style.setProperty('--dv-dim', String(1 - e * 0.9));
      gsap.set(title, { opacity: range(p, 0.02, 0.08) * (1 - e), y: (1 - range(p, 0.02, 0.08)) * 14 });
      gsap.set(endCard, { opacity: e, y: (1 - e) * 18 });
      gsap.set(theEnd, { opacity: range(p, 0.85, 0.91) });
      if (p >= 0.87 && !applauded && !isPassing()) {
        applauded = true;
        play(ASSETS.audio.scene.applause, null, { volume: 0.48 });
      }
      if (p < 0.83) applauded = false;
      clearTimeout(idle);
      idleHint.style.opacity = '0';
      if (p > 0.93) idle = window.setTimeout(() => (idleHint.style.opacity = '0.75'), 2200);
      const c = range(p, 0.46, 0.54) * (1 - e);
      gsap.set(contact, { opacity: c, y: (1 - c) * 16, pointerEvents: c > 0.5 ? 'auto' : 'none' });
      if (p >= 0.46 && contact.dataset.cued !== '1' && !isPassing()) {
        contact.dataset.cued = '1';
        play(ASSETS.audio.scene.presentNext, 'chime', { volume: 0.4 });
      }
      if (p < 0.42) contact.dataset.cued = '';
    },
  };
}
