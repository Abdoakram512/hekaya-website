import { gsap } from 'gsap';
import type { Scene } from '../core/scroll';
import { isPassing, range } from '../core/scroll';
import { ASSETS, url } from '../core/assets';
import { play, type Handle } from '../core/audio';
import { letterbox, grain } from '../core/film-ui';
import { narrate, paced, stopNarration } from '../core/subtitles';
import { affiliation, developers } from '../content/credits';
import { state } from '../core/state';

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
      stage.classList.add('dv');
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
          <p class="dv-small">بعض المشاهد المرئية منفّذة بالذكاء الاصطناعي.</p>
          <p class="dv-thanks"></p>
          <p class="dv-the-end">النهاية</p>
          <p class="dv-idle">استنّى… لسه فيه حاجة</p>
        </div>`;
      people = [...stage.querySelectorAll<HTMLElement>('.dv-person')];
      people.forEach((el, i) => {
        // names and roles via textContent only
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
      // visitor name inserted with textContent only
      stage.querySelector('.dv-thanks')!.textContent = state.visitorName
        ? `وشكر خاص لـ ${state.visitorName}، لأنه شاف الحكاية للآخر.`
        : 'وشكر خاص ليك، لأنك شفت الحكاية للآخر.';
    },
    leave(dir) {
      room?.stop(900);
      room = null;
      clearTimers();
      if (dir < 0) {
        stopNarration();
        narrated = false;
        people.forEach((_, i) => dark(i));
      }
    },
    update(p) {
      gsap.set(title, { opacity: range(p, 0.02, 0.08) * (1 - range(p, 0.86, 0.94) * 0.4), y: (1 - range(p, 0.02, 0.08)) * 14 });
      // the narrator names them; each spotlight comes on as she says the name
      if (p > 0.03 && !narrated && !isPassing()) {
        narrated = true;
        void narrate(ASSETS.audio.narration.n10, ASSETS.subtitles.n10, paced(['ورا الشاشة…', 'مطوّرين المشروع.', 'أكرم… وأبو القاسم.'], 0.1));
        timers.push(window.setTimeout(() => light(0), 2900), window.setTimeout(() => light(1), 4300));
      }
      // scrolling on (or no sound): the lights follow the scroll too
      if (p >= 0.3) light(0);
      if (p >= 0.45) light(1);
      if (p < 0.03) {
        clearTimers();
        narrated = false;
        people.forEach((_, i) => dark(i));
      }
      // the ending: the stage dims, then the closing line, the thanks and «النهاية»
      const e = range(p, 0.72, 0.8);
      stage.style.setProperty('--dv-dim', String(1 - e * 0.82));
      gsap.set(endCard, { opacity: e, y: (1 - e) * 18 });
      gsap.set(title, { opacity: range(p, 0.02, 0.08) * (1 - e) });
      gsap.set(theEnd, { opacity: range(p, 0.86, 0.92) });
      if (p >= 0.88 && !applauded && !isPassing()) {
        applauded = true;
        play(ASSETS.audio.scene.applause, null, { volume: 0.5 });
      }
      if (p < 0.84) applauded = false;
      clearTimeout(idle);
      idleHint.style.opacity = '0';
      if (p > 0.95) idle = window.setTimeout(() => (idleHint.style.opacity = '0.7'), 3000);
      const c = range(p, 0.5, 0.58) * (1 - e);
      gsap.set(contact, { opacity: c, y: (1 - c) * 16, pointerEvents: c > 0.5 ? 'auto' : 'none' });
      if (p >= 0.5 && contact.dataset.cued !== '1' && !isPassing()) {
        contact.dataset.cued = '1';
        play(ASSETS.audio.scene.presentNext, 'chime', { volume: 0.4 });
      }
      if (p < 0.45) contact.dataset.cued = '';
    },
  };
}
