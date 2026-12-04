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
export function onStateChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function setState(patch: Partial<typeof state>): void {
  Object.assign(state, patch);
  listeners.forEach((fn) => fn());
}

export function addSticker(id: string): boolean {
  if (state.collectedStickers.includes(id)) return false;
  setState({ collectedStickers: [...state.collectedStickers, id] });
  return true;
}
