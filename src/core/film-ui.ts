import { gsap } from 'gsap';
import { tier } from './quality';
import { onVelocity, scrollToScene } from './lenis';
import { setMuted } from './audio';
import { frame } from './frame';
import { icon } from './icons';
import { setState, state } from './state';
import { toggleReducedMotion, isReduced } from './motion';

// ---------------------------------------------------------------- letterbox
const lb = { h: 0 };
export function initLetterbox(): void {
  ['top', 'bottom'].forEach((side) => {
    const d = document.createElement('div');
    d.className = `letterbox letterbox--${side}`;
    document.body.appendChild(d);
  });
}
export const letterbox = {
  /** ratio 2.39 = cinemascope bars on a 16:9-ish screen */
  open(ratio = 2.39, dur = 1.2) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // phones show the whole picture: no bars over it
    const target = frame.whole ? 0 : Math.max(0, (vh - vw / ratio) / 2);
    gsap.to(lb, {
      h: Math.min(target, vh * 0.16),
      duration: isReduced() ? 0 : dur,
      ease: 'power3.inOut',
      onUpdate: () => document.documentElement.style.setProperty('--letterbox', `${lb.h}px`),
    });
  },
  close(dur = 1) {
    gsap.to(lb, {
      h: 0,
      duration: isReduced() ? 0 : dur,
      ease: 'power3.inOut',
      onUpdate: () => document.documentElement.style.setProperty('--letterbox', `${lb.h}px`),
    });
  },
};

// ---------------------------------------------------------------- grain + vignette + scratches
let grainCanvas: HTMLCanvasElement;
let scratchesEl: HTMLElement;
export function initGrain(): void {
  const v = document.createElement('div');
  v.className = 'vignette';
  document.body.appendChild(v);

  grainCanvas = document.createElement('canvas');
  grainCanvas.className = 'grain';
  document.body.appendChild(grainCanvas);
  const g = grainCanvas.getContext('2d')!;
  const resize = () => {
    // 1/4 resolution, upscaled: cheaper and more filmic.
    grainCanvas.width = Math.ceil(window.innerWidth / 4);
    grainCanvas.height = Math.ceil(window.innerHeight / 4);
  };
  resize();
  window.addEventListener('resize', resize);
  // a few noise frames computed once and cycled: no per-frame allocation (cheap on phones)
  let frames: ImageData[] = [];
  const build = () => {
    const { width: w, height: h } = grainCanvas;
    frames = Array.from({ length: 6 }, () => {
      const img = g.createImageData(w, h);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        d[i] = d[i + 1] = d[i + 2] = (Math.random() * 255) | 0;
        d[i + 3] = 255;
      }
      return img;
    });
  };
  build();
  window.addEventListener('resize', build);
  let last = 0;
  let f = 0;
  const draw = (t: number) => {
    requestAnimationFrame(draw);
    const fps = tier === 0 ? 24 : tier === 1 ? 12 : 0; // film speed on desktop, half on phones, still at minimum
    if (isReduced() || !fps || document.hidden || t - last < 1000 / fps) return;
    last = t;
    if (frames[0]?.width !== grainCanvas.width) build();
    g.putImageData(frames[f++ % frames.length], 0, 0);
  };
  requestAnimationFrame(draw);

  scratchesEl = document.createElement('div');
  scratchesEl.className = 'scratches';
  for (let i = 0; i < 3; i++) {
    const s = document.createElement('i');
    s.style.left = `${15 + Math.random() * 70}%`;
    s.style.animationDelay = `${i * 0.3}s`;
    scratchesEl.appendChild(s);
  }
  document.body.appendChild(scratchesEl);
}
export const grain = {
  set(intensity: number) {
    // a light touch of grain: enough to feel like film, never enough to muddy the picture
    gsap.to(grainCanvas, { opacity: intensity * 0.45, duration: 0.6 });
  },
};
export const film = {
  scratches(on: boolean) {
    scratchesEl.classList.toggle('is-on', on && !isReduced());
  },
};

// ---------------------------------------------------------------- VHS rewind
export function initVhs(): void {
  const el = document.createElement('div');
  el.className = 'vhs';
  el.innerHTML = `<div class="vhs__label">${icon.rewind} REW</div>`;
  document.body.appendChild(el);
  let off: number | undefined;
  onVelocity((v) => {
    if (isReduced()) return;
    if (v < -1.5) {
      document.body.classList.add('is-rewinding');
      if (off) clearTimeout(off);
      off = window.setTimeout(() => document.body.classList.remove('is-rewinding'), 200);
    }
  });
}

