import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadEnvironment } from '../core/env';
import { ASSETS, exists, placeholderTag, url } from '../core/assets';
import { getRenderer, type View } from '../core/three-stage';
import { getVelocity } from '../core/lenis';
import { range } from '../core/scroll';

/** Sleek modern standalone VR headset (curved glass visor, golden accent trim, unobstructed rear lenses). */
function proceduralHeadset(): THREE.Group {
  const g = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: 0xf5f2ec, roughness: 0.32, metalness: 0.08 });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: 0x0e0c18,
    roughness: 0.06,
    metalness: 0.25,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
  });
  const goldTrim = new THREE.MeshStandardMaterial({
    color: 0xf2b544,
    roughness: 0.28,
    metalness: 0.85,
    emissive: 0x4a3108,
    emissiveIntensity: 0.45,
  });
  const foam = new THREE.MeshStandardMaterial({ color: 0x2a2736, roughness: 0.92 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x101324,
    roughness: 0.04,
    metalness: 0.15,
    clearcoat: 1,
    emissive: 0x3b2608,
    emissiveIntensity: 0.75,
  });

  // Main sculpted shell
  const body = new THREE.Mesh(new RoundedBoxGeometry(2.02, 1.06, 0.88, 6, 0.34), shell);
  g.add(body);

  // Glossy curved front visor (-Z)
  const visor = new THREE.Mesh(new RoundedBoxGeometry(1.88, 0.94, 0.14, 5, 0.12), visorMat);
  visor.position.z = -0.45;
  g.add(visor);

  // Thin warm golden cinema trim ring between visor and shell
  const trim = new THREE.Mesh(new RoundedBoxGeometry(1.94, 1.0, 0.05, 4, 0.14), goldTrim);
  trim.position.z = -0.37;
  g.add(trim);

  // Soft facial interface cushion (+Z, faces viewer's eyes)
  const cushion = new THREE.Mesh(new RoundedBoxGeometry(1.82, 0.94, 0.18, 4, 0.12), foam);
  cushion.position.z = 0.48;
  g.add(cushion);

  // Twin pancake optical lenses (+Z)
  [-0.4, 0.4].forEach((x) => {
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.05, 48), glass);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(x, 0.01, 0.56);
    g.add(lens);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.022, 12, 48), goldTrim);
    rim.position.set(x, 0.01, 0.58);
    g.add(rim);
  });

  // Side arms + top halo arch — leaves the rear lens view 100% open & unobstructed (never cuts across lenses!)
  [-1, 1].forEach((side) => {
    const arm = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.18, 1.05, 3, 0.04), shell);
    arm.position.set(side * 1.02, 0.06, 0.48);
    g.add(arm);
    const speaker = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.24, 0.28, 3, 0.05), foam);
    speaker.position.set(side * 1.03, 0.05, 0.72);
    g.add(speaker);
  });

  // Overhead halo band arching over the top (never blocking +Z camera dolly into lenses)
  const topArch = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.055, 12, 48, Math.PI), foam);
  topArch.position.set(0, 0.08, 0.85);
  g.add(topArch);

  // Front tracking cameras on visor
  [-0.68, 0, 0.68].forEach((x, idx) => {
    const r = idx === 1 ? 0.045 : 0.058;
    const s = new THREE.Mesh(new THREE.CircleGeometry(r, 24), glass);
    s.position.set(x, idx === 1 ? 0.26 : 0.22, -0.525);
    s.rotation.y = Math.PI;
    g.add(s);
  });

  return g;
}

function glowTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, 'rgba(242,181,68,0.55)');
  grd.addColorStop(1, 'rgba(242,181,68,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function dustParticles(): THREE.Points {
  const count = 90;
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 8;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 4.5;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 6;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xf7d58a,
    size: 0.038,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  return new THREE.Points(geo, mat);
}

export async function createDeviceView(stage: HTMLElement, getProgress: () => number): Promise<View> {
  const renderer = await getRenderer();
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRt = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRt.texture;
  pmrem.dispose();
  void loadEnvironment(renderer, scene, 'brown_photostudio_02_1k', 0.9);

  const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.05, 100);
  camera.position.set(0, 0.1, 7);

  const key = new THREE.DirectionalLight(0xf2b544, 3.2);
  key.position.set(-3, -2.5, 3);
  const rim = new THREE.DirectionalLight(0x9ab8ff, 2.4);
  rim.position.set(2, 3, -4);
  const fill = new THREE.AmbientLight(0xffffff, 0.28);
  scene.add(key, rim, fill);

  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(6.5, 6.5),
    new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false }),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = -1.2;
  scene.add(glow);

  const dust = dustParticles();
  scene.add(dust);

  const pivot = new THREE.Group();
  scene.add(pivot);
  const procedural = proceduralHeadset();
  pivot.add(procedural);

  // Only load GLTFLoader + DRACOLoader dynamically when models/headset.glb actually exists!
  void exists(ASSETS.device.headset).then(async (ok) => {
    if (!ok) {
      placeholderTag(ASSETS.device.headset, stage);
      return;
    }
    const [{ GLTFLoader }, { DRACOLoader }] = await Promise.all([
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/loaders/DRACOLoader.js'),
    ]);
    const loader = new GLTFLoader();
    loader.setDRACOLoader(new DRACOLoader());
    loader.load(url(ASSETS.device.headset), (gltf) => {
      const model = gltf.scene;
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3()).length();
      model.scale.setScalar(2.4 / size);
      box.setFromObject(model);
      model.position.sub(box.getCenter(new THREE.Vector3()));
      pivot.remove(procedural);
      pivot.add(model);
    });
  });

  let spin = 0;
  let lastFov = 32;

  return {
    scene,
    camera,
    tick: (dt) => {
      const progress = getProgress();
      dust.rotation.y += dt * 0.04;
      dust.position.y = Math.sin(performance.now() / 3200) * 0.08;

      spin += (Math.max(-0.6, Math.min(0.6, getVelocity() * 0.004)) - spin) * Math.min(1, dt * 3);
      const rot = range(progress, 0, 0.6);
      const face = range(progress, 0.6, 0.8);
      pivot.rotation.y = Math.PI + rot * Math.PI * 2.75 + face * Math.PI * 0.25 + spin * (1 - face);
      pivot.rotation.x = Math.sin(rot * Math.PI) * 0.16 * (1 - face);

      // Clean visual separation between headset and Arabic text lines across all viewports:
      // Portrait: drop headset slightly below the top text lines; Landscape: nudge left of RTL right column.
      const portrait = camera.aspect < 1;
      const offsetK = 1 - range(progress, 0.56, 0.72);
      const baseX = portrait ? 0 : -0.58 * offsetK;
      const baseY = portrait ? -0.34 * offsetK : 0;
      pivot.position.set(baseX, baseY + Math.sin(performance.now() / 1400) * 0.04 * (1 - face), 0);

      const dolly = range(progress, 0.72, 0.97);
      const fit = Math.max(1, (portrait ? 1.18 : 0.95) / camera.aspect);
      camera.position.z = 7 * fit - dolly * dolly * (7 * fit - 0.72);
      camera.position.y = 0.08 - dolly * 0.06;
      const nextFov = 32 + dolly * 30;
      if (Math.abs(nextFov - lastFov) > 0.05) {
        camera.fov = lastFov = nextFov;
        camera.updateProjectionMatrix();
      }
      camera.lookAt(baseX * (1 - dolly), baseY * (1 - dolly) + 0.02, 0);
    },
  };
}
