import { gsap } from 'gsap';
import { getLenis } from '../core/lenis';
import { play, unlock, type Handle } from '../core/audio';
import { ASSETS } from '../core/assets';
import { film } from '../core/film-ui';
import { setState } from '../core/state';
import { isReduced } from '../core/motion';

const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥'];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Scene 00 — not scroll-driven. A fixed overlay that runs before the film:
 * gate → academy-leader countdown → content warning → visitor name.
 */
export function runLeader(): Promise<void> {
  const lenis = getLenis();
  lenis.stop();
  document.body.classList.add('is-locked');

  const el = document.createElement('div');
  el.className = 'leader';
  el.innerHTML = `
    <div class="leader__gate">
      <p class="leader__hint">لأفضل تجربة: شغّل الصوت وافتح الشاشة كاملة</p>
      <button class="btn-gold leader__start">ابدأ العرض</button>
    </div>
    <div class="leader__count" hidden>
      <canvas class="leader__canvas" aria-hidden="true"></canvas>
      <div class="leader__num" aria-live="polite"></div>
    </div>
    <div class="leader__warn" hidden>
      <div class="rating">
        <strong>تنبيه</strong>
        <p>يحتوي هذا الفيلم على مشاهد صمت.</p>
      </div>
    </div>
    <form class="leader__name" hidden novalidate>
      <label for="visitor-name">قبل ما نبدأ… اسمك إيه؟</label>
      <input id="visitor-name" name="visitor-name" maxlength="24" autocomplete="given-name" />
      <p class="leader__error" role="alert"></p>
      <div class="leader__actions">
        <button type="submit" class="btn-gold">يلا بينا</button>
        <button type="button" class="btn-link leader__skip">تخطّى</button>
      </div>
    </form>`;
  document.body.appendChild(el);

  const $ = <T extends HTMLElement>(s: string) => el.querySelector(s) as T;

  return new Promise((resolve) => {
    $('.leader__start').addEventListener(
      'click',
      async () => {
        await unlock();
        const projector = play(ASSETS.audio.sfx.projector, 'projector', { loop: true, volume: 0.6 });
        film.scratches(true);
        await fade($('.leader__gate'), false);
        await countdown(projector);
        await warning();
        await askName();
        film.scratches(false);
        gsap.to(el, {
          opacity: 0,
          duration: 1,
          onComplete: () => {
            el.remove();
            document.body.classList.remove('is-locked');
            lenis.start();
            lenis.scrollTo(0, { immediate: true });
            resolve();
          },
        });
      },
      { once: true },
    );
  });

  async function fade(node: HTMLElement, show: boolean) {
    if (show) {
      node.hidden = false;
      await gsap.fromTo(node, { opacity: 0 }, { opacity: 1, duration: 0.6 });
    } else {
      await gsap.to(node, { opacity: 0, duration: 0.5 });
      node.hidden = true;
    }
  }

  async function countdown(projector: Handle) {
    const box = $('.leader__count');
    const num = $('.leader__num');
    const canvas = $<HTMLCanvasElement>('.leader__canvas');
    box.hidden = false;
    const size = Math.min(innerWidth, innerHeight) * 0.8;
    canvas.width = canvas.height = size * devicePixelRatio;
    canvas.style.width = canvas.style.height = `${size}px`;
    const g = canvas.getContext('2d')!;
    g.scale(devicePixelRatio, devicePixelRatio);

    for (let n = 5; n >= 1; n--) {
      num.textContent = AR_DIGITS[n];
      play(ASSETS.audio.sfx.leaderTick, 'leaderTick', { volume: 0.8 });
      if (isReduced()) {
        gsap.fromTo(num, { opacity: 0 }, { opacity: 1, duration: 0.3 });
        await wait(800);
        continue;
      }
      // Academy leader: sweeping hand over concentric circles.
      await new Promise<void>((res) => {
        const start = performance.now();
        const frame = (t: number) => {
          const k = Math.min(1, (t - start) / 950);
          drawLeader(g, size, k);
          if (k < 1) requestAnimationFrame(frame);
          else res();
        };
        requestAnimationFrame(frame);
      });
    }
    num.textContent = '';
    // two frames of white, then black
    box.style.background = '#fff';
    await wait(70);
    box.style.background = '#000';
    projector.stop(800);
    await wait(300);
    box.hidden = true;
  }

  async function warning() {
    const w = $('.leader__warn');
    await fade(w, true);
    await wait(3000);
    await fade(w, false);
  }

  function askName(): Promise<void> {
    const form = $<HTMLFormElement>('.leader__name');
    const input = $<HTMLInputElement>('#visitor-name');
    const err = $('.leader__error');
    void fade(form, true).then(() => input.focus());
    input.addEventListener('input', () => (err.textContent = ''));
    return new Promise((res) => {
      const done = async (name: string | null) => {
        setState({ visitorName: name });
        await fade(form, false);
        res();
      };
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const v = input.value.trim();
        if (!v) {
          err.textContent = 'اكتب اسمك أو دوس تخطّى';
          input.focus();
          return;
        }
        void done(v.slice(0, 24));
      });
      $('.leader__skip').addEventListener('click', () => void done(null));
    });
  }
}

function drawLeader(g: CanvasRenderingContext2D, s: number, k: number) {
  const c = s / 2;
  g.clearRect(0, 0, s, s);
  g.fillStyle = '#7d7a76';
  g.fillRect(0, 0, s, s);
  // swept part darker
  g.fillStyle = '#5c5955';
  g.beginPath();
  g.moveTo(c, c);
  g.arc(c, c, s, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2);
  g.closePath();
  g.fill();
  g.strokeStyle = '#efeae1';
  g.lineWidth = 3;
  [0.42, 0.36].forEach((r) => {
    g.beginPath();
    g.arc(c, c, s * r, 0, Math.PI * 2);
    g.stroke();
  });
  g.beginPath();
  g.moveTo(0, c);
  g.lineTo(s, c);
  g.moveTo(c, 0);
  g.lineTo(c, s);
  g.stroke();
}
