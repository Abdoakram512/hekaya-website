import { isPassing } from './scroll';
import { gsap } from 'gsap';
import { exists, setVideoSrc, showPlaceholders } from './assets';

/**
 * Picture-in-picture panel for the REAL sign-language narrator.
 * Gestures are never drawn or faked in code: when a clip is not yet recorded,
 * the placeholder card only appears in ?dev mode so visitors never see broken dev boxes.
 */
let panel: HTMLElement;
let video: HTMLVideoElement;
let ph: HTMLElement;
let scrub = false;
let currentClip = '';

export function initSignNarrator(): void {
  panel = document.createElement('div');
  panel.className = 'sign-narrator';
  panel.setAttribute('aria-label', 'الراوي بلغة الإشارة');
  panel.innerHTML = `
    <video muted playsinline preload="auto" aria-hidden="true"></video>
    <div class="sign-narrator__ph"><span>فيديو إشارة</span><small></small></div>
    <div class="sign-narrator__label">لغة الإشارة المصرية</div>`;
  document.body.appendChild(panel);
  video = panel.querySelector('video')!;
  ph = panel.querySelector('.sign-narrator__ph')!;
}

export const signNarrator = {
  current: () => currentClip,
  async play(path: string, opts: { scrub?: boolean } = {}) {
    if (isPassing()) return;
    scrub = !!opts.scrub;
    if (currentClip === path && panel.classList.contains('is-on')) return;
    currentClip = path;
    const has = await exists(path);
    if (currentClip !== path) return;
    if (!has && !showPlaceholders()) {
      panel.classList.remove('is-on', 'is-expanded', 'is-placeholder');
      video.removeAttribute('src');
      return;
    }
    panel.classList.add('is-on');
    panel.classList.toggle('is-placeholder', !has);
    ph.querySelector('small')!.textContent = path.split('/').pop()!;
    if (has) {
      void setVideoSrc(video, path);
      if (!scrub) void video.play().catch(() => undefined);
    } else video.removeAttribute('src');
  },
  /** In scrub mode the clip follows scroll progress, forwards and backwards. */
  progress(p: number) {
    if (!scrub || !video.duration) return;
    video.currentTime = p * video.duration;
  },
  expand() {
    panel.classList.add('is-expanded');
  },
  collapse() {
    panel.classList.remove('is-expanded');
  },
  hide() {
    panel.classList.remove('is-on', 'is-expanded');
    currentClip = '';
    video.pause();
  },
  pulse() {
    gsap.fromTo(panel, { scale: 1 }, { scale: 1.04, yoyo: true, repeat: 1, duration: 0.25 });
  },
};
