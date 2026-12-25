import { developersScene } from './scenes/11-developers';
import { ASSETS } from './core/assets';
import { warmClips } from './core/clip';
import { warmSounds } from './core/audio';
import { initNav } from './core/nav';
import { initQuality } from './core/quality';
import './styles/fonts.css';
import './core/fonts';
import './styles/tokens.css';
import './styles/base.css';
import './styles/film.css';
import './styles/leader.css';
import './styles/scenes.css';
import './styles/scenes2.css';

import { initLenis } from './core/lenis';
import { initFrame } from './core/frame';
import { initEar } from './core/ear';
import { initMotion } from './core/motion';
import { initClock, initControls, initGrain, initLetterbox, initRipples, initStickerToast, initTimeline, initVhs } from './core/film-ui';
import { initSubtitles } from './core/subtitles';
import { initSignNarrator } from './core/sign-narrator';
import { initDebug } from './core/debug';
import { initFilmBench } from './core/test-film';
import { SceneManager } from './core/scroll';
import { initAutoPlay, setAutoPlay } from './core/autoplay';
import { initTransitions } from './core/transitions';

import { runLeader } from './scenes/00-leader';
import { coldOpen } from './scenes/01-cold-open';
import { title } from './scenes/02-title';
import { problem } from './scenes/03-problem';
import { device } from './scenes/04-device';
import { insideVr } from './scenes/05-inside-vr';
import { insideOutside } from './scenes/06-inside-outside';
import { resolution } from './scenes/07-resolution';
import { library } from './scenes/08-library';
import { signQuiz } from './scenes/08b-quiz';
import { endCredits, postCredits } from './scenes/09-credits';

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.scrollTo(0, 0);

initMotion();
initLenis();
initFrame();
initLetterbox();
initQuality();
initGrain();
initVhs();
initTimeline();
initSubtitles();
initEar();
initSignNarrator();
initControls();
initStickerToast();
initRipples();
initClock();
initDebug();

const app = document.getElementById('app')!;
new SceneManager(app).add(
  coldOpen(),
  title(),
  problem(),
  device(),
  insideVr(),
  insideOutside(),
  resolution(),
  library(),
  signQuiz(),
  endCredits(),
  developersScene(),
  postCredits(),
).mount();
initTransitions();

const params = new URLSearchParams(location.search);
if (params.get('test') === 'film') initFilmBench();

// The film plays itself at story pace once the visitor presses start (?auto starts it straight away).
initAutoPlay(params.has('auto'));
initNav();

// Smart background warming: warm essential SFX on non-saveData connections; clips warm lazily per scene.
setTimeout(() => {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return;
  const essentialSfx = [
    ASSETS.audio.sfx.clockTick,
    ASSETS.audio.sfx.titleHit,
    ASSETS.audio.sfx.lowSwell,
    ASSETS.audio.scene.impact,
    ASSETS.audio.scene.riser,
    ASSETS.audio.scene.whoosh,
    ASSETS.audio.scene.filmBurn,
    ASSETS.audio.scene.shutterFreeze,
    ASSETS.audio.scene.headsetSeal,
    ASSETS.audio.scene.stickerWood,
  ];
  warmSounds(essentialSfx);
  // every clip is ready before its scene; phones take the light cut, one after another
  warmClips();
}, 3200);

// ?skip jumps past the intro overlay (handy while developing).
if (!params.has('skip') && params.get('test') !== 'film') void runLeader().then(() => setAutoPlay(true));