// ---------------------------------------------------------------- timeline bar
import { TOTAL_RUNTIME } from './autoplay';
import { onStateChange, onStickerAdded } from './state';
import { play } from './audio';
import { ASSETS } from './assets';

const RUNTIME = TOTAL_RUNTIME;
let tl: {
  root: HTMLElement;
  fill: HTMLElement;
  head: HTMLElement;
  time: HTMLElement;
  track: HTMLElement;
  drawerBtn: HTMLButtonElement;
  drawer: HTMLElement;
};
const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function initTimeline(): void {
  const root = document.createElement('div');
  root.className = 'timeline';
  root.innerHTML = `
    <div class="timeline__time" aria-hidden="true">00:00 / ${fmt(RUNTIME)}</div>
    <div class="timeline__track" role="navigation" aria-label="فصول الفيلم">
      <div class="timeline__fill"></div>
      <div class="timeline__head"></div>
    </div>
    <button type="button" class="timeline__chapters-btn" aria-expanded="false" aria-label="قائمة الفصول">الفصول ${icon.menu}</button>
    <div class="timeline__drawer" hidden role="dialog" aria-label="فصول الفيلم"></div>`;
  document.body.appendChild(root);
  tl = {
    root,
    fill: root.querySelector('.timeline__fill')!,
    head: root.querySelector('.timeline__head')!,
    time: root.querySelector('.timeline__time')!,
    track: root.querySelector('.timeline__track')!,
    drawerBtn: root.querySelector('.timeline__chapters-btn')!,
    drawer: root.querySelector('.timeline__drawer')!,
  };
  const toggleDrawer = (open?: boolean) => {
    const next = open ?? tl.drawer.hidden;
    tl.drawer.hidden = !next;
    tl.drawerBtn.setAttribute('aria-expanded', String(next));
  };
  tl.drawerBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleDrawer();
  });
  window.addEventListener('pointerdown', (e) => {
    if (!tl.drawer.hidden && !(e.target as HTMLElement).closest('.timeline__drawer, .timeline__chapters-btn')) {
      toggleDrawer(false);
    }
  });
  // Keep active chapter pill & tick synced to real currentScene
  onStateChange(() => {
    const cur = state.currentScene;
    tl.track.querySelectorAll<HTMLElement>('.timeline__tick').forEach((b) => {
      const active = b.dataset.scene === cur;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-current', active ? 'step' : 'false');
    });
    tl.drawer.querySelectorAll<HTMLElement>('.timeline__chapter-item').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.scene === cur);
    });
  });
}
export const timeline = {
  show(on: boolean) {
    tl.root.classList.toggle('is-visible', on);
  },
  set(p: number) {
    const pct = `${Math.min(100, Math.max(0, p * 100))}%`;
    tl.fill.style.width = pct;
    tl.head.style.left = pct;
    tl.time.textContent = `${fmt(p * RUNTIME)} / ${fmt(RUNTIME)}`;
  },
  ticks(chapters: { id: string; title: string; at: number }[]) {
    tl.track.querySelectorAll('.timeline__tick').forEach((t) => t.remove());
    tl.drawer.innerHTML = '';
    chapters.forEach((c, idx) => {
      const b = document.createElement('button');
      b.className = 'timeline__tick';
      b.dataset.scene = c.id;
      b.style.left = `${c.at * 100}%`;
      b.setAttribute('aria-label', c.title);
      const label = document.createElement('span');
      label.textContent = c.title;
      b.appendChild(label);
      b.addEventListener('click', () => scrollToScene(c.id));
      tl.track.appendChild(b);

      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'timeline__chapter-item';
      item.dataset.scene = c.id;
      item.innerHTML = `<span class="timeline__chapter-num">${String(idx + 1).padStart(2, '0')}</span><b>${c.title}</b>`;
      item.addEventListener('click', () => {
        tl.drawer.hidden = true;
        tl.drawerBtn.setAttribute('aria-expanded', 'false');
        scrollToScene(c.id);
      });
      tl.drawer.appendChild(item);
    });
  },
};

