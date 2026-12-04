import '@fontsource/reem-kufi/700.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import './studio.css';
import { ASSETS, exists, url } from '../core/assets';
import { credits } from '../content/credits';

/**
 * Sign recording studio (record.html).
 * The film never draws or generates signs: every clip is a real Egyptian Sign Language recording.
 * This page makes recording them quick and consistent: a teleprompter with the exact line,
 * the narration audio to sign along with, a framing guide, a 3·2·1 countdown,
 * a fixed 3:4 output that matches the site's sign panel, and the exact file name and folder.
 */
interface Clip {
  path: string;
  group: string;
  title: string;
  /** what to sign (Arabic) */
  line: string;
  note?: string;
  audio?: string;
}

const NARR = {
  n03: 'كل يوم… في أماكن كتير… العالم بيتكلم. وفيه أطفال مش بيوصلهم الكلام.',
  n04: 'الإجابة كانت حكاية. حكاية يدخلها الطفل… ويعيشها.',
  n06: 'الأخصائي بيحكي، والطفل بيشوف. وبعدين يقلع النظارة… ويختار. وكل خطوة بتتسجّل… عشان كل طفل ليه حكايته.',
  n09: 'والحكاية دي… ليها أبطال.',
};

const CLIPS: Clip[] = [
  { path: ASSETS.signs.title, group: 'الراوي', title: 'العنوان', line: 'حكاية', note: 'إشارة اسم المشروع، ببطء وبوضوح. حوالي ٣ ثواني.' },
  { path: ASSETS.signs.n03, group: 'الراوي', title: 'المشكلة', line: NARR.n03, audio: ASSETS.audio.narration.n03, note: 'الفيديو بيمشي مع الاسكرول، فخلي الإشارة بنفس طول الصوت.' },
  { path: ASSETS.signs.n04, group: 'الراوي', title: 'النظارة', line: NARR.n04, audio: ASSETS.audio.narration.n04, note: 'بيمشي مع الاسكرول كمان.' },
  { path: ASSETS.signs.n06, group: 'الراوي', title: 'جوه وبره', line: NARR.n06, audio: ASSETS.audio.narration.n06 },
  { path: ASSETS.signs.n09, group: 'الراوي', title: 'الأبطال', line: NARR.n09, audio: ASSETS.audio.narration.n09 },
  { path: ASSETS.signs.bravo, group: 'الراوي', title: 'برافو', line: 'برافو!', note: 'بفرحة حقيقية، ٢–٣ ثواني.' },
  { path: ASSETS.signs.again, group: 'الراوي', title: 'تاني', line: 'تاني!', note: 'دعوة إن الزائر يتفرج تاني.' },
  { path: 'signs/words/help.webm', group: 'اختبار الإشارة', title: 'ساعدني', line: 'ساعدني', note: 'كلمة واحدة، تبدأ وتخلص والإيدين تحت.' },
  { path: 'signs/words/dont-understand.webm', group: 'اختبار الإشارة', title: 'مش فاهم', line: 'مش فاهم' },
  { path: 'signs/words/play.webm', group: 'اختبار الإشارة', title: 'عايز ألعب', line: 'عايز ألعب' },
  ...credits.students.map((s) => ({
    path: ASSETS.team.signName(s.slug),
    group: 'أسماء الفريق',
    title: s.name,
    line: s.name,
    note: 'اسم الإشارة بتاع الطالب نفسه (أو تهجئة الاسم بالأصابع لو مالوش اسم إشارة).',
  })),
];

const OUT_W = 720;
const OUT_H = 960;
const MIME = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) => MediaRecorder.isTypeSupported?.(m)) ?? 'video/webm';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};

