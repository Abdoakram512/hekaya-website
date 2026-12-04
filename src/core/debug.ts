import { getVelocity } from './lenis';
import { state } from './state';

/** Dev-only panel (press D): scene, scroll %, Lenis velocity, FPS. */
export function initDebug(): void {
  if (!import.meta.env.DEV && !location.search.includes('debug')) return;
  const el = document.createElement('div');
  el.className = 'debug';
  document.body.appendChild(el);
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'd' && !(e.target instanceof HTMLInputElement)) el.classList.toggle('is-on');
  });
  let frames = 0;
  let fps = 0;
  let last = performance.now();
  const loop = (t: number) => {
    frames++;
    if (t - last > 500) {
      fps = Math.round((frames * 1000) / (t - last));
      frames = 0;
      last = t;
    }
    if (el.classList.contains('is-on')) {
      const max = document.documentElement.scrollHeight - innerHeight;
      el.textContent = [
        `scene    ${state.currentScene}`,
        `scroll   ${((scrollY / max) * 100).toFixed(1)}%`,
        `velocity ${getVelocity().toFixed(2)}`,
        `fps      ${fps}`,
        `stickers ${state.collectedStickers.length}`,
      ].join('\n');
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
