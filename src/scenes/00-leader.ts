import { gsap } from 'gsap';
import { getLenis } from '../core/lenis';
import { audioRunning, play, unlock, type Handle } from '../core/audio';
import { ASSETS } from '../core/assets';
import { Dust } from '../core/dust';
import { fontsReady } from '../core/fonts';
import { setState } from '../core/state';
import { isReduced } from '../core/motion';
import { preloadCritical } from '../core/preload';

const COUNT = ['٣', '٢', '١'];
/** what the visitor reads while the word forms, and from how much of it on; *…* is the part said in gold */
const LINES: [from: number, text: string][] = [
  [0, 'فيه حكايات *بتتسمع…*'],
  [0.32, 'وفيه حكايات *بتتشاف.*'],
  [0.66, 'ودي حكاية… *محدش سمعها.*'],
];
const ASK = 'جاهز *تشوفها؟*';
/** under each number: the lights go down */
const CUES = ['وطّي النور…', 'خد نفس…', 'وافتح عينيك.'];
/** seconds the wave needs to become the word when everything is already here */
const SHORTEST = 5.8;
const BEAT = 1000;
/** sixty fine marks, like a stopwatch */
const ticks = () =>
  Array.from({ length: 60 }, (_, i) => {
    const a = (i / 60) * Math.PI * 2;
    const at = (r: number) => `${(100 + Math.cos(a) * r).toFixed(2)} ${(100 + Math.sin(a) * r).toFixed(2)}`;
    return `M${at(92)}L${at(i % 5 ? 89.5 : 86)}`;
  }).join('');
/** a sentence as separate words, so they can arrive one after the other */
const words = (text: string) => {
  let gold = false;
  return text
    .split(' ')
    .map((w) => {
      if (w.startsWith('*')) gold = true;
      const html = `<span${gold ? ' class="is-gold"' : ''}>${w.replaceAll('*', '')}</span>`;
      if (w.endsWith('*')) gold = false;
      return html;
    })
    .join(' ');
};
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Scene 00 — not scroll-driven. While the film loads, a sound wave of light turns, from right to left, into the
 * word «حكاية»: how much of it can be read is how much has loaded. The same grains then count ٣ ٢ ١ and fall
 * into a flat line, silence, where the film begins.
 */
