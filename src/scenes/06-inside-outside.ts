import { gsap } from 'gsap';
import { Clip } from '../core/clip';
import type { Scene } from '../core/scroll';
import { range, isPassing } from '../core/scroll';
import { ASSETS, mediaVideo, stillOver } from '../core/assets';
import { signNarrator } from '../core/sign-narrator';
import { play, ScrubSound } from '../core/audio';
import { caption, narrate, paced, stopNarration } from '../core/subtitles';
import { letterbox, ripple } from '../core/film-ui';
import { getLenis } from '../core/lenis';
import { holdAutoPlay } from '../core/autoplay';
import { addSticker } from '../core/state';
import { cardCall, cardRepeat, cardWave, nourKitchen } from './art';

type Help = 'مستقل' | 'بتلميح' | 'بمساعدة';
const CARDS = [
  { id: 'wave', art: cardWave, text: 'أقف قدامها وألوّح', correct: true },
  { id: 'call', art: cardCall, text: 'أنادي عليها', correct: false },
  { id: 'repeat', art: cardRepeat, text: 'أكرّر الإشارة', correct: false },
];
const N06 = ['الأخصائي بيحكي، والطفل بيشوف.', 'وبعدين يقلع النظارة… ويختار.', 'وكل خطوة بتتسجّل… عشان كل طفل ليه حكايته.'];

// Scroll beats (fractions of the scene)
const B = { play: 0.06, pause: 0.25, takeOff: 0.4, choose: 0.46, autoPick: 0.7, putOn: 0.72, solution: 0.76, done: 0.88 };