const root = document.getElementById('studio')!;
root.innerHTML = `
  <header class="st-head">
    <h1>استوديو تسجيل الإشارات <span>حكاية</span></h1>
    <p>كل فيديو إشارة في الموقع لازم يكون تسجيل حقيقي بلغة الإشارة المصرية. اختار المقطع، اقرا الجملة، وسجّل.</p>
  </header>
  <main class="st-main">
    <aside class="st-list" aria-label="المقاطع المطلوبة"></aside>
    <section class="st-stage">
      <div class="st-prompter">
        <small class="st-group"></small>
        <h2 class="st-title"></h2>
        <p class="st-line"></p>
        <p class="st-note"></p>
      </div>
      <div class="st-cam">
        <video class="st-live" muted playsinline></video>
        <video class="st-take" playsinline controls hidden></video>
        <div class="st-guide" aria-hidden="true"><i class="st-guide__head"></i><i class="st-guide__body"></i></div>
        <div class="st-count" aria-live="assertive"></div>
        <div class="st-rec" hidden>تسجيل</div>
        <div class="st-off">اضغط «شغّل الكاميرا»</div>
      </div>
      <div class="st-controls">
        <button class="st-btn" data-a="cam">شغّل الكاميرا</button>
        <label class="st-check"><input type="checkbox" data-a="audio" checked /> شغّل التعليق الصوتي مع التسجيل</label>
        <button class="st-btn st-btn--rec" data-a="rec" disabled>سجّل</button>
        <button class="st-btn" data-a="stop" disabled>وقف</button>
        <button class="st-btn" data-a="redo" disabled>إعادة</button>
        <a class="st-btn st-btn--save" data-a="save" aria-disabled="true">نزّل الملف</a>
      </div>
      <p class="st-dest"></p>
    </section>
    <aside class="st-tips">
      <h3>قبل ما تسجّل</h3>
      <ul>
        <li>خلفية سادة لونها غامق ومختلف عن لون البشرة، زي أزرق غامق أو أخضر.</li>
        <li>نور قدامك ومتوزع، من غير ضل على الوش أو الإيدين.</li>
        <li>لبس سادة غامق، من غير نقوش ولا إكسسوارات بتلمع.</li>
        <li>الكادر من فوق الراس لحد الوسط، والكوعين جوه الإطار.</li>
        <li>الكاميرا في مستوى الصدر، وبص للعدسة مش للشاشة.</li>
        <li>تعبيرات الوش جزء من الإشارة، فخليها واضحة.</li>
        <li>ابدأ وخلّص والإيدين تحت، ثانية سكون في الأول والآخر.</li>
        <li>اتأكد من الإشارة مع شخص أصم أو مترجم معتمد قبل ما تعتمدها.</li>
      </ul>
      <p class="st-small">الملف بيطلع ٧٢٠×٩٦٠ (٣:٤) بنفس مقاس لوحة الراوي في الموقع. حطه في المسار المكتوب وهيظهر لوحده.</p>
    </aside>
  </main>`;

const list = root.querySelector<HTMLElement>('.st-list')!;
const live = root.querySelector<HTMLVideoElement>('.st-live')!;
const take = root.querySelector<HTMLVideoElement>('.st-take')!;
const countEl = root.querySelector<HTMLElement>('.st-count')!;
const recEl = root.querySelector<HTMLElement>('.st-rec')!;
const offEl = root.querySelector<HTMLElement>('.st-off')!;
const dest = root.querySelector<HTMLElement>('.st-dest')!;
const btn = (a: string) => root.querySelector<HTMLElement>(`[data-a="${a}"]`)!;

let current = CLIPS[0];
let stream: MediaStream | null = null;
let recorder: MediaRecorder | null = null;
let chunks: Blob[] = [];
let blobUrl = '';
let narration: HTMLAudioElement | null = null;
const canvas = el('canvas');
canvas.width = OUT_W;
canvas.height = OUT_H;
const ctx = canvas.getContext('2d')!;

// ---------------------------------------------------------------- list
let lastGroup = '';
CLIPS.forEach((c, i) => {
  if (c.group !== lastGroup) {
    list.appendChild(el('h4', 'st-list__group', c.group));
    lastGroup = c.group;
  }
  const b = el('button', 'st-item');
  b.type = 'button';
  b.dataset.i = String(i);
  b.innerHTML = `<span class="st-item__title"></span><span class="st-item__state">…</span>`;
  b.querySelector('.st-item__title')!.textContent = c.title;
  b.addEventListener('click', () => select(i));
  list.appendChild(b);
  void exists(c.path).then((ok) => {
    const s = b.querySelector<HTMLElement>('.st-item__state')!;
    s.textContent = ok ? 'موجود' : 'ناقص';
    b.classList.toggle('is-done', ok);
  });
});