export function runLeader(): Promise<void> {
  const lenis = getLenis();
  lenis.stop();
  document.body.classList.add('is-locked');

  const el = document.createElement('div');
  el.className = 'leader';
  el.innerHTML = `
    <canvas class="ld-dust" aria-hidden="true"></canvas>
    <i class="ld-ring" aria-hidden="true"></i>
    <h1 class="ld-word">حكاية</h1>
    <div class="ld-below">
      <p class="ld-line" aria-live="polite"></p>
      <p class="ld-pct" role="progressbar" aria-label="تحميل الفيلم" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"></p>
      <form class="ld-gate" hidden novalidate>
        <input id="visitor-name" name="visitor-name" maxlength="24" autocomplete="given-name" placeholder="اسمك… عشان نهديك التترات" aria-label="اسمك (اختياري)" />
        <button type="submit" class="btn-gold leader__start">ابدأ الحكاية</button>
        <p class="ld-hint">الأحسن بالصوت · الفيلم بيمشي لوحده، أو بالسكرول</p>
      </form>
    </div>
    <button type="button" class="ld-sound">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path class="w" d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>
      <span>شغّل الصوت</span>
    </button>
    <div class="ld-count" aria-hidden="true">
      <svg viewBox="0 0 200 200">
        <path class="ld-count__ticks" d="${ticks()}"/>
        <circle class="ld-count__rail" cx="100" cy="100" r="98"/>
        <circle class="ld-count__hand" cx="100" cy="100" r="98" pathLength="1000"/>
      </svg>
      <b></b>
      <p class="ld-cue"></p>
    </div>
    <div class="ld-warn"><strong>تنبيه</strong><p>يحتوي هذا الفيلم على مشاهد صمت.</p></div>`;
  document.body.appendChild(el);

  const $ = <T extends Element = HTMLElement>(s: string) => el.querySelector(s) as T;
  const word = $('.ld-word');
  const gate = $<HTMLFormElement>('.ld-gate');
  const dust = isReduced() ? null : Dust.make($<HTMLCanvasElement>('.ld-dust'));
  el.classList.toggle('no-dust', !dust);

  let bed: Handle[] = [];
  let leaving = false;
  let stage: 'load' | 'ready' | 'count' = 'load';

  // turning the phone: the grains find the letters again
  const refit = () => {
    if (!dust) return;
    dust.fit();
    if (stage !== 'count') dust.word(word);
  };
  window.addEventListener('resize', refit);

  // ---- sound, as early as the browser allows it
  const soundBtn = $<HTMLButtonElement>('.ld-sound');
  let soundOn = false;
  const startSound = async (auto = false) => {
    if (soundOn || leaving) return;
    await unlock();
    if (leaving || soundOn || (auto && !audioRunning())) return;
    soundOn = true;
    soundBtn.classList.add('is-on');
    bed = [
      play(ASSETS.audio.scene.drone, 'lowDrone', { channel: 'ambience', loop: true, volume: 0.35 }),
      play(ASSETS.audio.scene.wallClock, null, { channel: 'ambience', loop: true, volume: 0.25 }),
    ];
  };
  const onFirstTap = () => void startSound();
  for (const ev of ['pointerdown', 'keydown', 'touchend'] as const) window.addEventListener(ev, onFirstTap, { once: true, passive: true });
  soundBtn.addEventListener('click', onFirstTap);

  // ---- one sentence at a time, word after word
  const line = $('.ld-line');
  let said = '';
  const say = (text: string) => {
    if (text === said) return;
    said = text;
    gsap.killTweensOf([line, ...line.children]);
    gsap.to(line, {
      opacity: 0,
      duration: line.textContent ? 0.25 : 0,
      onComplete: () => {
        line.innerHTML = words(text);
        gsap.set(line, { opacity: 1 });
        const still = isReduced();
        gsap.fromTo(line.children, { opacity: 0, y: still ? 0 : 12 }, { opacity: 1, y: 0, duration: 0.6, stagger: still ? 0 : 0.13, ease: 'power3.out' });
      },
    });
  };

  // ---- the loading itself
  const pct = $('.ld-pct');
  const showPct = (k: number) => {
    const v = Math.round(k * 100);
    if (pct.getAttribute('aria-valuenow') === String(v) && pct.innerHTML) return;
    pct.setAttribute('aria-valuenow', String(v));
    bed[0]?.setVolume(0.3 + 0.45 * k, 200); // the room's hum grows with the word
    pct.innerHTML = [...String(v)].map((d) => `<i>${'٠١٢٣٤٥٦٧٨٩'[+d]}</i>`).join('') + '<i>٪</i>';
  };
  const load = async () => {
    let target = 0;
    const files = preloadCritical((k) => (target = Math.max(target, k)), 7500).then(() => (target = 1));
    await fontsReady;
    dust?.word(word);
    el.classList.add('is-lit');
    void startSound(true);
    await new Promise<void>((done) => {
      let k = 0;
      let last = 0;
      let next = '';
      const tick = (now: number) => {
        // a frame's time can be older than this moment: the first one only starts the clock
        const dt = last ? Math.min(Math.max(now - last, 0), 60) / 1000 : 0;
        last = now;
        // it follows what has really arrived, but never faster than the eye enjoys
        k = Math.min(target, 1, k + Math.min((target - k) * 5, 1 / SHORTEST) * dt + (target >= 1 ? 0.02 * dt : 0));
        if (target >= 1 && k > 0.998) k = 1;
        showPct(k);
        el.style.setProperty('--k', k.toFixed(4));
        if (dust) {
          dust.k = k;
          dust.energy = 0.75 + 0.55 * Math.sin(Math.PI * Math.min(1, k * 1.15));
        }
        for (const [from, text] of LINES) if (k >= from) next = text;
        say(next);
        if (k >= 1) return done();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await files;
  };

  /** held breath, then the word lights up and its ring of light crosses the room */
  const reveal = async () => {
    stage = 'ready';
    gsap.to(pct, { opacity: 0, duration: 0.3 });
    await wait(isReduced() ? 0 : 420);
    if (soundOn) play(ASSETS.audio.scene.impact, 'titleHit', { volume: 0.65 });
    el.classList.add('is-ready');
    if (dust) {
      gsap.fromTo(dust, { ring: 0 }, { ring: Math.hypot(innerWidth, innerHeight) * 0.75, duration: 2.2, ease: 'power2.out', onComplete: () => void (dust.ring = -1) });
      gsap.to(dust, { alpha: 0, duration: 0.5, delay: 0.7 }); // the solid title has taken their place
    }
    say(ASK);
    await wait(isReduced() ? 0 : 520);
    pct.hidden = true;
    soundBtn.hidden = true;
    gate.hidden = false;
    gsap.fromTo(gate.children, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.7, stagger: 0.09, ease: 'power3.out', clearProps: 'transform' });
    if (matchMedia('(pointer: fine)').matches) $<HTMLButtonElement>('.leader__start').focus({ preventScroll: true });
    cast = dust?.prepare(COUNT, 'Reem Kufi', digit());
  };

  const digit = () => Math.min(innerWidth, innerHeight) * 0.52;
  let cast: Promise<void> | undefined;

  /** ٣ ٢ ١ — one second each: the grains pour from number to number, and set into a clean solid one */
  const countdown = async () => {
    await cast;
    stage = 'count';
    const num = $('.ld-count b');
    const hand = $<SVGCircleElement>('.ld-count__hand');
    const g = document.createElement('canvas').getContext('2d')!;
    num.style.fontSize = `${digit()}px`;
    g.font = `700 ${digit()}px "Reem Kufi"`;
    g.direction = 'rtl';
    g.textAlign = 'center';
    el.classList.add('is-counting');
    if (dust) dust.alpha = 1;
    const cue = $('.ld-cue');
    for (const [i, n] of COUNT.entries()) {
      play(ASSETS.audio.sfx.leaderTick, 'leaderTick', { volume: 0.75 });
      // the ink, not the line of text, sits in the exact middle of the dial
      const m = g.measureText(n);
      const x = (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2;
      const y = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent - m.fontBoundingBoxAscent + m.fontBoundingBoxDescent) / 2;
      gsap.killTweensOf(num);
      num.style.opacity = '0';
      num.textContent = n;
      num.style.translate = `${x}px ${y}px`;
      if (dust) {
        dust.sign(n, digit());
        dust.alpha = 1;
        gsap.to(dust, { k: 1, duration: 0.7, ease: 'power1.inOut' });
        gsap.to(dust, { alpha: 0, duration: 0.08, delay: 0.8 }); // only the clean number is left
      }
      gsap.to(num, { opacity: 1, duration: dust ? 0.16 : 0.2, delay: dust ? 0.64 : 0 });
      gsap.killTweensOf(cue);
      cue.innerHTML = words(CUES[i]);
      gsap.set(cue, { opacity: 1 });
      gsap.fromTo(cue.children, { opacity: 0, y: isReduced() ? 0 : 8 }, { opacity: 1, y: 0, duration: 0.3, stagger: 0.1, ease: 'power2.out' });
      gsap.to(cue, { opacity: 0, duration: 0.14, delay: BEAT / 1000 - 0.15 });
      gsap.fromTo(hand, { strokeDashoffset: 1000 }, { strokeDashoffset: 0, duration: BEAT / 1000, ease: 'none' });
      await wait(BEAT);
    }
    gsap.killTweensOf(num);
    num.style.opacity = '0';
    el.classList.remove('is-counting');
  };

  /** the wave the visitor saw at the start, with no sound in it */
  const silence = async () => {
    el.classList.add('is-silent');
    if (dust) {
      dust.flat();
      dust.alpha = 1;
      gsap.to(dust, { k: 1, duration: 1.1, ease: 'power2.out' });
      gsap.to(dust, { calm: 1, duration: 1.1 });
    }
    await wait(2600);
  };

  void load().then(reveal);

  return new Promise((resolve) => {
    gate.addEventListener(
      'submit',
      async (e) => {
        e.preventDefault();
        const name = $<HTMLInputElement>('#visitor-name').value.trim();
        setState({ visitorName: name ? name.slice(0, 24) : null });
        (document.activeElement as HTMLElement | null)?.blur();
        leaving = true;
        await unlock();
        const projector = play(ASSETS.audio.sfx.projector, 'projector', { loop: true, volume: 0.45 });
        bed.forEach((h) => h.stop(450));
        el.classList.add('is-leaving');
        if (dust) {
          gsap.killTweensOf(dust);
          Object.assign(dust, { alpha: 1, ring: -1 });
        }
        await wait(260);
        await countdown();
        projector.stop(350);
        await silence();
        if (dust) gsap.to(dust, { alpha: 0, duration: 0.6 });
        gsap.to(el, {
          opacity: 0,
          duration: 0.75,
          onComplete: () => {
            window.removeEventListener('resize', refit);
            dust?.destroy();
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
}
