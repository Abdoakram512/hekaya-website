import { gsap } from 'gsap';
import { getLenis } from '../core/lenis';
import { audioRunning, play, unlock, type Handle } from '../core/audio';
import { ASSETS } from '../core/assets';
import { film } from '../core/film-ui';
import { setState } from '../core/state';
import { isReduced } from '../core/motion';
import { preloadCritical } from '../core/preload';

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
    <div class="leader__load">
      <div class="ld-glow" aria-hidden="true"></div>
      <h1 class="ld-logo" aria-label="حكاية">
        <span class="ld-logo__ghost" aria-hidden="true">حكاية</span>
        <span class="ld-logo__fill" aria-hidden="true">حكاية</span>
      </h1>
      <div class="ld-slot">
        <div class="ld-progress">
          <div class="ld-blocks" aria-hidden="true">${'<i></i>'.repeat(12)}</div>
          <p class="ld-pct" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">٠٪</p>
        </div>
      </div>
      <p class="ld-tease" aria-live="polite"></p>
      <button type="button" class="ld-sound" aria-label="شغّل الصوت">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path class="w" d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>
        <span>شغّل الصوت</span>
      </button>
    </div>
    <div class="leader__gate" hidden>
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
  let stopLoaderSound: (ms?: number) => void = () => undefined;

  // the loader: the opening's pictures, clip, voice and first sounds load while the hook plays
  const ready = runLoader();

  return new Promise((resolve) => {
    void ready.then(() => {
      // the start button takes the place of the progress, under the logo
      const gate = $('.leader__gate');
      $('.ld-slot').appendChild(gate);
      gate.hidden = false;
      gsap.fromTo(gate, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.9, ease: 'power3.out' });
      $<HTMLButtonElement>('.leader__start').focus({ preventScroll: true });
    });
    $('.leader__start').addEventListener(
      'click',
      async () => {
        await unlock();
        const projector = play(ASSETS.audio.sfx.projector, 'projector', { loop: true, volume: 0.6 });
        film.scratches(true);
        stopLoaderSound(600);
        await fade($('.leader__load'), false);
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

  async function runLoader(): Promise<void> {
    const load = $('.leader__load');
    const pct = $('.ld-pct');
    const blocks = [...el.querySelectorAll<HTMLElement>('.ld-blocks i')];
    const tease = $('.ld-tease');
    // a hook, not a spoiler: the theme of the film without a word of its plot
    const lines = ['فيه حكايات… بتتسمع.', 'وفيه حكايات…', '…بتتشاف.'];
    const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);
    let target = 0;
    let shown = 0;
    let line = -1;
    // ---- the loader's sound: a low suspense bed and a clock, a soft tick for each block,
    // and a rise into a hit when it's ready. Browsers only allow sound after a tap,
    // so it starts on the first tap anywhere (or on the sound button).
    let bed: Handle[] = [];
    let soundOn = false;
    let litBefore = 0;
    const soundBtn = $('.ld-sound');
    const startSound = async (auto = false) => {
      if (soundOn || !el.isConnected) return;
      await unlock();
      if (leaving || !el.isConnected) return;
      // without a tap the browser may still refuse: then wait for the first tap
      if (auto && !audioRunning()) return;
      soundOn = true;
      soundBtn.classList.add('is-on');
      bed = [
        play(ASSETS.audio.scene.drone, 'lowDrone', { channel: 'ambience', loop: true, volume: 0.4 }),
        play(ASSETS.audio.scene.wallClock, null, { channel: 'ambience', loop: true, volume: 0.3 }),
      ];
    };
    let leaving = false;
    stopLoaderSound = (ms = 700) => {
      leaving = true;
      bed.forEach((h) => h.stop(ms));
      bed = [];
    };
    const onFirstTap = () => void startSound();
    for (const ev of ['pointerdown', 'pointerup', 'click', 'keydown', 'touchstart', 'touchend'] as const)
      window.addEventListener(ev, onFirstTap, { once: true, passive: true });
    soundBtn.addEventListener('click', onFirstTap);
    // try straight away: browsers that already trust the site (or allow autoplay) start the sound with no tap at all
    void startSound(true);
    window.setTimeout(() => void startSound(true), 600);
    const say = (text: string) => {
      gsap.to(tease, {
        opacity: 0,
        filter: 'blur(6px)',
        duration: 0.25,
        onComplete: () => {
          tease.textContent = text;
          gsap.to(tease, { opacity: 1, filter: 'blur(0px)', duration: 0.45 });
        },
      });
    };
    const nextLine = () => {
      if (line < lines.length - 1) say(lines[++line]);
    };
    nextLine();
    const teaser = window.setInterval(nextLine, 1900);
    // the shown number eases toward the real progress, so it never jumps
    let raf = 0;
    const tick = () => {
      shown += (target - shown) * 0.08;
      if (target >= 1 && 1 - shown < 0.004) shown = 1;
      const v = Math.round(shown * 100);
      pct.textContent = `${toAr(v)}٪`;
      pct.setAttribute('aria-valuenow', String(v));
      load.style.setProperty('--k', shown.toFixed(4));
      const lit = Math.round(shown * blocks.length);
      blocks.forEach((b, i) => b.classList.toggle('on', i < lit));
      if (soundOn && lit > litBefore) play(ASSETS.audio.scene.key, 'tick', { volume: 0.22 + (lit / blocks.length) * 0.2 });
      litBefore = lit;
      if (shown < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const started = performance.now();
    await preloadCritical((k) => (target = k));
    target = 1;
    // long enough for the hook to land, even on a fast connection
    const minMs = isReduced() ? 800 : lines.length * 1900 + 400;
    await wait(Math.max(0, minMs - (performance.now() - started)));
    while (shown < 1) await wait(50);
    cancelAnimationFrame(raf);
    clearInterval(teaser);
    // a rise… then the hit, on the flash
    if (soundOn) {
      play(ASSETS.audio.scene.riser, null, { volume: 0.55 });
      await wait(1400);
      play(ASSETS.audio.scene.impact, 'titleHit', { volume: 0.75 });
    }
    load.classList.add('is-ready');
    say('جاهز تشوفها؟');
    await gsap.to($('.ld-progress'), { opacity: 0, y: -6, duration: 0.5, delay: 0.5 });
    $('.ld-progress').remove();
  }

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
