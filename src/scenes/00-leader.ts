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
    <form class="leader__gate" hidden novalidate>
      <input id="visitor-name" class="leader__inline-name" name="visitor-name" maxlength="24" autocomplete="given-name" placeholder="اسمك عشان نهديك التترات (اختياري)" aria-label="اسمك (اختياري)" />
      <button type="submit" class="btn-gold leader__start">ابدأ الحكاية</button>
      <p class="leader__hint">يُفضّل تشغيل الصوت · الفيلم يتحرك تلقائيًا أو بالسكرول</p>
    </form>
    <div class="leader__count" hidden>
      <canvas class="leader__canvas" aria-hidden="true"></canvas>
      <div class="leader__num" aria-live="polite"></div>
    </div>
    <div class="leader__warn" hidden>
      <div class="rating">
        <strong>تنبيه</strong>
        <p>يحتوي هذا الفيلم على مشاهد صمت.</p>
      </div>
    </div>`;
  document.body.appendChild(el);

  const $ = <T extends HTMLElement>(s: string) => el.querySelector(s) as T;
  let stopLoaderSound: (ms?: number) => void = () => undefined;

  const ready = runLoader();

  return new Promise((resolve) => {
    void ready.then(() => {
      const gate = $<HTMLFormElement>('.leader__gate');
      $('.ld-sound').hidden = true;
      $('.ld-slot').appendChild(gate);
      gate.hidden = false;
      gsap.fromTo(gate, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out' });
      $<HTMLButtonElement>('.leader__start').focus({ preventScroll: true });
    });
    $<HTMLFormElement>('.leader__gate').addEventListener(
      'submit',
      async (e) => {
        e.preventDefault();
        const nameVal = $<HTMLInputElement>('#visitor-name').value.trim();
        setState({ visitorName: nameVal ? nameVal.slice(0, 24) : null });
        await unlock();
        const projector = play(ASSETS.audio.sfx.projector, 'projector', { loop: true, volume: 0.55 });
        film.scratches(true);
        stopLoaderSound(450);
        await fade($('.leader__load'), false);
        await countdown(projector);
        await warning();
        film.scratches(false);
        gsap.to(el, {
          opacity: 0,
          duration: 0.75,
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
    const lines = ['فيه حكايات بتتسمع…', 'وفيه حكايات بتتشاف.'];
    const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);
    let target = 0;
    let shown = 0;
    let line = -1;
    let bed: Handle[] = [];
    let soundOn = false;
    let litBefore = 0;
    const soundBtn = $('.ld-sound');
    let leaving = false;
    const startSound = async (auto = false) => {
      if (soundOn || !el.isConnected) return;
      await unlock();
      if (leaving || !el.isConnected) return;
      if (auto && !audioRunning()) return;
      soundOn = true;
      soundBtn.classList.add('is-on');
      bed = [
        play(ASSETS.audio.scene.drone, 'lowDrone', { channel: 'ambience', loop: true, volume: 0.35 }),
        play(ASSETS.audio.scene.wallClock, null, { channel: 'ambience', loop: true, volume: 0.25 }),
      ];
    };
    stopLoaderSound = (ms = 500) => {
      leaving = true;
      bed.forEach((h) => h.stop(ms));
      bed = [];
    };
    const onFirstTap = () => void startSound();
    for (const ev of ['pointerdown', 'click', 'keydown', 'touchstart'] as const)
      window.addEventListener(ev, onFirstTap, { once: true, passive: true });
    soundBtn.addEventListener('click', onFirstTap);
    void startSound(true);
    const say = (text: string) => {
      gsap.to(tease, {
        opacity: 0,
        duration: 0.18,
        onComplete: () => {
          tease.textContent = text;
          gsap.to(tease, { opacity: 1, duration: 0.32 });
        },
      });
    };
    const nextLine = () => {
      if (line < lines.length - 1) say(lines[++line]);
    };
    nextLine();
    const teaser = window.setInterval(nextLine, 1100);
    let raf = 0;
    const tick = () => {
      shown += (target - shown) * 0.16;
      if (target >= 1 && 1 - shown < 0.008) shown = 1;
      const v = Math.round(shown * 100);
      pct.textContent = `${toAr(v)}٪`;
      pct.setAttribute('aria-valuenow', String(v));
      load.style.setProperty('--k', shown.toFixed(4));
      const lit = Math.round(shown * blocks.length);
      blocks.forEach((b, i) => b.classList.toggle('on', i < lit));
      if (soundOn && lit > litBefore) play(ASSETS.audio.scene.key, 'tick', { volume: 0.2 + (lit / blocks.length) * 0.18 });
      litBefore = lit;
      if (shown < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const started = performance.now();
    await preloadCritical((k) => (target = k), 7500);
    target = 1;
    // Fast, crisp reveal: just long enough for the poetic hook to land (~2.0s max artificial floor)
    const minMs = isReduced() ? 400 : 2000;
    await wait(Math.max(0, minMs - (performance.now() - started)));
    while (shown < 1) await wait(30);
    cancelAnimationFrame(raf);
    clearInterval(teaser);
    if (soundOn) play(ASSETS.audio.scene.impact, 'titleHit', { volume: 0.65 });
    load.classList.add('is-ready');
    say('جاهز تشوفها؟');
    await gsap.to($('.ld-progress'), { opacity: 0, y: -6, duration: 0.35 });
    $('.ld-progress').remove();
  }

  async function fade(node: HTMLElement, show: boolean) {
    if (show) {
      node.hidden = false;
      await gsap.fromTo(node, { opacity: 0 }, { opacity: 1, duration: 0.45 });
    } else {
      await gsap.to(node, { opacity: 0, duration: 0.35 });
      node.hidden = true;
    }
  }

  async function countdown(projector: Handle) {
    const box = $('.leader__count');
    const num = $('.leader__num');
    const canvas = $<HTMLCanvasElement>('.leader__canvas');
    box.hidden = false;
    const size = Math.min(innerWidth, innerHeight) * 0.72;
    canvas.width = canvas.height = size * devicePixelRatio;
    canvas.style.width = canvas.style.height = `${size}px`;
    const g = canvas.getContext('2d')!;
    g.scale(devicePixelRatio, devicePixelRatio);

    // Crisp 3-2-1 academy leader (1.8s total — punchy cinema feel without boredom)
    for (let n = 3; n >= 1; n--) {
      num.textContent = AR_DIGITS[n];
      play(ASSETS.audio.sfx.leaderTick, 'leaderTick', { volume: 0.75 });
      if (isReduced()) {
        gsap.fromTo(num, { opacity: 0 }, { opacity: 1, duration: 0.2 });
        await wait(450);
        continue;
      }
      await new Promise<void>((res) => {
        const start = performance.now();
        const frame = (t: number) => {
          const k = Math.min(1, (t - start) / 600);
          drawLeader(g, size, k);
          if (k < 1) requestAnimationFrame(frame);
          else res();
        };
        requestAnimationFrame(frame);
      });
    }
    num.textContent = '';
    box.style.background = '#fff';
    await wait(55);
    box.style.background = '#000';
    projector.stop(500);
    await wait(180);
    box.hidden = true;
  }

  async function warning() {
    const w = $('.leader__warn');
    await fade(w, true);
    await wait(1600);
    await fade(w, false);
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
