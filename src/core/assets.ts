import { tier } from './quality';
// Every media file the film expects. Drop a file at /public/assets/<path> and it is picked up automatically.
// Missing files never crash the page: scenes fall back to drawn illustrations or synthesized audio.
/** Which word sign each quiz option (a, b, c) shows. Correct answers: q1 a, q2 b, q3 c (see content/situations.ts). */
export const QUIZ_LAYOUT = [
  { a: 'help', b: 'play', c: 'dont-understand' },
  { a: 'play', b: 'dont-understand', c: 'help' },
  { a: 'dont-understand', b: 'help', c: 'play' },
] as const;

export const ASSETS = {
  coldOpen: {
    classroomBg: 'img/cold-open/classroom-bg.webp',
    kidsLayer: 'img/cold-open/kids-layer.webp',
    mariamLayer: 'img/cold-open/mariam-layer.webp',
    corridorDark: 'img/cold-open/corridor-dark.webp',
    drillVideo: 'video/cold-open-drill.mp4',
    drillTrack: 'video/cold-open-drill.track.json',
    classroomEmpty: 'img/cold-open/classroom-empty.webp',
    mariamEmpty: 'img/cold-open/mariam-empty.webp',
  },
  /** Still key frames (Dreamina) shown until / under the generated clips. */
  stills: {
    nurse: 'img/keyframes/nurse.webp',
    nursePortrait: 'img/keyframes/nurse-portrait.webp',
    bell: 'img/keyframes/bell.webp',
    bellPortrait: 'img/keyframes/bell-portrait.webp',
    door: 'img/keyframes/door.webp',
    doorPortrait: 'img/keyframes/door-portrait.webp',
    nour: 'img/keyframes/nour.webp',
    nourSolution: 'img/keyframes/nour-solution.webp',
  },
  problem: {
    nurse: 'video/problem-nurse.mp4',
    bell: 'video/problem-bell.mp4',
    door: 'video/problem-door.mp4',
  },
  device: { headset: 'models/headset.glb' },
  scenario: {
    nour: 'video/scenario-nour.mp4',
    nourSolution: 'video/scenario-nour-solution.mp4',
  },
  resolution: {
    video: 'video/resolution-mariam.mp4',
    yard: 'img/resolution/assembly-yard.webp',
  },
  library: {
    poster: (n: number) => `img/posters/s${String(n).padStart(2, '0')}.webp`,
    storyboard: (n: number, f: number) => `img/storyboard/s${String(n).padStart(2, '0')}-${f}.webp`,
  },
  /** Each quiz option shows one of three word signs, so only three clips need recording. */
  quiz: {
    sign: (q: number, o: string) => `signs/words/${QUIZ_LAYOUT[q - 1][o as 'a' | 'b' | 'c']}.webm`,
  },
  team: {
    signName: (slug: string) => `signs/names/${slug}.webm`,
    portrait: (slug: string) => `img/team/${slug}.webp`,
    developer: (slug: string) => `img/team/dev-${slug}.webp`,
  },
  postCredits: 'video/post-credits.mp4',
  postCreditsHero: 'img/post-credits-hero.webp',
  vr: { classroom360: 'img/360/classroom-360.webp', classroomPano: 'img/360/classroom-pano.webp' },
  signs: {
    title: 'signs/narrator/n02-title.webm',
    n03: 'signs/narrator/n03.webm',
    n04: 'signs/narrator/n04.webm',
    n06: 'signs/narrator/n06.webm',
    n09: 'signs/narrator/n09.webm',
    bravo: 'signs/narrator/bravo.webm',
    again: 'signs/narrator/again.webm',
  },
  audio: {
    narration: {
      n01: 'audio/narration/n01.mp3',
      n01b: 'audio/narration/n01b.mp3',
      n05: 'audio/narration/n05.mp3',
      n07: 'audio/narration/n07.mp3',
      n08: 'audio/narration/n08.mp3',
      n03: 'audio/narration/n03.mp3',
      n04: 'audio/narration/n04.mp3',
      n06: 'audio/narration/n06.mp3',
      n09: 'audio/narration/n09.mp3',
      n10: 'audio/narration/n10.mp3',
    },
    sfx: {
      leaderTick: 'audio/sfx/leader-tick.mp3',
      projector: 'audio/sfx/projector-loop.mp3',
      clockTick: 'audio/sfx/clock-tick.mp3',
      alarm: 'audio/sfx/alarm.mp3',
      titleHit: 'audio/sfx/title-hit.mp3',
      lowSwell: 'audio/sfx/low-swell.mp3',
      click: 'audio/sfx/click.mp3',
    },
    ambience: {
      roomTone: 'audio/ambience/room-tone.mp3',
      lowDrone: 'audio/ambience/low-drone.mp3',
    },
    music: { credits: 'audio/music/credits-theme.mp3' },
    /** scene sound: the generated clips' own sound (scrubbed with their video) + designed effects */
    scene: {
      drill: 'audio/scenes/drill.mp3',
      nurse: 'audio/scenes/nurse.mp3',
      bell: 'audio/scenes/bell.mp3',
      door: 'audio/scenes/door.mp3',
      nour: 'audio/scenes/nour.mp3',
      nourSolution: 'audio/scenes/nour-solution.mp3',
      resolution: 'audio/scenes/resolution.mp3',
      vrMuffled: 'audio/scenes/vr-muffled.mp3',
      whoosh: 'audio/scenes/whoosh.mp3',
      deviceHum: 'audio/scenes/device-hum.mp3',
      yard: 'audio/scenes/yard.mp3',
      pageFlip: 'audio/scenes/page-flip.mp3',
      uiSelect: 'audio/scenes/ui-select.mp3',
      auditorium: 'audio/scenes/auditorium.mp3',
      applause: 'audio/scenes/applause.mp3',
      presentNext: 'audio/scenes/present-next.mp3',
      reveal: 'audio/scenes/reveal.mp3',
      alarmReal: 'audio/scenes/alarm-real.mp3',
      wallClock: 'audio/scenes/wall-clock.mp3',
      impact: 'audio/scenes/impact.mp3',
      riser: 'audio/scenes/riser.mp3',
      drone: 'audio/scenes/drone.mp3',
      hospital: 'audio/scenes/hospital.mp3',
      muffled: 'audio/scenes/muffled.mp3',
      footsteps: 'audio/scenes/footsteps.mp3',
      chime: 'audio/scenes/chime.mp3',
      spotlight: 'audio/scenes/spotlight.mp3',
      digit: 'audio/scenes/digit.mp3',
      key: 'audio/scenes/key.mp3',
      headset: 'audio/scenes/headset.mp3',
      headsetSeal: 'audio/scenes/headset-seal.mp3',
      stickerWood: 'audio/scenes/sticker-wood.mp3',
      filmBurn: 'audio/scenes/film-burn.mp3',
      shutterFreeze: 'audio/scenes/shutter-freeze.mp3',
    },
  },
  subtitles: {
    n01: 'subtitles/n01.json',
    n01b: 'subtitles/n01b.json',
    n05: 'subtitles/n05.json',
    n07: 'subtitles/n07.json',
    n08: 'subtitles/n08.json',
    n03: 'subtitles/n03.json',
    n04: 'subtitles/n04.json',
    n06: 'subtitles/n06.json',
    n09: 'subtitles/n09.json',
    n10: 'subtitles/n10.json',
  },
} as const;

