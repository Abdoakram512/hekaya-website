import type * as ThreeNS from 'three';
import { onTier, pixelRatio, tier } from './quality';

/**
 * One WebGL renderer shared by scenes 04 and 05 (never two contexts).
 * Three.js is dynamically imported only when a 3D scene actually preloads or enters,
 * cutting ~650 KB from the initial main bundle!
 */
export interface View {
  scene: ThreeNS.Scene;
  camera: ThreeNS.PerspectiveCamera;
  /** called every frame before rendering; dt in seconds */
  tick?(dt: number): void;
  /** optional custom render (e.g. StereoEffect) */
  render?(): void;
}

let renderer: ThreeNS.WebGLRenderer | null = null;
let pendingRenderer: Promise<ThreeNS.WebGLRenderer> | null = null;
let canvas: HTMLCanvasElement | null = null;
let active: View | null = null;

export async function getRenderer(): Promise<ThreeNS.WebGLRenderer> {
  if (renderer) return renderer;
  if (pendingRenderer) return pendingRenderer;
  pendingRenderer = (async () => {
    const THREE = await import('three');
    canvas = document.createElement('canvas');
    canvas.className = 'three-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    const r = new THREE.WebGLRenderer({ canvas, antialias: tier === 0, alpha: true, powerPreference: 'high-performance' });
    r.setPixelRatio(pixelRatio());
    onTier(() => r.setPixelRatio(pixelRatio()));
    r.setSize(innerWidth, innerHeight);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.xr.enabled = true;
    const timer = new THREE.Timer();
    window.addEventListener('resize', () => {
      r.setSize(innerWidth, innerHeight);
      if (active) {
        active.camera.aspect = innerWidth / innerHeight;
        active.camera.updateProjectionMatrix();
      }
    });
    r.setAnimationLoop(() => {
      if (!active) return;
      timer.update();
      const dt = Math.min(timer.getDelta(), 0.05);
      active.tick?.(dt);
      if (active.render && !r.xr.isPresenting) active.render();
      else r.render(active.scene, active.camera);
    });
    renderer = r;
    if (active) {
      canvas.classList.add('is-on');
      active.camera.aspect = innerWidth / innerHeight;
      active.camera.updateProjectionMatrix();
    }
    return r;
  })();
  return pendingRenderer;
}

export function setView(view: View | null): void {
  active = view;
  if (!renderer || !canvas) {
    if (view) void getRenderer();
    return;
  }
  canvas.classList.toggle('is-on', !!view);
  if (view) {
    view.camera.aspect = innerWidth / innerHeight;
    view.camera.updateProjectionMatrix();
  } else {
    renderer.clear();
  }
}

export const getActiveView = (): View | null => active;
