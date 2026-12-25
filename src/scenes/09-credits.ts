import { gsap } from 'gsap';
import { Clip } from '../core/clip';
import type { Scene } from '../core/scroll';
import { isPassing, range } from '../core/scroll';
import { ASSETS, exists, setVideoSrc, url } from '../core/assets';
import { play, stopAll, type Handle } from '../core/audio';
import { letterbox, grain } from '../core/film-ui';
import { signNarrator } from '../core/sign-narrator';
import { voices } from '../content/narration';
import { silenceVoices } from '../core/voice';
import { scrollToScene } from '../core/lenis';
import { setState } from '../core/state';
import { credits, developers } from '../content/credits';

const ar = (n: number) => String(n).padStart(2, '0').replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);
let sharedCreditsMusic: Handle | null = null;

/** Fades out the credits theme cleanly when leaving Scene 11 into Scene 10. */
export function stopCreditsMusic(fadeMs = 1200): void {
  sharedCreditsMusic?.stop(fadeMs);
  sharedCreditsMusic = null;
}

/** Scene 09 — end credits. The sign comes first, then the written name. */
export function endCredits(): Scene {
  let roll: HTMLElement;
  let blocks: HTMLElement[] = [];
  let room: Handle | null = null;
  let shown = -2;
  let signed = false;
  const revealed = new Set<HTMLElement>();

  const reveal = (b: HTMLElement) => {
    if (revealed.has(b)) return;
    revealed.add(b);
    const v = b.querySelector('video');
    const name = b.querySelector<HTMLElement>('.cr-name')!;
    const text = name.dataset.text!;
    const write = () =>
      gsap.to(
        { k: 0 },
        {
          k: 1,
          duration: 0.9,
          ease: 'none',
          onUpdate() {
            name.textContent = text.slice(0, Math.ceil(this.targets()[0].k * text.length));
          },
        },
      );
    if (v?.src) {
      v.currentTime = 0;
      void v.play();
      v.onended = write;
    } else setTimeout(write, 320);
  };

  const monogramOf = (name: string) => {
    const parts = name.replace(/^(الدكتور|د\.?)\s+/, '').trim().split(/\s+/);
    return (parts[0]?.[0] ?? 'ح') + (parts[1]?.[0] ? `·${parts[1][0]}` : '');
  };

  const block = (name: string, slug: string, cls = '', n = '') => `
    <div class="cr-block ${cls}" data-slug="${slug}">
      <span class="cr-count">${n}</span>
      <div class="cr-sign">
        <video muted playsinline preload="none" aria-hidden="true"></video>
        <span class="cr-crest" aria-hidden="true"><b>${monogramOf(name)}</b><i>حكاية</i></span>
        <small>إشارة الاسم</small>
      </div>
      <div class="cr-text">
        <h3 class="cr-name" data-text="${name.replace(/"/g, '&quot;')}"></h3>
        <p class="cr-role"></p>
      </div>
    </div>`;

  return {
    id: '09',
    title: 'التترات',
    vh: 2.6 + credits.students.length * 0.62,
    chapter: true,
    sounds: [ASSETS.audio.music.credits, ASSETS.audio.scene.auditorium, ASSETS.audio.scene.presentNext, ASSETS.audio.scene.reveal],
    voice: voices.heroes(),
    build(stage) {
      stage.classList.add('cr');
      stage.innerHTML = `
        <div class="cr-roll">
          <p class="cr-open">والحكاية دي… ليها أبطال</p>
          ${credits.students.map((s, i) => block(s.name, s.slug, '', `${ar(i + 1)} / ${ar(credits.students.length)}`)).join('')}
          ${block(credits.supervisor.name, 'supervisor', 'cr-block--sup', 'تحت إشراف')}
        </div>`;
      roll = stage.querySelector('.cr-roll')!;
      blocks = [...stage.querySelectorAll<HTMLElement>('.cr-block')];
      const roles = [...credits.students.map((s) => s.role), credits.supervisor.title];
      blocks.forEach(async (b, i) => {
        b.querySelector('.cr-role')!.textContent = roles[i] ?? '';
        const slug = b.dataset.slug!;
        const v = b.querySelector('video')!;
        if (await exists(ASSETS.team.signName(slug))) {
          void setVideoSrc(v, ASSETS.team.signName(slug));
          b.classList.add('has-video');
        } else if (await exists(ASSETS.team.portrait(slug))) {
          b.querySelector<HTMLElement>('.cr-sign')!.style.backgroundImage = `url(${url(ASSETS.team.portrait(slug))})`;
          b.classList.add('has-photo');
        }
      });
    },
    enter() {
      letterbox.close(1);
      grain.set(0.05);
      if (!sharedCreditsMusic) {
        sharedCreditsMusic = play(ASSETS.audio.music.credits, 'pad', { channel: 'music', loop: true, volume: 0.45 });
      }
      if (!room) room = play(ASSETS.audio.scene.auditorium, null, { channel: 'ambience', loop: true, volume: 0.3 });
    },
    leave(dir) {
      if (dir < 0) stopCreditsMusic(800);
      room?.stop(800);
      room = null;
      shown = -2;
      signed = false;
      grain.set(0.09);
    },
    update(p) {
      const n = blocks.length;
      const idx = p < 0.07 ? -1 : Math.min(n - 1, Math.floor(range(p, 0.07, 0.97) * n));
      if (idx !== shown) {
        const prev = shown;
        shown = idx;
        roll.dataset.step = idx < 0 ? 'open' : idx >= n ? 'end' : 'person';
        blocks.forEach((b, i) => b.classList.toggle('is-on', i === idx));
        if (idx >= 0 && idx < n) {
          reveal(blocks[idx]);
          const sup = blocks[idx].classList.contains('cr-block--sup');
          if (prev !== -2) play(sup ? ASSETS.audio.scene.reveal : ASSETS.audio.scene.presentNext, 'chime', { volume: sup ? 0.55 : 0.38 });
        }
      }
      if (p > 0.02 && !signed && !isPassing()) {
        signed = true;
        void signNarrator.play(ASSETS.signs.n09);
      }
      if (p > 0.12 && signNarrator.current() === ASSETS.signs.n09) signNarrator.hide();
    },
  };
}