export function insideOutside(): Scene {
  let section: HTMLElement;
  let headView: HTMLElement;
  let lensFrame: HTMLElement;
  let realRoom: HTMLElement;
  let svgRoot: HTMLElement;
  let still: HTMLImageElement | null = null;
  let stillSolution: HTMLImageElement | null = null;
  let video: HTMLVideoElement | null = null;
  const nourSound = new ScrubSound(ASSETS.audio.scene.nour, { volume: 0.9 });
  const solutionSound = new ScrubSound(ASSETS.audio.scene.nourSolution, { volume: 0.9 });
  const problemClip = new Clip(() => video, nourSound);
  const solutionClip = new Clip(() => solutionVideo, solutionSound);
  let solutionVideo: HTMLVideoElement | null = null;
  let status: HTMLElement;
  let btnPlay: HTMLButtonElement;
  let btnPause: HTMLButtonElement;
  let btnEnding: HTMLButtonElement;
  let chips: HTMLButtonElement[] = [];
  let progressFill: HTMLElement;
  let rows: Record<string, HTMLElement> = {};
  let signal: SVGPathElement;
  let cardsWrap: HTMLElement;
  let hint: HTMLElement;
  let tap: HTMLElement;
  let question: HTMLElement;

  let lastP = 0;
  let chosen: string | null = null;
  let help: Help | null = null;
  let narrated = false;

  /** Scroll to a beat — so pressing a tablet button really drives the film without autoplay fighting back. */
  const goTo = (beat: number) => {
    holdAutoPlay(6000);
    const top = section.offsetTop + (section.offsetHeight - innerHeight) * beat + 2;
    getLenis().scrollTo(top, { duration: 1.0, force: true });
  };

  const sendSignal = () => {
    gsap.fromTo(signal, { strokeDashoffset: 0, opacity: 1 }, { strokeDashoffset: -60, opacity: 0, duration: 1.1, ease: 'none' });
    play(ASSETS.audio.scene.uiSelect, 'click', { volume: 0.5 });
  };

  const fakeTap = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    tap.style.left = `${r.left + r.width / 2}px`;
    tap.style.top = `${r.top + r.height / 2}px`;
    gsap.fromTo(tap, { opacity: 1, scale: 0.4 }, { opacity: 0, scale: 1.6, duration: 0.7 });
  };

  const setHelp = (h: Help) => {
    help = h;
    chips.forEach((c) => c.setAttribute('aria-pressed', String(c.textContent === h)));
    rows.result.textContent = chosen === 'wave' || h ? 'فهم واختار' : '—';
    rows.help.textContent = h;
  };

  const choose = (id: string, el?: HTMLElement) => {
    if (chosen === 'wave') return;
    holdAutoPlay(5000);
    const card = CARDS.find((c) => c.id === id)!;
    if (!card.correct) {
      if (el) gsap.fromTo(el, { x: -8 }, { x: 0, duration: 0.5, ease: 'elastic.out(1,0.3)' });
      hint.textContent = id === 'call' ? 'ماما مش سامعاه… جرّب تاني' : 'ماما مش شايفاها… جرّب تاني';
      gsap.fromTo(hint, { opacity: 0 }, { opacity: 1, duration: 0.3 });
      if (!help) help = 'بتلميح';
      return;
    }
    chosen = 'wave';
    cardsWrap.querySelector(`[data-id="wave"]`)?.classList.add('is-right');
    if (el) {
      const r = el.getBoundingClientRect();
      ripple(r.left + r.width / 2, r.top + r.height / 2, 3);
    }
    play(ASSETS.audio.scene.stickerWood, 'chime', { volume: 0.7 });
    setHelp(help === 'بتلميح' ? 'بتلميح' : 'مستقل');
    hint.textContent = '';
    goTo(B.putOn + 0.04);
  };

  return {
    id: '06',
    title: 'جوه وبرّه',
    vh: 6.5,
    chapter: true,
    build(stage, sec) {
      section = sec;
      stage.classList.add('io');
      stage.innerHTML = `
        <div class="io-grid">
          <div class="io-half io-inside">
            <p class="io-label">جوه النظارة</p>
            <div class="io-view">
              <div class="io-scene">${nourKitchen}</div>
              <div class="io-lens" aria-hidden="true"></div>
              <div class="io-real" aria-hidden="true"></div>
              <div class="io-cards">
                <p class="io-q">أنهي صورة هتخلّي ماما تنتبه لنور؟</p>
                <div class="io-card-row">
                  ${CARDS.map((c) => `<button class="io-card" data-id="${c.id}">${c.art}<span>${c.text}</span></button>`).join('')}
                </div>
                <p class="io-hint" role="status"></p>
              </div>
            </div>
          </div>
          <svg class="io-signal" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
            <path d="M2 10 C 30 0, 70 20, 98 10" />
          </svg>
          <div class="io-half io-outside">
            <p class="io-label">برّه النظارة</p>
            <div class="tablet" data-tab="control">
              <div class="tablet__screen">
                <header class="dash-head">
                  <span class="dash-chip">ملف متابعة · طفل ٢٣١</span>
                  <span class="dash-chip dash-chip--level">المستوى الأول</span>
                </header>
                <div class="dash-tabs" role="tablist" aria-label="عرض لوحة الأخصائي">
                  <button type="button" class="dash-tab is-on" data-tab="control" role="tab" aria-selected="true">التحكم</button>
                  <button type="button" class="dash-tab" data-tab="track" role="tab" aria-selected="false">ملف المتابعة</button>
                </div>
                <p class="dash-situation">٠١ — ماما مش باصة ليّ</p>
                <div class="dash-panel dash-panel--control">
                  <div class="dash-buttons">
                    <button class="dash-btn dash-btn--play">▶ تشغيل المشهد</button>
                    <button class="dash-btn dash-btn--pause">⏸ إيقاف</button>
                    <button class="dash-btn dash-btn--ending" disabled>اختيار النهاية</button>
                  </div>
                  <p class="dash-status" aria-live="polite">جاهز</p>
                </div>
                <div class="dash-panel dash-panel--track">
                  <p class="dash-sub">استجابة الطفل</p>
                  <div class="dash-chips">
                    <button class="dash-pill">مستقل</button><button class="dash-pill">بتلميح</button><button class="dash-pill">بمساعدة</button>
                  </div>
                  <div class="dash-card">
                    <div><span>الموقف الحالي</span><b data-row="scene">—</b></div>
                    <div><span>نتيجة التفاعل</span><b data-row="result">—</b></div>
                    <div><span>المساعدة</span><b data-row="help">—</b></div>
                    <div><span>التقدّم</span><i class="dash-bar"><i></i></i></div>
                  </div>
                </div>
              </div>
            </div>
            <p class="io-foot">تصوّر توضيحي — التطبيق الفعلي يُعرض في المناقشة</p>
          </div>
        </div>
        <div class="io-tap" aria-hidden="true"></div>`;

      headView = stage.querySelector('.io-view')!;
      svgRoot = stage.querySelector('.io-scene')!;
      lensFrame = stage.querySelector('.io-lens')!;
      realRoom = stage.querySelector('.io-real')!;
      status = stage.querySelector('.dash-status')!;
      btnPlay = stage.querySelector('.dash-btn--play')!;
      btnPause = stage.querySelector('.dash-btn--pause')!;
      btnEnding = stage.querySelector('.dash-btn--ending')!;
      chips = [...stage.querySelectorAll<HTMLButtonElement>('.dash-pill')];
      progressFill = stage.querySelector('.dash-bar i')!;
      stage.querySelectorAll<HTMLElement>('[data-row]').forEach((el) => (rows[el.dataset.row!] = el));
      signal = stage.querySelector('.io-signal path')!;
      cardsWrap = stage.querySelector('.io-cards')!;
      hint = stage.querySelector('.io-hint')!;
      tap = stage.querySelector('.io-tap')!;
      question = stage.querySelector('.io-q')!;

      const tabletEl = stage.querySelector<HTMLElement>('.tablet')!;
      const tabs = [...stage.querySelectorAll<HTMLButtonElement>('.dash-tab')];
      tabs.forEach((tab) =>
        tab.addEventListener('click', () => {
          const target = tab.dataset.tab!;
          tabletEl.dataset.tab = target;
          tabs.forEach((t) => {
            const on = t.dataset.tab === target;
            t.classList.toggle('is-on', on);
            t.setAttribute('aria-selected', String(on));
          });
        }),
      );

      btnPlay.addEventListener('click', () => {
        sendSignal();
        goTo(B.play + 0.02);
      });
      btnPause.addEventListener('click', () => {
        sendSignal();
        goTo(B.pause + 0.02);
      });
      btnEnding.addEventListener('click', () => {
        sendSignal();
        goTo(B.choose + 0.04);
      });
      chips.forEach((c) =>
        c.addEventListener('click', () => {
          holdAutoPlay(4000);
          sendSignal();
          setHelp(c.textContent as Help);
        }),
      );
      cardsWrap.querySelectorAll<HTMLButtonElement>('.io-card').forEach((b) =>
        b.addEventListener('click', () => choose(b.dataset.id!, b)),
      );

      void stillOver(ASSETS.stills.nour, svgRoot, 'io-still').then((i) => (still = i));
      void stillOver(ASSETS.stills.nourSolution, svgRoot, 'io-still').then((i) => (stillSolution = i));
      void mediaVideo(ASSETS.scenario.nour, svgRoot, 'io-video').then((v) => (video = v));
      void mediaVideo(ASSETS.scenario.nourSolution, svgRoot, 'io-video').then((v) => (solutionVideo = v));
    },
    enter() {
      letterbox.close(0.8);
      nourSound.warm();
      solutionSound.warm();
    },
    leave() {
      nourSound.stop();
      solutionSound.stop();
      stopNarration();
      signNarrator.hide();
      narrated = false;
    },
    update(p) {
      const crossed = (at: number) => lastP < at && p >= at;
      const crossedBack = (at: number) => lastP >= at && p < at;

      // ---- remote commands, auto-pressed by scroll for passive visitors
      if (crossed(B.play)) {
        fakeTap(btnPlay);
        sendSignal();
      }
      if (crossed(B.pause)) {
        fakeTap(btnPause);
        sendSignal();
        caption('الأخصائي بيوقف المشهد…', 2600);
      }
      if (crossed(B.choose)) {
        fakeTap(btnEnding);
        sendSignal();
      }
      if (crossed(B.autoPick) && chosen !== 'wave' && !isPassing()) {
        help = 'بتلميح';
        choose('wave', cardsWrap.querySelector('[data-id="wave"]') as HTMLElement);
      }
      if (crossedBack(B.choose)) {
        chosen = null;
        help = null;
        cardsWrap.querySelectorAll('.io-card').forEach((c) => c.classList.remove('is-right'));
        chips.forEach((c) => c.setAttribute('aria-pressed', 'false'));
        rows.result.textContent = rows.help.textContent = '—';
      }

      const playing = p >= B.play && p < B.pause;
      const paused = p >= B.pause && p < B.takeOff;
      const offHead = p >= B.takeOff && p < B.putOn;
      const solution = p >= B.solution;
      status.textContent = solution ? 'مشهد الحل شغّال' : offHead ? 'النظارة برّه · اختيار بالكروت' : paused ? 'المشهد متوقف' : playing ? 'المشهد شغّال' : 'جاهز';
      btnEnding.disabled = p < B.pause;
      rows.scene.textContent = p >= B.play ? 'ماما مش باصة ليّ' : '—';
      progressFill.style.width = `${Math.round(range(p, B.play, B.done) * 100)}%`;

      // ---- inside the headset: problem scene, then solution
      const mumFront = svgRoot.querySelector('#mum-front');
      const mumBack = svgRoot.querySelector('#mum-back');
      const nour = svgRoot.querySelector('#nour');
      const walk = range(p, B.solution, B.solution + 0.08);
      const problemK = range(p, B.play, B.pause);
      nour?.setAttribute('transform', `translate(${420 + problemK * 120 + walk * 480} ${520 - walk * 40})`);
      mumFront?.setAttribute('opacity', walk > 0.85 ? '1' : '0');
      mumBack?.setAttribute('opacity', walk > 0.85 ? '0' : '1');
      if (crossed(B.solution + 0.07)) {
        const r = headView.getBoundingClientRect();
        ripple(r.left + r.width * 0.72, r.top + r.height * 0.4, 3);
        caption('ماما لفّت… وشافت الرسمة!', 2800);
        addSticker('session-recorded');
      }
      problemClip.update(problemK, !solution && p >= B.play && p < B.pause);
      solutionClip.update(range(p, B.solution, B.done), solution && p < B.done);
      if (video) video.style.opacity = solution ? '0' : '1';
      // inside the headset you hear the scene; outside (headset off) it falls away
      if (solutionVideo) solutionVideo.style.opacity = solution ? '1' : '0';
      if (still) still.style.opacity = solution && stillSolution ? '0' : '1';
      if (stillSolution) stillSolution.style.opacity = solution ? '1' : '0';
      svgRoot.style.filter = paused ? 'grayscale(0.6) brightness(0.8)' : 'none';

      // ---- take the headset off (lens closes, real room + cards) and put it back on
      const off = range(p, B.takeOff, B.takeOff + 0.05) * (1 - range(p, B.putOn, B.putOn + 0.04));
      gsap.set(lensFrame, { '--open': `${(1 - off) * 100}%` });
      gsap.set(realRoom, { opacity: off });
      gsap.set(cardsWrap, { opacity: range(p, B.choose - 0.01, B.choose + 0.02) * (1 - range(p, B.putOn, B.putOn + 0.03)), pointerEvents: offHead ? 'auto' : 'none' });
      gsap.set(question, { y: (1 - range(p, B.choose, B.choose + 0.03)) * 10 });

      // ---- narration at the end
      if (p >= B.done && !narrated) {
        narrated = true;
        void narrate(ASSETS.audio.narration.n06, ASSETS.subtitles.n06, paced(N06, 0.2));
        void signNarrator.play(ASSETS.signs.n06);
      }
      if (p < B.done && narrated) {
        narrated = false;
        stopNarration();
        signNarrator.hide();
      }
      lastP = p;
    },
  };
}
