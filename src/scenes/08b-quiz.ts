import { gsap } from 'gsap';
import type { Scene } from '../core/scroll';
import { range } from '../core/scroll';
import { ASSETS, exists, setVideoSrc, url } from '../core/assets';
import { play } from '../core/audio';
import { letterbox, ripple } from '../core/film-ui';
import { holdAutoPlay } from '../core/autoplay';
import { addSticker, onStateChange, state } from '../core/state';
import { quiz } from '../content/situations';
import { icon } from '../core/icons';

const ar = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);
const OPTIONS = ['a', 'b', 'c'] as const;

const STICKER_META: Record<string, { label: string; icon: string }> = {
  'vr-adam': { label: 'آدم بيلوّن', icon: icon.crayon },
  'vr-schedule': { label: 'الجدول البصري', icon: icon.schedule },
  'vr-teacher': { label: 'المعلمة والباب', icon: icon.door },
  'session-recorded': { label: 'جلسة مسجّلة', icon: icon.chart },
  'visual-alert': { label: 'التنبيه البصري', icon: icon.alarm },
  'sign-1': { label: 'تحدّي: المساعدة', icon: icon.hand },
  'sign-2': { label: 'تحدّي: الفهم', icon: icon.bulb },
  'sign-3': { label: 'تحدّي: اللعب', icon: icon.blocks },
};

/**
 * Fallback Visual Situations Quiz used automatically until real ESL sign clips
 * (`public/assets/signs/words/*.webm`) are recorded by a Deaf signer / certified interpreter.
 * Uses authentic storyboard stills from the film — never AI-faked signs!
 */
const VISUAL_QUIZ = [
  {
    prompt: 'ماما مشغولة ومش شايفة نور… أيه التصرف الصح؟',
    correct: 'a',
    options: [
      { o: 'a', label: 'تقف قدامها وتلوّح', img: ASSETS.library.storyboard(1, 3) },
      { o: 'b', label: 'تنادي من وراها', img: ASSETS.library.storyboard(1, 2) },
      { o: 'c', label: 'تفضل مستنيّة بصمت', img: ASSETS.library.storyboard(1, 1) },
    ],
  },
  {
    prompt: 'الجرس رن ومريم ما سمعتش… إيه اللي ينبّهها في الفصل؟',
    correct: 'b',
    options: [
      { o: 'a', label: 'تستنّى حد يكلمها', img: ASSETS.library.storyboard(15, 1) },
      { o: 'b', label: 'الضوء وعلامة الخروج', img: ASSETS.library.storyboard(15, 2) },
      { o: 'c', label: 'تكمّل لعب لوحدها', img: ASSETS.library.storyboard(2, 1) },
    ],
  },
  {
    prompt: 'يوسف عايز يلعب مع صاحبه اللي مش عارف لغة الإشارة… يعمل إيه؟',
    correct: 'c',
    options: [
      { o: 'a', label: 'يمشي ويسيبه', img: ASSETS.library.storyboard(6, 2) },
      { o: 'b', label: 'يكرّر نفس الإشارة بسرعة', img: ASSETS.library.storyboard(6, 1) },
      { o: 'c', label: 'يرسم ويشاور على المكعبات', img: ASSETS.library.storyboard(6, 3) },
    ],
  },
] as const;

