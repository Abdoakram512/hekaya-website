import { letterbox, grain, film, ripple } from './film-ui';
import { play, unlock, type SynthId } from './audio';
import { caption } from './subtitles';
import { scrollToScene, pauseScroll } from './lenis';

/** `?test=film` — a small bench to fire every film effect on its own (for rehearsals and QA). */
export function initFilmBench(): void {
  const panel = document.createElement('aside');
  panel.className = 'film-bench';
  panel.setAttribute('aria-label', 'منصة تجربة المؤثرات');
  const btn = (label: string, fn: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', () => {
      void unlock();
      fn();
    });
    panel.appendChild(b);
  };
  const group = (t: string) => {
    const h = document.createElement('strong');
    h.textContent = t;
    panel.appendChild(h);
  };
  let lb = false;
  let gr = false;
  let sc = false;
  group('الصورة');
  btn('شرائط السينما', () => ((lb = !lb) ? letterbox.open() : letterbox.close()));
  btn('حبيبات الفيلم', () => grain.set((gr = !gr) ? 0.5 : 0.12));
  btn('خدوش الشريط', () => film.scratches((sc = !sc)));
  btn('ترجيع VHS', () => {
    document.body.classList.add('is-rewinding');
    setTimeout(() => document.body.classList.remove('is-rewinding'), 900);
  });
  btn('موجة صوت', () => ripple(innerWidth / 2, innerHeight / 2, 3));
  btn('إيقاف لحظة', () => void pauseScroll(1500));
  btn('ترجمة', () => caption('دي ترجمة تجريبية', 2400));
  group('الصوت');
  (['tick', 'alarm', 'titleHit', 'lowSwell', 'chime', 'pad', 'projector'] as SynthId[]).forEach((id) =>
    btn(id, () => play(null, id, { channel: 'sfx' })),
  );
  group('المشاهد');
  ['01', '02', '03', '04', '05', '06', '07', '08', '08b', '09'].forEach((id) => btn(id, () => scrollToScene(id)));
  document.body.appendChild(panel);
}
