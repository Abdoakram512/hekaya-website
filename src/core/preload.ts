import { ASSETS, url } from './assets';
import { tier } from './quality';

/**
 * What the opening minute needs before it can play without a stall: the opening scene's
 * pictures and clip, the first narration, and the effects that land on its first cuts.
 * Fetched once (the browser cache then serves them to the film), with real byte progress.
 */
function criticalPaths(): string[] {
  const drill = ASSETS.coldOpen.drillVideo;
  return [
    ASSETS.coldOpen.classroomBg,
    ASSETS.coldOpen.kidsLayer,
    ASSETS.coldOpen.mariamLayer,
    ASSETS.coldOpen.classroomEmpty,
    ASSETS.coldOpen.mariamEmpty,
    tier === 0 ? drill : drill.replace(/\.mp4$/, '-720.mp4'),
    ASSETS.coldOpen.drillTrack,
    ASSETS.audio.narration.n01,
    ASSETS.subtitles.n01,
    ASSETS.audio.scene.alarmReal,
    ASSETS.audio.scene.impact,
    ASSETS.audio.scene.digit,
    ASSETS.audio.scene.key,
    ASSETS.audio.sfx.leaderTick,
    ASSETS.audio.sfx.projector,
  ];
}

const DEFAULT_SIZE = 150_000;

/** Resolves when everything is loaded (or after `capMs`, so a slow network never blocks the start). */
export function preloadCritical(onProgress: (k: number) => void, capMs = 14000): Promise<void> {
  const files = criticalPaths().map((p) => ({ p, total: DEFAULT_SIZE, got: 0, done: false }));
  let fontsDone = false;
  const report = () => {
    const total = files.reduce((s, f) => s + f.total, 0);
    const got = files.reduce((s, f) => s + (f.done ? f.total : Math.min(f.got, f.total)), 0);
    onProgress(Math.min(1, (got / total) * 0.94 + (fontsDone ? 0.06 : 0)));
  };

  const one = async (f: (typeof files)[number]) => {
    try {
      const res = await fetch(url(f.p), { cache: 'force-cache' });
      if (!res.ok || !res.body) return;
      const len = Number(res.headers.get('content-length'));
      if (len > 0) f.total = len;
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        f.got += value.byteLength;
        report();
      }
    } catch {
      /* a missing file never blocks the film: the scene has its own fallback */
    } finally {
      f.done = true;
      report();
    }
  };

  const all = Promise.all([
    ...files.map(one),
    document.fonts.ready.then(() => {
      fontsDone = true;
      report();
    }),
  ]).then(() => undefined);
  const cap = new Promise<void>((r) => setTimeout(r, capMs));
  return Promise.race([all, cap]);
}
