// Global, in-memory state. Nothing here is persisted or sent anywhere.
type Listener = () => void;

export const state = {
  visitorName: null as string | null,
  soundOn: true,
  reducedMotion: false,
  currentScene: '' as string,
  collectedStickers: [] as string[],
};

const listeners = new Set<Listener>();
const stickerListeners = new Set<(id: string, count: number) => void>();

export function onStateChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function onStickerAdded(fn: (id: string, count: number) => void): () => void {
  stickerListeners.add(fn);
  return () => stickerListeners.delete(fn);
}

export function setState(patch: Partial<typeof state>): void {
  Object.assign(state, patch);
  if (patch.currentScene !== undefined && typeof document !== 'undefined') {
    document.body.dataset.scene = patch.currentScene;
  }
  listeners.forEach((fn) => fn());
}

export function addSticker(id: string): boolean {
  if (state.collectedStickers.includes(id)) return false;
  const next = [...state.collectedStickers, id];
  setState({ collectedStickers: next });
  stickerListeners.forEach((fn) => fn(id, next.length));
  return true;
}
