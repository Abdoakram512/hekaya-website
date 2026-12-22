import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { exists, url } from './assets';

/**
 * Image-based lighting from a Poly Haven HDRI. Uses the real .hdr when the host serves it,
 * otherwise a tone-mapped .jpg twin (some hosts, like the Claude preview, don't serve .hdr).
 */
export async function loadEnvironment(renderer: THREE.WebGLRenderer, scene: THREE.Scene, name: string, intensity: number): Promise<void> {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const apply = (tex: THREE.Texture, k: number) => {
    tex.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = pmrem.fromEquirectangular(tex).texture;
    scene.environmentIntensity = intensity * k;
    tex.dispose();
    pmrem.dispose();
  };
  const hdr = `hdri/${name}.hdr`;
  if (await exists(hdr)) {
    new HDRLoader().load(url(hdr), (t) => apply(t, 1));
    return;
  }
  new THREE.TextureLoader().load(url(`hdri/${name}.jpg`), (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    apply(t, 1.6);
  });
}
