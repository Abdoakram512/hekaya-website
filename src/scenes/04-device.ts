import * as THREE from 'three';
import { gsap } from 'gsap';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadEnvironment } from '../core/env';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import type { Scene } from '../core/scroll';
import { range } from '../core/scroll';
import { ASSETS, exists, placeholderTag, url } from '../core/assets';
import { play, type Handle } from '../core/audio';
import { getRenderer, setView, type View } from '../core/three-stage';
import { getVelocity } from '../core/lenis';
import { letterbox } from '../core/film-ui';
import { narrate, paced, stopNarration } from '../core/subtitles';
import { signNarrator } from '../core/sign-narrator';

const N04 = ['الإجابة كانت حكاية.', 'حكاية يدخلها الطفل… ويعيشها.'];

/** Stylised headset used until models/headset.glb exists. Lenses face +Z. */
function proceduralHeadset(): THREE.Group {
  const g = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.42, metalness: 0.05 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x16141f, roughness: 0.25, metalness: 0.3 });
  const foam = new THREE.MeshStandardMaterial({ color: 0x3a3646, roughness: 0.95 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x0c0b14,
    roughness: 0.05,
    metalness: 0.1,
    clearcoat: 1,
    emissive: 0x2a1c05,
    emissiveIntensity: 0.6,
  });

  const body = new THREE.Mesh(new RoundedBoxGeometry(2.0, 1.12, 0.95, 6, 0.32), shell);
  g.add(body);
  // front visor (the side facing the world)
  const visor = new THREE.Mesh(new RoundedBoxGeometry(1.86, 1.0, 0.12, 4, 0.06), dark);
  visor.position.z = -0.5;
  g.add(visor);
  // face cushion (the side facing your eyes)
  const cushion = new THREE.Mesh(new RoundedBoxGeometry(1.8, 0.98, 0.18, 4, 0.08), foam);
  cushion.position.z = 0.52;
  g.add(cushion);
  [-0.42, 0.42].forEach((x) => {
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.06, 48), glass);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(x, 0.02, 0.62);
    g.add(lens);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.025, 12, 48), dark);
    rim.position.set(x, 0.02, 0.64);
    g.add(rim);
  });
  // strap: a loop going back around the head
  const strap = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.07, 12, 72), foam);
  strap.rotation.x = Math.PI / 2;
  strap.position.z = 1.42;
  strap.scale.set(1, 1.05, 1);
  g.add(strap);
  // small sensors on the visor
  [-0.7, 0.7].forEach((x) => {
    const s = new THREE.Mesh(new THREE.CircleGeometry(0.06, 24), glass);
    s.position.set(x, 0.3, -0.565);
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

export function device(): Scene {
  let view: View;
  let pivot: THREE.Group;
  let lines: HTMLElement[] = [];
  let putOn: HTMLElement;
  let blackout: HTMLElement;
  let progress = 0;
  let spin = 0;
  let lastP = 0;
  let narrated = false;
  let hum: Handle | null = null;
  let built = false;

  function build3D(stage: HTMLElement) {
    if (built) return;
    built = true;
    const renderer = getRenderer();
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    // Real studio light (Poly Haven, CC0) for believable reflections on the visor.
    void loadEnvironment(renderer, scene, 'brown_photostudio_02_1k', 0.9);

    const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.05, 100);
    camera.position.set(0, 0.1, 7);

    const key = new THREE.DirectionalLight(0xf2b544, 3.2);
    key.position.set(-3, -2.5, 3);
    const rim = new THREE.DirectionalLight(0x9ab8ff, 2.2);
    rim.position.set(2, 3, -4);
    const fill = new THREE.AmbientLight(0xffffff, 0.25);
    scene.add(key, rim, fill);

    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 6),
      new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false }),
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = -1.1;
    scene.add(glow);

    pivot = new THREE.Group();
    scene.add(pivot);
    const procedural = proceduralHeadset();
    pivot.add(procedural);

    // Real model, if the team adds one.
    void exists(ASSETS.device.headset).then((ok) => {
      if (!ok) {
        placeholderTag(ASSETS.device.headset, stage);
        return;
      }
      const loader = new GLTFLoader();
      loader.setDRACOLoader(new DRACOLoader()); // decoders are bundled by three + Vite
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

    view = {
      scene,
      camera,
      tick: (dt) => {
        // Lenis velocity adds a little inertia spin that eases back.
        spin += (Math.max(-0.6, Math.min(0.6, getVelocity() * 0.004)) - spin) * Math.min(1, dt * 3);
        const rot = range(progress, 0, 0.6);
        const face = range(progress, 0.6, 0.8);
        // Back → spin → lenses facing the camera at 80%.
        pivot.rotation.y = Math.PI + rot * Math.PI * 2.75 + face * Math.PI * 0.25 + spin * (1 - face);
        pivot.rotation.x = Math.sin(rot * Math.PI) * 0.18 * (1 - face);
        pivot.position.y = Math.sin(performance.now() / 1400) * 0.04 * (1 - face);
        // Put it on: dolly into the space between the lenses.
        const dolly = range(progress, 0.72, 0.97);
        const fit = Math.max(1, 0.95 / camera.aspect); // pull back on portrait screens
        camera.position.z = 7 * fit - dolly * dolly * (7 * fit - 0.75);
        camera.position.y = 0.1 - dolly * 0.08;
        camera.fov = 32 + dolly * 30;
        camera.updateProjectionMatrix();
        camera.lookAt(0, 0.02, 0);
      },
    };
  }

  return {
    id: '04',
    title: 'الجهاز',
    vh: 4.2,
    chapter: true,
    build(stage) {
      stage.classList.add('dv');
      stage.innerHTML = `
        <div class="dv-lines">
          <p>مش لعبة.</p><p>مش فيديو.</p><p class="dv-gold">عالم.</p>
        </div>
        <div class="dv-puton">البس النظارة</div>
        <div class="dv-black"></div>`;
      lines = [...stage.querySelectorAll<HTMLElement>('.dv-lines p')];
      putOn = stage.querySelector('.dv-puton')!;
      blackout = stage.querySelector('.dv-black')!;
    },
    preload() {
      build3D(document.querySelector('#scene-04 .stage') as HTMLElement);
    },
    enter() {
      build3D(document.querySelector('#scene-04 .stage') as HTMLElement);
      setView(view);
      letterbox.open(2.39);
    },
    leave(dir) {
      if (dir < 0) setView(null);
      hum?.stop(300);
      hum = null;
      stopNarration();
      signNarrator.hide();
      narrated = false;
    },
    update(p) {
      progress = p;
      lines.forEach((l, i) => {
        const a = 0.12 + i * 0.13;
        const k = range(p, a, a + 0.06) * (1 - range(p, 0.6, 0.66));
        gsap.set(l, { opacity: k, x: (1 - k) * -24 });
      });
      if (lastP < 0.05 && p >= 0.05) {
        play(ASSETS.audio.sfx.lowSwell, 'lowSwell', { volume: 0.9 });
        play(ASSETS.audio.scene.whoosh, null, { volume: 0.7 });
      }
      // the headset's hum rises as it comes closer, then cuts with the blackout
      if (p >= 0.05 && p < 0.95 && !hum) hum = play(ASSETS.audio.scene.deviceHum, 'lowDrone', { channel: 'ambience', loop: true, volume: 0.05 });
      if ((p < 0.05 || p >= 0.95) && hum) {
        hum.stop(p >= 0.95 ? 120 : 400);
        hum = null;
      }
      hum?.setVolume((0.05 + range(p, 0.05, 0.9) * 0.25) * 0.55, 120);
      if (lastP < 0.7 && p >= 0.7) play(ASSETS.audio.scene.whoosh, null, { volume: 0.45 });
      if (p >= 0.16 && !narrated) {
        narrated = true;
        void narrate(ASSETS.audio.narration.n04, ASSETS.subtitles.n04, paced(N04, 0.2));
        signNarrator.play(ASSETS.signs.n04, { scrub: true });
      }
      signNarrator.progress(range(p, 0.16, 0.55));
      if (p > 0.6) signNarrator.hide();

      gsap.set(putOn, { opacity: range(p, 0.7, 0.76) * (1 - range(p, 0.86, 0.9)) });
      gsap.set(blackout, { opacity: range(p, 0.93, 0.96) });
      // the headset goes on: a plastic click, the strap, the device waking — then darkness
      if (lastP < 0.93 && p >= 0.93) play(ASSETS.audio.scene.headset, 'click', { volume: 0.9 });
      lastP = p;
    },
  };
}
