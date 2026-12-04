import { gsap } from 'gsap';
import type { Scene } from '../core/scroll';
import { range } from '../core/scroll';
import { ASSETS, exists, setVideoSrc } from '../core/assets';
import { play } from '../core/audio';
import { letterbox, ripple } from '../core/film-ui';
import { addSticker, onStateChange, state } from '../core/state';
import { quiz } from '../content/situations';

const ar = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);
const OPTIONS = ['a', 'b', 'c'] as const;
const STICKER_LABELS: Record<string, string> = {
  'vr-adam': 'آدم',
  'vr-schedule': 'الجدول البصري',
  'vr-teacher': 'المعلمة',
  'session-recorded': 'جلسة مسجّلة',
  'visual-alert': 'التنبيه البصري',
  'sign-1': 'إشارة: ساعدني',
  'sign-2': 'إشارة: مش فاهم',
  'sign-3': 'إشارة: عايز ألعب',
};

export function signQuiz(): Scene {
  let box: HTMLElement;
  let result: HTMLElement;
  let shelf: HTMLElement;
  const answered = new Set<number>();
  let right = 0;

  const renderShelf = () => {
    shelf.innerHTML = '';
    if (!state.collectedStickers.length) {
      shelf.innerHTML = '<p class="shelf__empty">لسه ما جمعتش ملصقات… ارجع جوه الواقع الافتراضي ودوّر.</p>';
      return;
    }
    state.collectedStickers.forEach((id, i) => {
      const s = document.createElement('span');
      s.className = 'sticker';
      s.style.setProperty('--r', `${((i * 37) % 14) - 7}deg`);
      s.textContent = STICKER_LABELS[id] ?? id;
      shelf.appendChild(s);
    });
  };

  return {
    id: '08b',
    title: 'فاكر الإشارات؟',
    vh: 3.2,
    chapter: true,
    build(stage, section) {
      // The quiz is normal-flow content (it can be taller than the screen), not a pinned stage.
      section.style.height = 'auto';
      stage.classList.add('qz');
      stage.innerHTML = `
        <div class="qz-box">
          <h2>فاكر الإشارات؟</h2>
          <p class="qz-lead">اختار الفيديو اللي فيه الإشارة الصح.</p>
          ${quiz
            .map(
              (q, qi) => `
            <div class="qz-q" data-q="${qi + 1}">
              <p class="qz-word"><span class="qz-n">${ar(qi + 1)}</span>«${q.word}»</p>
              <div class="qz-opts">
                ${OPTIONS.map(
                  (o) => `
                  <button class="qz-opt" data-o="${o}" aria-label="اختيار ${o.toUpperCase()}">
                    <video muted loop playsinline preload="none" aria-hidden="true"></video>
                    <span class="qz-ph">فيديو إشارة<small>q${qi + 1}-${o}.webm</small></span>
                  </button>`,
                ).join('')}
              </div>
              <p class="qz-feedback" role="status"></p>
            </div>`,
            )
            .join('')}
          <p class="qz-result"></p>
          <div class="shelf"><p class="shelf__title">ملصقاتك</p><div class="shelf__row"></div></div>
        </div>`;
      box = stage.querySelector('.qz-box')!;
      result = stage.querySelector('.qz-result')!;
      shelf = stage.querySelector('.shelf__row')!;

      stage.querySelectorAll<HTMLElement>('.qz-q').forEach((qEl) => {
        const qn = Number(qEl.dataset.q);
        const q = quiz[qn - 1];
        qEl.querySelectorAll<HTMLButtonElement>('.qz-opt').forEach(async (btn) => {
          const o = btn.dataset.o!;
          const path = ASSETS.quiz.sign(qn, o);
          if (await exists(path)) {
            const v = btn.querySelector('video')!;
            void setVideoSrc(v, path);
            btn.classList.add('has-video');
            void v.play().catch(() => undefined);
          }
          btn.addEventListener('click', () => {
            if (answered.has(qn)) return;
            answered.add(qn);
            const fb = qEl.querySelector('.qz-feedback')!;
            const correctBtn = qEl.querySelector<HTMLElement>(`[data-o="${q.correct}"]`)!;
            correctBtn.classList.add('is-right');
            if (o === q.correct) {
              right++;
              fb.textContent = 'برافو!';
              addSticker(`sign-${qn}`);
              play(null, 'chime', { volume: 0.6 });
              const r = btn.getBoundingClientRect();
              ripple(r.left + r.width / 2, r.top + r.height / 2, 3);
            } else {
              // no score shaming: show the right one and move on
              btn.classList.add('is-other');
              fb.textContent = `الإشارة الصح هي دي — «${q.word}».`;
              const v = correctBtn.querySelector('video');
              if (v?.src) {
                v.currentTime = 0;
                void v.play();
              }
            }
            if (answered.size === quiz.length) {
              result.textContent = `اتعلّمت ${ar(quiz.length)} إشارات بلغة الإشارة المصرية${right === quiz.length ? '، وجاوبت كله صح.' : '.'}`;
            }
          });
        });
      });
      renderShelf();
      onStateChange(renderShelf);
    },
    enter() {
      letterbox.close(0.8);
      renderShelf();
    },
    update(p) {
      gsap.set(box, { opacity: range(p, 0.02, 0.12), y: (1 - range(p, 0.02, 0.12)) * 20 });
    },
  };
}
