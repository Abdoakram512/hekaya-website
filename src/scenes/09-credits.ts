import { gsap } from 'gsap';
import type { Scene } from '../core/scroll';
import { range } from '../core/scroll';
import { ASSETS, exists, setVideoSrc, url } from '../core/assets';
import { play, stopAll, type Handle } from '../core/audio';
import { letterbox, grain } from '../core/film-ui';
import { signNarrator } from '../core/sign-narrator';
import { narrate, paced, stopNarration } from '../core/subtitles';
import { scrollToScene } from '../core/lenis';
import { setState, state } from '../core/state';
import { affiliation, credits } from '../content/credits';

const ar = (n: number) => String(n).padStart(2, '0').replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);
const initials = (name: string) =>
  name
    .replace(/[\[\]]/g, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? '')
    .join(' ');

/** Scene 09 — end credits. The sign comes first, then the written name. */
export function endCredits(): Scene {
  let roll: HTMLElement;
  let blocks: HTMLElement[] = [];
  let thanks: HTMLElement;
  let theEnd: HTMLElement;
  let idleHint: HTMLElement;
  let music: Handle | null = null;
  let room: Handle | null = null;
  let shown = -2;
  let endCued = false;
  let narrated = false;
  let idle: number | undefined;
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
          duration: 1.1,
          ease: 'none',
          onUpdate() {
            name.textContent = text.slice(0, Math.ceil(this.targets()[0].k * text.length));
          },
        },
      );
    if (v?.src) {
      v.currentTime = 0;
      void v.play();
      v.onended = write; // the sign finishes, then the name is written
    } else setTimeout(write, 500);
  };

  const block = (name: string, slug: string, cls = '', n = '') => `
    <div class="cr-block ${cls}" data-slug="${slug}">
      <span class="cr-count">${n}</span>
      <div class="cr-sign">
        <video muted playsinline preload="none" aria-hidden="true"></video>
        <span class="cr-initials">${initials(name)}</span>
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
    vh: 3 + credits.students.length * 1.2,
    chapter: true,
    build(stage) {
      stage.classList.add('cr');
      stage.innerHTML = `
        <div class="cr-roll">
          <p class="cr-open">والحكاية دي… ليها أبطال</p>
          ${credits.students.map((s, i) => block(s.name, s.slug, '', `${ar(i + 1)} / ${ar(credits.students.length)}`)).join('')}
          ${block(credits.supervisor.name, 'supervisor', 'cr-block--sup', 'تحت إشراف')}
          <div class="cr-small">
            ${affiliation() ? `<p>${affiliation()}</p>` : ''}
            <p>صُنع بـ ElevenLabs · Dreamina · Three.js · GSAP · Lenis</p>
            <p>بعض المشاهد المرئية منفّذة بالذكاء الاصطناعي، وإشارات اللغة مسجّلة ومراجَعة بشريًا.</p>
          </div>
          <p class="cr-thanks"></p>
          <p class="cr-end">النهاية</p>
          <p class="cr-idle">استنّى… لسه فيه حاجة</p>
        </div>`;
      roll = stage.querySelector('.cr-roll')!;
      thanks = stage.querySelector('.cr-thanks')!;
      theEnd = stage.querySelector('.cr-end')!;
      idleHint = stage.querySelector('.cr-idle')!;
      blocks = [...stage.querySelectorAll<HTMLElement>('.cr-block')];
      // role text via textContent (never markup)
      const roles = [...credits.students.map((s) => s.role), credits.supervisor.title];
      blocks.forEach(async (b, i) => {
        b.querySelector('.cr-role')!.textContent = roles[i];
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
      if (!music) music = play(ASSETS.audio.music.credits, 'pad', { channel: 'music', loop: true, volume: 0.5 });
      // a small hall: the team presents in a room, not in a void
      if (!room) room = play(ASSETS.audio.scene.auditorium, null, { channel: 'ambience', loop: true, volume: 0.35 });
      // visitor name inserted with textContent only
      thanks.textContent = state.visitorName
        ? `وشكر خاص لـ ${state.visitorName}، لأنه شاف الحكاية للآخر.`
        : 'وشكر خاص ليك، لأنك شفت الحكاية للآخر.';
    },
    leave(dir) {
      if (dir < 0) {
        music?.stop(800);
        music = null;
      }
      room?.stop(800);
      room = null;
      shown = -2;
      stopNarration();
      narrated = false;
      grain.set(0.09);
    },
    update(p) {
      // The team is presented one at a time, like a documentary's closing introductions:
      // the opening line, then each student in the spotlight, then the supervisor, then the end.
      const n = blocks.length;
      const idx = p < 0.07 ? -1 : p < 0.86 ? Math.min(n - 1, Math.floor(range(p, 0.07, 0.86) * n)) : n;
      if (idx !== shown) {
        const prev = shown;
        shown = idx;
        roll.dataset.step = idx < 0 ? 'open' : idx >= n ? 'end' : 'person';
        blocks.forEach((b, i) => b.classList.toggle('is-on', i === idx));
        if (idx >= 0 && idx < n) {
          reveal(blocks[idx]);
          const sup = blocks[idx].classList.contains('cr-block--sup');
          // each presenter steps in with a soft page-turn of light; the supervisor gets a deeper, warmer cue
          if (prev !== -2) play(sup ? ASSETS.audio.scene.reveal : ASSETS.audio.scene.presentNext, 'chime', { volume: sup ? 0.55 : 0.4 });
        }
      }
      void roll;
      if (p > 0.02 && !narrated) {
        narrated = true;
        void narrate(ASSETS.audio.narration.n09, ASSETS.subtitles.n09, paced(['والحكاية دي… ليها أبطال.'], 0.2));
        void signNarrator.play(ASSETS.signs.n09);
      }
      if (p > 0.12 && signNarrator.current() === ASSETS.signs.n09) signNarrator.hide();
      const mid = innerHeight / 2;
      blocks.forEach((b) => {
        const r = b.getBoundingClientRect();
        if (r.top < mid + 80 && r.bottom > mid - 80) reveal(b);
      });
      gsap.set(theEnd, { opacity: range(p, 0.9, 0.95) });
      // the hall answers the end with warm applause, once
      if (p >= 0.92 && !endCued) {
        endCued = true;
        play(ASSETS.audio.scene.applause, null, { volume: 0.5 });
      }
      if (p < 0.9) endCued = false;
      clearTimeout(idle);
      idleHint.style.opacity = '0';
      if (p > 0.95) idle = window.setTimeout(() => (idleHint.style.opacity = '0.7'), 3000);
    },
  };
}

/** Scene 10 — post-credits: a child takes off the headset and signs «تاني!». */
export function postCredits(): Scene {
  let stage: HTMLElement;
  let card: HTMLElement;
  let shot: HTMLElement;
  let video: HTMLVideoElement;
  let lastP = 0;
  return {
    id: '10',
    title: 'بعد التترات',
    vh: 2.4,
    build(s) {
      stage = s;
      stage.classList.add('pc');
      stage.innerHTML = `
        <div class="pc-shot">
          <video muted playsinline preload="none" aria-hidden="true"></video>
          <div class="pc-ph"><span>طفل بيقلع النظارة… ويعمل إشارة «تاني!»</span><small>video/post-credits.mp4</small></div>
        </div>
        <div class="pc-card">
          <p class="pc-line">الحكاية مكمّلة…</p>
          <p class="pc-mark">حكاية</p>
          <div class="pc-actions">
            <button class="btn-gold pc-again">اتفرّج تاني</button>
            <button class="btn-ghost pc-share">شارك الحكاية</button>
          </div>
          <p class="pc-toast" role="status"></p>
        </div>`;
      card = stage.querySelector('.pc-card')!;
      shot = stage.querySelector('.pc-shot')!;
      video = stage.querySelector('video')!;
      void exists(ASSETS.postCredits).then((ok) => {
        if (!ok) return;
        void setVideoSrc(video, ASSETS.postCredits);
        stage.classList.add('has-video');
      });
      stage.querySelector('.pc-again')!.addEventListener('click', () => {
        stopAll(500);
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
    },
    leave() {
      signNarrator.hide();
    },
    update(p) {
      if (video.duration) video.currentTime = range(p, 0.1, 0.55) * video.duration;
      if (lastP < 0.3 && p >= 0.3) signNarrator.play(ASSETS.signs.again);
      if (lastP < 0.62 && p >= 0.62) signNarrator.hide();
      lastP = p;
      gsap.set(shot, { opacity: range(p, 0.05, 0.12) * (1 - range(p, 0.55, 0.62)) });
      gsap.set(card, { opacity: range(p, 0.62, 0.72), y: (1 - range(p, 0.62, 0.72)) * 16 });
    },
  };
}
