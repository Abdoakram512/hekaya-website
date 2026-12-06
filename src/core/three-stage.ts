import * as THREE from 'three';
import { onTier, pixelRatio, tier } from './quality';

/**
 * One WebGL renderer shared by scenes 04 and 05 (never two contexts).
 * The loop only renders while a 3D scene is active.
 */
export interface View {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** called every frame before rendering; dt in seconds */
  tick?(dt: number): void;
  /** optional custom render (e.g. StereoEffect) */
  render?(): void;
}

let renderer: THREE.WebGLRenderer | null = null;
let canvas: HTMLCanvasElement;
let active: View | null = null;
const timer = new THREE.Timer();

export function getRenderer(): THREE.WebGLRenderer {
  if (renderer) return renderer;
  canvas = document.createElement('canvas');
  canvas.className = 'three-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  renderer = new THREE.WebGLRenderer({ canvas, antialias: tier === 0, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(pixelRatio());
  onTier(() => renderer!.setPixelRatio(pixelRatio()));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.xr.enabled = true;
  window.addEventListener('resize', () => {
    renderer!.setSize(innerWidth, innerHeight);
    if (active) {
      active.camera.aspect = innerWidth / innerHeight;
      active.camera.updateProjectionMatrix();
    }
  });
  renderer.setAnimationLoop(() => {
    if (!active) return;
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    active.tick?.(dt);
    if (active.render && !renderer!.xr.isPresenting) active.render();
    else renderer!.render(active.scene, active.camera);
  });
  return renderer;
}

export function setView(view: View | null): void {
  const r = getRenderer();
  active = view;
  canvas.classList.toggle('is-on', !!view);
  if (view) {
    view.camera.aspect = innerWidth / innerHeight;
    view.camera.updateProjectionMatrix();
    timer.update();
  } else r.clear();
}

export const getActiveView = (): View | null => active;
