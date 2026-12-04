import { setState, state } from './state';

const mq = window.matchMedia('(prefers-reduced-motion: reduce)');

export function initMotion(): void {
  apply(mq.matches);
  mq.addEventListener('change', (e) => apply(e.matches));
}

export function toggleReducedMotion(): boolean {
  apply(!state.reducedMotion);
  return state.reducedMotion;
}

function apply(on: boolean): void {
  setState({ reducedMotion: on });
  document.body.classList.toggle('reduced', on);
}

export const isReduced = (): boolean => state.reducedMotion;