/** Scene 10 — post-credits: Mariam lifts off the headset with a radiant smile («تاني!»). */
export function postCredits(): Scene {
  let stage: HTMLElement;
  let card: HTMLElement;
  let shot: HTMLElement;
  let heroImg: HTMLElement;
  let video: HTMLVideoElement;
  const againClip = new Clip(() => video);
  let lastP = 0;
  return {
    id: '10',
    title: 'بعد التترات',
    vh: 2.4,
    build(s) {
      stage = s;
      stage.classList.add('pc');
      const tel = developers.phone.replace(/^0/, '+20');
      stage.innerHTML = `
        <div class="pc-shot">
          <video muted playsinline preload="none" aria-hidden="true"></video>
          <img class="pc-hero" src="${url(ASSETS.postCreditsHero)}" alt="مريم ترفع نظارة الواقع الافتراضي بابتسامة فرح" decoding="async" loading="lazy" />
          <p class="pc-hero-cap">«تاني!»</p>
        </div>
        <div class="pc-card">
          <p class="pc-line">الحكاية مكمّلة…</p>
          <p class="pc-mark">حكاية</p>
          <div class="pc-actions">
            <button class="btn-gold pc-again">اتفرّج تاني</button>
            <button class="btn-ghost pc-share">شارك الحكاية</button>
          </div>
          <a class="pc-contact" href="tel:${tel}" dir="ltr"><span>للتواصل مع المطوّرين</span><b>${developers.phone}</b></a>
          <p class="pc-toast" role="status"></p>
        </div>`;
      card = stage.querySelector('.pc-card')!;
      shot = stage.querySelector('.pc-shot')!;
      heroImg = stage.querySelector('.pc-hero')!;
      video = stage.querySelector('video')!;
      void exists(ASSETS.postCredits).then((ok) => {
        if (!ok) return;
        void setVideoSrc(video, ASSETS.postCredits);
        stage.classList.add('has-video');
      });
      stage.querySelector('.pc-again')!.addEventListener('click', () => {
        stopAll(500);
        silenceVoices();
        setState({ collectedStickers: [] });
        scrollToScene('01');
      });
      const toast = stage.querySelector<HTMLElement>('.pc-toast')!;
      stage.querySelector('.pc-share')!.addEventListener('click', async () => {
        const data = { title: 'حكاية', text: 'فيلم قصير بالسكرول عن مشروع حكاية للواقع الافتراضي', url: location.href.split('?')[0] };
        try {
          if (navigator.share) await navigator.share(data);
          else {
            await navigator.clipboard.writeText(data.url);
            toast.textContent = 'اتنسخ الرابط';
          }
        } catch {
          try {
            await navigator.clipboard.writeText(data.url);
            toast.textContent = 'اتنسخ الرابط';
          } catch {
            toast.textContent = data.url;
          }
        }
      });
    },
    enter() {
      letterbox.open(2.39);
      stopCreditsMusic(1000);
    },
    leave() {
      signNarrator.hide();
    },
    update(p) {
      againClip.update(range(p, 0.08, 0.54), p >= 0.08 && p < 0.54);
      if (lastP < 0.25 && p >= 0.25) signNarrator.play(ASSETS.signs.again);
      if (lastP < 0.6 && p >= 0.6) signNarrator.hide();
      lastP = p;
      const shotK = range(p, 0.04, 0.12) * (1 - range(p, 0.52, 0.6));
      gsap.set(shot, { opacity: shotK });
      gsap.set(heroImg, { scale: 1.02 + range(p, 0.05, 0.55) * 0.08 });
      const cardK = range(p, 0.6, 0.72);
      gsap.set(card, { opacity: cardK, y: (1 - cardK) * 16, pointerEvents: cardK > 0.5 ? 'auto' : 'none' });
    },
  };
}
