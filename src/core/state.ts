// Global, in-memory state. Nothing here is persisted or sent anywhere.
type Listener = () => void;

export const state = {
  visitorName: null as string | null,
  soundOn: true,
  reducedMotion: false,
  currentScene: '' as string,
};

const listeners = new Set<Listener>();

export function onStateChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setState(patch: Partial<typeof state>): void {
  Object.assign(state, patch);
  if (patch.currentScene !== undefined && typeof document !== 'undefined') {
    document.body.dataset.scene = patch.currentScene;
  }
  listeners.forEach((fn) => fn());
}