export function signQuiz(): Scene {
  let box: HTMLElement;
  let heading: HTMLElement;
  let lead: HTMLElement;
  let deck: HTMLElement;
  let dotsWrap: HTMLElement;
  let result: HTMLElement;
  let shelf: HTMLElement;
  let shelfCount: HTMLElement;
  let activeStep = 0; // 0..2 = questions, 3 = stickers showcase
  const answered = new Set<number>();
  let right = 0;
  let hasRealSigns = false;

  const setStep = (idx: number) => {
    activeStep = Math.max(0, Math.min(3, idx));
    deck.querySelectorAll<HTMLElement>('.qz-slide').forEach((s, i) => {
      s.classList.toggle('is-active', i === activeStep);
      s.hidden = i !== activeStep;
    });
    dotsWrap.querySelectorAll<HTMLButtonElement>('.qz-step-btn').forEach((b, i) => {
      const on = i === activeStep;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-current', on ? 'step' : 'false');
    });
  };

  const renderShelf = () => {
    shelf.innerHTML = '';
    shelfCount.textContent = `${ar(state.collectedStickers.length)} / ٨`;
    if (!state.collectedStickers.length) {
      shelf.innerHTML = '<p class="shelf__empty">لسه ما جمعتش ملصقات… جاوب الأسئلة أو ارجع جوه الواقع الافتراضي ودوّر.</p>';
      return;
    }
    state.collectedStickers.forEach((id, i) => {
      const meta = STICKER_META[id] ?? { label: id, icon: icon.star };
      const s = document.createElement('span');
      s.className = 'sticker';
      s.style.setProperty('--r', `${((i * 37) % 10) - 5}deg`);
      s.innerHTML = `<i class="sticker__ico" aria-hidden="true">${meta.icon}</i><span>${meta.label}</span>`;
      shelf.appendChild(s);
    });
  };

  return {
    id: '08b',
    title: 'تحدّي الملاحظة',
    vh: 2.8,
    chapter: true,
    build(stage) {
      // Pinned 100svh single-screen interactive deck — ZERO clipping, ZERO .controls overlap, ZERO Scene 09 bleed!
      stage.classList.add('qz');
      stage.innerHTML = `
        <div class="qz-box">
          <header class="qz-head">
            <div>
              <h2>اختبر ملاحظتك البصرية</h2>
              <p class="qz-lead">اختار الصورة الصح في كل موقف عشان تكمّل ملصقاتك.</p>
            </div>
            <div class="qz-steps" role="tablist" aria-label="خطوات الاختبار">
              <button type="button" class="qz-step-btn is-active" data-step="0">١</button>
              <button type="button" class="qz-step-btn" data-step="1">٢</button>
              <button type="button" class="qz-step-btn" data-step="2">٣</button>
              <button type="button" class="qz-step-btn qz-step-btn--shelf" data-step="3">ملصقاتك</button>
            </div>
          </header>
          <div class="qz-deck">
            ${VISUAL_QUIZ.map(
              (vq, qi) => `
              <div class="qz-slide qz-q ${qi === 0 ? 'is-active' : ''}" data-q="${qi + 1}" ${qi === 0 ? '' : 'hidden'}>
                <p class="qz-word"><span class="qz-n">${ar(qi + 1)}</span><span class="qz-prompt">${vq.prompt}</span></p>
                <div class="qz-opts">
                  ${vq.options
                    .map(
                      (opt) => `
                    <button type="button" class="qz-opt" data-o="${opt.o}" aria-label="${opt.label}">
                      <video muted loop playsinline preload="none" aria-hidden="true"></video>
                      <img class="qz-img" src="${url(opt.img)}" alt="" loading="lazy" decoding="async" />
                      <span class="qz-cap">${opt.label}</span>
                    </button>`,
                    )
                    .join('')}
                </div>
                <p class="qz-feedback" role="status"></p>
              </div>`,
            ).join('')}
            <div class="qz-slide qz-shelf-slide" hidden>
              <div class="shelf">
                <div class="shelf__head">
                  <p class="shelf__title">لوحة ملصقاتك من الحكاية</p>
                  <span class="shelf__count">٠ / ٨</span>
                </div>
                <div class="shelf__row"></div>
                <p class="qz-result"></p>
              </div>
            </div>
          </div>
        </div>`;

      box = stage.querySelector('.qz-box')!;
      heading = stage.querySelector('.qz-head h2')!;
      lead = stage.querySelector('.qz-lead')!;
      deck = stage.querySelector('.qz-deck')!;
      dotsWrap = stage.querySelector('.qz-steps')!;
      result = stage.querySelector('.qz-result')!;
      shelf = stage.querySelector('.shelf__row')!;
      shelfCount = stage.querySelector('.shelf__count')!;

      dotsWrap.querySelectorAll<HTMLButtonElement>('.qz-step-btn').forEach((b) =>
        b.addEventListener('click', () => {
          holdAutoPlay(6000);
          setStep(Number(b.dataset.step));
        }),
      );

      // Automatically upgrade to real ESL Sign Video Quiz the moment real recorded clips are placed in public/assets/signs/words/
      void exists(ASSETS.quiz.sign(1, 'a')).then((ok) => {
        if (!ok) return;
        hasRealSigns = true;
        heading.textContent = 'فاكر الإشارات؟';
        lead.textContent = 'اختار الفيديو اللي فيه الإشارة الصح بلغة الإشارة المصرية.';
        stage.querySelectorAll<HTMLElement>('.qz-q').forEach((qEl) => {
          const qn = Number(qEl.dataset.q);
          qEl.querySelector('.qz-prompt')!.textContent = `«${quiz[qn - 1].word}»`;
          qEl.querySelectorAll<HTMLButtonElement>('.qz-opt').forEach((btn, oi) => {
            const o = OPTIONS[oi];
            const v = btn.querySelector('video')!;
            void setVideoSrc(v, ASSETS.quiz.sign(qn, o));
            btn.classList.add('has-video');
            void v.play().catch(() => undefined);
          });
        });
      });

      stage.querySelectorAll<HTMLElement>('.qz-q').forEach((qEl) => {
        const qn = Number(qEl.dataset.q);
        const correctOpt = quiz[qn - 1].correct;
        qEl.querySelectorAll<HTMLButtonElement>('.qz-opt').forEach((btn) => {
          const o = btn.dataset.o!;
          btn.addEventListener('click', () => {
            holdAutoPlay(6000);
            if (answered.has(qn)) return;
            answered.add(qn);
            dotsWrap.querySelector(`[data-step="${qn - 1}"]`)?.classList.add('is-done');
            const fb = qEl.querySelector('.qz-feedback')!;
            const correctBtn = qEl.querySelector<HTMLElement>(`[data-o="${correctOpt}"]`)!;
            correctBtn.classList.add('is-right');
            if (o === correctOpt) {
              right++;
              fb.textContent = 'برافو عليك! إجابة صح.';
              addSticker(`sign-${qn}`);
              const r = btn.getBoundingClientRect();
              ripple(r.left + r.width / 2, r.top + r.height / 2, 3);
            } else {
              btn.classList.add('is-other');
              fb.textContent = hasRealSigns
                ? `الإشارة الصح هي دي — «${quiz[qn - 1].word}».`
                : `التصرف البصري الصح هو اللي متعلّم بالدهبي.`;
              play(ASSETS.audio.scene.uiSelect, 'click', { volume: 0.45 });
            }
            if (answered.size === quiz.length) {
              result.textContent = hasRealSigns
                ? `اتعلّمت ${ar(quiz.length)} إشارات بلغة الإشارة المصرية${right === quiz.length ? '، وجاوبت كله صح!' : '.'}`
                : `خلصت التحدّي البصري (${ar(right)} من ${ar(quiz.length)}) — شوف ملصقاتك!`;
            }
            // Smoothly advance to the next card or the stickers board after a quick beat
            window.setTimeout(() => {
              if (activeStep === qn - 1) setStep(qn);
            }, 1350);
          });
        });
      });

      renderShelf();
      onStateChange(renderShelf);
    },
    enter() {
      letterbox.close(0.6);
      renderShelf();
    },
    update(p) {
      gsap.set(box, { opacity: range(p, 0.02, 0.12), y: (1 - range(p, 0.02, 0.12)) * 18 });
    },
  };
}
