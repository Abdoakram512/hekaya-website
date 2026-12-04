import './styles/tokens.css';
import './styles/base.css';
import './styles/film.css';
import './styles/scenes.css';

import { initLenis } from './core/lenis';
import { initMotion } from './core/motion';
import { initClock, initControls, initGrain, initLetterbox, initRipples, initTimeline, initVhs } from './core/film-ui';
import { initSubtitles } from './core/subtitles';
import { initSignNarrator } from './core/sign-narrator';
import { initDebug } from './core/debug';
import { SceneManager } from './core/scroll';

import { runLeader } from './scenes/00-leader';
import { coldOpen } from './scenes/01-cold-open';
import { title } from './scenes/02-title';
import { problem } from './scenes/03-problem';
import { device } from './scenes/04-device';
import { insideVr } from './scenes/05-inside-vr';
import { toBeContinued } from './scenes/99-to-be-continued';

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.scrollTo(0, 0);

initMotion();
initLenis();
initLetterbox();
initGrain();
initVhs();
initTimeline();
initSubtitles();
initSignNarrator();
initControls();
initRipples();
initClock();
initDebug();

const app = document.getElementById('app')!;
new SceneManager(app).add(coldOpen(), title(), problem(), device(), insideVr(), toBeContinued()).mount();

// ?skip jumps past the intro overlay (handy while developing).
if (!new URLSearchParams(location.search).has('skip')) void runLeader();