// ---------------------------------------------------------------- chapter card (scroll-scrubbed)
export function chapterCardEl(text: string, parent: HTMLElement): HTMLElement {
  const el = document.createElement('div');
  el.className = 'chapter-inline';
  el.innerHTML = `<div class="chapter-card__text"></div>`;
  el.querySelector('.chapter-card__text')!.textContent = text;
  parent.appendChild(el);
  return el;
}

// ---------------------------------------------------------------- controls
const ICONS = {
  soundOn: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',
  motion: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M8 12h8"/></svg>',
};
export function initControls(): void {
  const wrap = document.createElement('div');
  wrap.className = 'controls';
  const sound = document.createElement('button');
  sound.className = 'ctrl';
  const motion = document.createElement('button');
  motion.className = 'ctrl';
  motion.innerHTML = ICONS.motion;
  const sync = () => {
    sound.innerHTML = state.soundOn ? ICONS.soundOn : ICONS.soundOff;
    sound.setAttribute('aria-label', state.soundOn ? 'كتم الصوت' : 'تشغيل الصوت');
    motion.setAttribute('aria-label', state.reducedMotion ? 'تشغيل الحركة الكاملة' : 'تقليل الحركة');
    motion.setAttribute('aria-pressed', String(state.reducedMotion));
  };
  sound.addEventListener('click', () => {
    setState({ soundOn: !state.soundOn });
    setMuted(!state.soundOn);
    sync();
  });
  motion.addEventListener('click', () => {
    toggleReducedMotion();
    sync();
  });
  sync();
  wrap.append(sound, motion);
  document.body.appendChild(wrap);
}

// ---------------------------------------------------------------- sticker collector toast
const STICKER_TOAST_NAMES: Record<string, string> = {
  'vr-adam': 'آدم بيلوّن',
  'vr-schedule': 'الجدول البصري',
  'vr-teacher': 'المعلمة والباب',
  'session-recorded': 'جلسة مسجّلة',
  'visual-alert': 'التنبيه البصري',
  'sign-1': 'إشارة: ساعدني',
  'sign-2': 'إشارة: مش فاهم',
  'sign-3': 'إشارة: عايز ألعب',
};
const toArNum = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);

export function initStickerToast(): void {
  const toast = document.createElement('div');
  toast.className = 'sticker-toast';
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  document.body.appendChild(toast);
  let hideTimer = 0;
  onStickerAdded((id, count) => {
    const label = STICKER_TOAST_NAMES[id] ?? id;
    toast.innerHTML = `<span class="sticker-toast__star" aria-hidden="true">${icon.star}</span><span>ملصق جديد: <b>${label}</b></span><em>${toArNum(count)} / ٨</em>`;
    toast.classList.add('is-on');
    play(ASSETS.audio.scene.stickerWood, 'chime', { volume: 0.65 });
    clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => toast.classList.remove('is-on'), 3200);
  });
}

// ---------------------------------------------------------------- ripples: sound you can see
export function initRipples(): void {
  window.addEventListener('pointerdown', (e) => ripple(e.clientX, e.clientY));
}
export function ripple(x: number, y: number, rings = 3, color?: string): void {
  if (isReduced()) rings = 1;
  for (let i = 0; i < rings; i++) {
    const r = document.createElement('div');
    r.className = 'ripple';
    r.style.left = `${x}px`;
    r.style.top = `${y}px`;
    if (color) r.style.borderColor = color;
    document.body.appendChild(r);
    gsap.fromTo(
      r,
      { scale: 1, opacity: 0.9 },
      { scale: 9, opacity: 0, duration: 1.1, delay: i * 0.16, ease: 'power2.out', onComplete: () => r.remove() },
    );
  }
}

// ---------------------------------------------------------------- corner clock
let clockEl: HTMLElement;
export function initClock(): void {
  clockEl = document.createElement('div');
  clockEl.className = 'clock';
  clockEl.setAttribute('aria-hidden', 'true');
  document.body.appendChild(clockEl);
}
export const clock = {
  show(on: boolean) {
    clockEl.classList.toggle('is-on', on);
  },
  /** returns true when the displayed second changed */
  set(seconds: number): boolean {
    const s = Math.floor(seconds);
    const txt = `10:42:<b>${String(s).padStart(2, '0')}</b>`;
    if (clockEl.innerHTML === txt) return false;
    clockEl.innerHTML = txt;
    return true;
  },
};
