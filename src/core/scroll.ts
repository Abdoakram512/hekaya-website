import { dropCaption } from './subtitles';
import { setLeaving, warmSounds } from './audio';
import type { Voice } from './voice';
import { getLenis } from './lenis';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { setState } from './state';
import { timeline } from './film-ui';

export interface Scene {
  id: string;
  title: string;
  /** scroll length of the scene, in viewport heights */
  vh: number;
  /** shown in the timeline bar */
  chapter?: boolean;
  build(stage: HTMLElement, section: HTMLElement): void;
  /** p = 0..1 scene progress, dir = 1 down / -1 up. Must be deterministic so scrubbing back works. */
  update?(p: number, dir: number): void;
  enter?(dir: number): void;
  leave?(dir: number): void;
  preload?(): Promise<void> | void;
  /** the narrator's lines in this scene, each tied to a point of its progress */
  voice?: Voice;
  /** sounds this scene fires on exact frames: decoded before it arrives */
  sounds?: readonly string[];
  /** progress points (0..1) the scroll settles on when it stops close to one */
  snap?: { points: number[]; window?: number };
}

/** True while a scene is being updated only because the scroll jumped past it. Side effects (sound, captions) skip. */
let passing = false;
let jumping = false;
/** while a scene jump glides past scenes, they don't stop it (no gates, no clips, no narration) */
export const setJumping = (on: boolean): void => {
  const landed = jumping && !on;
  jumping = on;
  if (landed) resync();
};
/** after a jump nothing scrolls any more, so the scene it landed on is told where it stands */
let resync: () => void = () => undefined;
export const isPassing = (): boolean => passing || jumping;

export class SceneManager {
  private scenes: Scene[] = [];
  private filmStart = 0;

  constructor(private root: HTMLElement) {}

  add(...scenes: Scene[]): this {
    this.scenes.push(...scenes);
    return this;
  }

  mount(): void {
    for (const scene of this.scenes) {
      const section = document.createElement('section');
      section.className = `scene scene--${scene.id}`;
      section.id = `scene-${scene.id}`;
      section.dataset.scene = scene.id;
      section.setAttribute('aria-label', scene.title);
      section.style.height = `${scene.vh * 100}vh`;
      const stage = document.createElement('div');
      stage.className = 'stage';
      section.appendChild(stage);
      this.root.appendChild(section);
      scene.build(stage, section);
    }

    const ready = (scene: Scene) => {
      if (scene.sounds) warmSounds(scene.sounds);
      scene.voice?.warm();
      void scene.preload?.();
    };
    const triggers: ScrollTrigger[] = [];
    resync = () => {
      const i = triggers.findIndex((t) => t.isActive);
      if (i < 0) return;
      this.scenes[i].update?.(triggers[i].progress, 1);
      this.scenes[i].voice?.update(triggers[i].progress, 1);
    };

    this.scenes.forEach((scene, i) => {
      const section = document.getElementById(`scene-${scene.id}`)!;
      const next = this.scenes[i + 1];
      triggers[i] = ScrollTrigger.create({
        trigger: section,
        start: 'top top',
        end: 'bottom bottom',
        onUpdate: (self) => {
          passing = !self.isActive;
          scene.update?.(self.progress, self.direction);
          scene.voice?.update(self.progress, self.direction);
          passing = false;
        },
        onToggle: (self) => {
          if (self.isActive) {
            setState({ currentScene: scene.id });
            if (!jumping) ready(scene); // usually already done on the way here
            scene.enter?.(self.direction);
          } else {
            setLeaving(self.direction);
            try {
              scene.voice?.leave();
              dropCaption();
              scene.leave?.(self.direction);
            } finally {
              setLeaving(0);
            }
          }
        },
      });
      // The next scene's sounds, voice and heavy assets load while this one starts.
      if (next) {
        ScrollTrigger.create({
          trigger: section,
          start: 'top+=60% bottom',
          once: true,
          onEnter: () => !jumping && ready(next),
        });
      }
    });

    // Gentle snapping: when the scroll comes to rest near a beat, glide onto it.
    ScrollTrigger.addEventListener('scrollEnd', () => {
      for (const scene of this.scenes) {
        if (!scene.snap) continue;
        const el = document.getElementById(`scene-${scene.id}`);
        if (!el) continue;
        const span = el.offsetHeight - innerHeight;
        const p = (scrollY - el.offsetTop) / span;
        if (p <= 0 || p >= 1) continue;
        const w = scene.snap.window ?? 0.04;
        let best: number | null = null;
        for (const pt of scene.snap.points) if (Math.abs(pt - p) < w && (best === null || Math.abs(pt - p) < Math.abs(best - p))) best = pt;
        if (best !== null && Math.abs(best - p) * span > 4) getLenis().scrollTo(el.offsetTop + best * span, { duration: 0.7 });
      }
    });

    // Timeline bar: whole film progress, measured from scene 01.
    ScrollTrigger.create({
      trigger: this.root,
      start: () => `${this.filmStart}px top`,
      end: 'bottom bottom',
      onUpdate: (self) => timeline.set(self.progress),
    });

    const layoutTicks = () => {
      const first = document.getElementById(`scene-${this.scenes[0]?.id}`);
      this.filmStart = first ? first.offsetTop : 0;
      const total = document.documentElement.scrollHeight - window.innerHeight - this.filmStart;
      timeline.ticks(
        this.scenes
          .filter((s) => s.chapter)
          .map((s) => ({
            id: s.id,
            title: s.title,
            at: (document.getElementById(`scene-${s.id}`)!.offsetTop - this.filmStart) / Math.max(1, total),
          })),
      );
    };
    ScrollTrigger.addEventListener('refresh', layoutTicks);
    layoutTicks();
    ScrollTrigger.refresh();
  }
}

/** Maps a sub-range of scene progress to 0..1 (clamped). */
export const range = (p: number, a: number, b: number): number => Math.min(1, Math.max(0, (p - a) / (b - a)));