export const url = (path: string): string => `${import.meta.env.BASE_URL}assets/${path}`;

/** Developer placeholders are hidden for real visitors and only shown when ?dev is in the URL. */
export const showPlaceholders = (): boolean =>
  typeof location !== 'undefined' && new URLSearchParams(location.search).has('dev');

const cache = new Map<string, Promise<boolean>>();

/** Resolves true if the file exists (HEAD request), false otherwise. Never rejects. */
export function exists(path: string): Promise<boolean> {
  if (!cache.has(path)) {
    cache.set(
      path,
      fetch(url(path), { method: 'HEAD' })
        .then((r) => r.ok && !(r.headers.get('content-type') || '').includes('text/html'))
        .catch(() => false),
    );
  }
  return cache.get(path)!;
}

/** Small dashed label that tells the team which file is still missing (only shown with ?dev). */
export function placeholderTag(path: string, parent: HTMLElement): HTMLElement | null {
  if (!showPlaceholders()) return null;
  const tag = document.createElement('div');
  tag.className = 'ph-tag';
  tag.textContent = `placeholder · ${path}`;
  let list = parent.querySelector(':scope > .ph-list') as HTMLElement | null;
  if (!list) {
    list = document.createElement('div');
    list.className = 'ph-list';
    parent.appendChild(list);
  }
  list.appendChild(tag);
  return tag;
}

/**
 * Sign videos with a transparent background are VP9-alpha .webm (Chrome, Firefox, Android).
 * Safari can't show VP9 alpha, so it gets the HEVC-alpha twin `<same name>.mov` when one exists
 * (export it from the .webm with: avconvert / Compressor "HEVC 8-bit with alpha").
 */
const isSafari = typeof navigator !== 'undefined' && /^((?!chrome|chromium|android|crios|fxios).)*safari/i.test(navigator.userAgent);
export async function setVideoSrc(v: HTMLVideoElement, path: string): Promise<void> {
  if (isSafari && path.endsWith('.webm')) {
    const mov = path.replace(/\.webm$/, '.mov');
    if (await exists(mov)) {
      v.src = url(mov);
      return;
    }
  }
  // film clips: full HD on capable desktops, a lighter 720p cut on phones and weak machines
  if (tier !== 0 && /^video\/.+\.mp4$/.test(path)) {
    const light = path.replace(/\.mp4$/, '-720.mp4');
    if (await exists(light)) {
      v.src = url(light);
      return;
    }
  }
  v.src = url(path);
}

/** Tries to load an image into <img>; if missing, keeps the fallback element visible and tags it. */
export async function mediaImage(path: string, img: HTMLImageElement, fallback: Element | null, stage: HTMLElement) {
  if (await exists(path)) {
    img.src = url(path);
    img.hidden = false;
    fallback?.remove();
  } else {
    img.remove();
    placeholderTag(path, stage);
  }
}

/** Lays a realistic still over a drawn stand-in (the drawing stays underneath as a fallback). */
export async function stillOver(path: string, stage: HTMLElement, className: string): Promise<HTMLImageElement | null> {
  if (!(await exists(path))) return null;
  const img = document.createElement('img');
  img.className = className;
  img.alt = '';
  img.decoding = 'async';
  img.src = url(path);
  stage.appendChild(img);
  return img;
}

/** Same for a scroll-scrubbed video. Returns the element if present. */
export async function mediaVideo(path: string, stage: HTMLElement, className: string): Promise<HTMLVideoElement | null> {
  if (!(await exists(path))) {
    placeholderTag(path, stage);
    return null;
  }
  const v = document.createElement('video');
  v.className = className;
  void setVideoSrc(v, path);
  v.muted = true;
  v.playsInline = true;
  // only the opening clip loads straight away; the others start loading when their scene is near
  v.preload = path === ASSETS.coldOpen.drillVideo ? 'auto' : 'metadata';
  stage.prepend(v);
  return v;
}
