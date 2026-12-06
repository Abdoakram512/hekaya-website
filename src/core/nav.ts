import { getLenis } from './lenis';
import { holdAutoPlay } from './autoplay';
import { setJumping } from './scroll';

/**
 * One-tap scene navigation: «previous / next scene» buttons beside the timeline, and the
 * keyboard (→ next, ← previous, matching the timeline's direction). A jump glides through the
 * cross-dissolve; if the film is playing itself, it simply carries on from the new scene.
 */
const ICON_PREV = '<svg viewBox="0 0 24 24"><path d="M6 5v14M19 5.5 9 12l10 6.5z"/></svg>';
const ICON_NEXT = '<svg viewBox="0 0 24 24"><path d="M18 5v14M5 5.5 15 12 5 18.5z"/></svg>';

const scenes = () => [...document.querySelectorAll<HTMLElement>('section[id^="scene-"]')];

function go(dir: 1 | -1): void {
  const lenis = getLenis();
  const y = lenis.scroll;
  const list = scenes();
  let target: HTMLElement | undefined;
  if (dir > 0) target = list.find((s) => s.offsetTop > y + 8);
  else {
    // inside a scene: back to its start; already at its start: the scene before
    const cur = [...list].reverse().find((s) => s.offsetTop <= y + 8);
    target = cur && y - cur.offsetTop > innerHeight * 0.6 ? cur : list[list.indexOf(cur!) - 1];
  }
  if (!target) return;
  const dist = Math.abs(target.offsetTop - y) / innerHeight;
  const duration = Math.min(2.4, 1.1 + dist * 0.12);
  holdAutoPlay(duration * 1000 + 300);
  setJumping(true);
  lenis.start();
  lenis.scrollTo(target.offsetTop, {
    duration,
    force: true,
    lock: true,
    easing: (t) => 1 - Math.pow(1 - t, 3),
    onComplete: () => setJumping(false),
  });
  window.setTimeout(() => setJumping(false), duration * 1000 + 200);
}

export function initNav(): void {
  const tl = document.querySelector('.timeline');
  if (!tl) return;
  const wrap = document.createElement('div');
  wrap.className = 'scene-nav';
  const mk = (cls: string, icon: string, label: string, dir: 1 | -1) => {
    const b = document.createElement('button');
    b.className = `scene-nav__btn ${cls}`;
    b.innerHTML = icon;
    b.setAttribute('aria-label', label);
    b.title = label;
    b.addEventListener('click', () => go(dir));
    return b;
  };
  wrap.append(mk('is-prev', ICON_PREV, 'المشهد اللي فات', -1), mk('is-next', ICON_NEXT, 'المشهد اللي بعده', 1));
  tl.prepend(wrap);
  window.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('input, textarea, [contenteditable]')) return;
    if (e.key === 'ArrowRight') go(1);
    else if (e.key === 'ArrowLeft') go(-1);
  });
}
