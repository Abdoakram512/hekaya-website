import { gsap } from 'gsap';
import type { Scene } from '../core/scroll';
import { range } from '../core/scroll';
import { letterbox } from '../core/film-ui';
import { state } from '../core/state';

/** Temporary end card until Phases 6–8 are built. */
export function toBeContinued(): Scene {
  let box: HTMLElement;
  let stickers: HTMLElement;
  return {
    id: '06',
    title: 'يتبع',
    vh: 2,
    chapter: true,
    build(stage) {
      stage.classList.add('tbc');
      stage.innerHTML = `
        <div class="tbc-box">
          <p class="tbc-eyebrow">نهاية الجزء الأول</p>
          <h2>يتبع…</h2>
          <ul>
            <li>جوه النظارة وبرّها: لوحة الأخصائي</li>
            <li>مريم بعد التدريب</li>
            <li>مكتبة الـ١٥ موقف</li>
            <li>تترات النهاية بإشارات الأسماء</li>
          </ul>
          <p class="tbc-stickers"></p>
        </div>`;
      box = stage.querySelector('.tbc-box')!;
      stickers = stage.querySelector('.tbc-stickers')!;
    },
    enter() {
      letterbox.open(2.39);
      const n = state.collectedStickers.length;
      const name = state.visitorName;
      stickers.textContent = `${name ? `${name}، ` : ''}جمعت ${String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d])} ${n === 1 ? 'ملصق' : 'ملصقات'} لحد دلوقتي.`;
    },
    update(p) {
      gsap.set(box, { opacity: range(p, 0.1, 0.35), y: (1 - range(p, 0.1, 0.35)) * 20 });
    },
  };
}