function select(i: number) {
  current = CLIPS[i];
  list.querySelectorAll('.st-item').forEach((b) => b.classList.toggle('is-active', (b as HTMLElement).dataset.i === String(i)));
  root.querySelector('.st-group')!.textContent = current.group;
  root.querySelector('.st-title')!.textContent = current.title;
  root.querySelector('.st-line')!.textContent = current.line;
  root.querySelector('.st-note')!.textContent = current.note ?? '';
  const audioToggle = btn('audio').closest('label') as HTMLElement;
  audioToggle.hidden = !current.audio;
  const name = current.path.split('/').pop()!;
  dest.innerHTML = `اسم الملف: <code></code> · مكانه: <code></code>`;
  const codes = dest.querySelectorAll('code');
  codes[0].textContent = name;
  codes[1].textContent = `public/assets/${current.path}`;
  resetTake();
}

// ---------------------------------------------------------------- camera
async function startCamera() {
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1920 }, height: { ideal: 1080 }, facingMode: 'user' },
      audio: false,
    });
  } catch {
    offEl.textContent = 'مقدرناش نفتح الكاميرا. اسمح للمتصفح يستخدمها وجرّب تاني.';
    return;
  }
  live.srcObject = stream;
  await live.play();
  offEl.hidden = true;
  (btn('rec') as HTMLButtonElement).disabled = false;
  btn('cam').textContent = 'الكاميرا شغالة';
  (btn('cam') as HTMLButtonElement).disabled = true;
  requestAnimationFrame(draw);
}

/** Crops the camera to 3:4 (centre) into the canvas that gets recorded. Not mirrored: signs keep their real hand. */
function draw() {
  const vw = live.videoWidth;
  const vh = live.videoHeight;
  if (vw && vh) {
    const target = OUT_W / OUT_H;
    let sw = vw;
    let sh = vh;
    if (vw / vh > target) sw = vh * target;
    else sh = vw / target;
    ctx.drawImage(live, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, OUT_W, OUT_H);
  }
  requestAnimationFrame(draw);
}

// ---------------------------------------------------------------- recording
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function record() {
  if (!stream) return;
  resetTake();
  (btn('rec') as HTMLButtonElement).disabled = true;
  for (const n of ['٣', '٢', '١']) {
    countEl.textContent = n;
    countEl.classList.remove('is-pop');
    void countEl.offsetWidth;
    countEl.classList.add('is-pop');
    await wait(900);
  }
  countEl.textContent = '';
  chunks = [];
  recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: MIME, videoBitsPerSecond: 3_000_000 });
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  recorder.onstop = finish;
  recorder.start(250);
  recEl.hidden = false;
  (btn('stop') as HTMLButtonElement).disabled = false;
  const wantAudio = current.audio && (btn('audio') as HTMLInputElement).checked;
  if (wantAudio) {
    narration = new Audio(url(current.audio!));
    narration.onended = () => setTimeout(stop, 700);
    void narration.play().catch(() => undefined);
  }
}

function stop() {
  if (recorder?.state === 'recording') recorder.stop();
  narration?.pause();
  narration = null;
  recEl.hidden = true;
  (btn('stop') as HTMLButtonElement).disabled = true;
}

function finish() {
  const blob = new Blob(chunks, { type: 'video/webm' });
  if (blobUrl) URL.revokeObjectURL(blobUrl);
  blobUrl = URL.createObjectURL(blob);
  take.src = blobUrl;
  take.hidden = false;
  live.hidden = true;
  const save = btn('save') as HTMLAnchorElement;
  save.href = blobUrl;
  save.download = current.path.split('/').pop()!;
  save.setAttribute('aria-disabled', 'false');
  (btn('redo') as HTMLButtonElement).disabled = false;
  (btn('rec') as HTMLButtonElement).disabled = false;
  void take.play().catch(() => undefined);
}

function resetTake() {
  stop();
  take.hidden = true;
  take.removeAttribute('src');
  live.hidden = false;
  const save = btn('save') as HTMLAnchorElement;
  save.removeAttribute('href');
  save.setAttribute('aria-disabled', 'true');
  (btn('redo') as HTMLButtonElement).disabled = true;
  if (stream) (btn('rec') as HTMLButtonElement).disabled = false;
}

btn('cam').addEventListener('click', () => void startCamera());
btn('rec').addEventListener('click', () => void record());
btn('stop').addEventListener('click', stop);
btn('redo').addEventListener('click', () => void record());
document.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && stream && !(e.target instanceof HTMLInputElement)) {
    e.preventDefault();
    if (recorder?.state === 'recording') stop();
    else void record();
  }
});

select(0);
