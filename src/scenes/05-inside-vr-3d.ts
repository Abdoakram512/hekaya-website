import { fontsReady } from '../core/fonts';
import * as THREE from 'three';
import { gsap } from 'gsap';
import { ASSETS, exists, url } from '../core/assets';
import { getRenderer, type View } from '../core/three-stage';
import { range } from '../core/scroll';
import { isReduced } from '../core/motion';
import type { Classroom } from './vr/classroom';

const DEG = Math.PI / 180;

export interface VrHotspot {
  id: 'adam' | 'schedule' | 'teacher';
  text: string;
  found: boolean;
  dir: THREE.Vector3;
  plane?: THREE.Mesh;
  beacon?: THREE.Mesh;
}

/** Exact UV spots in our NanoBanana 360° equirectangular classroom (u: left→right, v: top→bottom). */
const SPHERE_SPOTS: Record<VrHotspot['id'], { u: number; v: number }> = {
  adam: { u: 0.355, v: 0.68 },
  schedule: { u: 0.6, v: 0.47 },
  teacher: { u: 0.67, v: 0.5 },
};

const PANO = { arc: 120, fov: 48, radius: 10 };
const PANO_SPOTS: Record<VrHotspot['id'], { u: number; v: number }> = {
  adam: { u: 0.45, v: 0.56 },
  schedule: { u: 0.73, v: 0.3 },
  teacher: { u: 0.865, v: 0.42 },
};

function captionTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 200;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(11,10,18,0.88)';
  g.beginPath();
  g.roundRect(8, 8, 1008, 184, 44);
  g.fill();
  g.strokeStyle = '#f2b544';
  g.lineWidth = 5;
  g.stroke();
  g.fillStyle = '#f7e3b5';
  g.font = '600 60px "IBM Plex Sans Arabic"';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.direction = 'rtl';
  g.fillText(text, 512, 104);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface VrController {
  view: View;
  camera: THREE.PerspectiveCamera;
  dragDelta(dx: number, dy: number): void;
  tapPick(clientX: number, clientY: number): void;
  setGyroAngles(yawDeg: number, pitchDeg: number): void;
  toggleCardboard(): Promise<boolean>;
  enterWebXr(): Promise<void>;
  disableCardboard(): void;
}

export async function createVrController(opts: {
  hotspots: VrHotspot[];
  getProgress: () => number;
  getLastInteract: () => number;
  isGyro: () => boolean;
  reticle: HTMLElement;
  onFound: (h: VrHotspot) => void;
}): Promise<VrController> {
  await fontsReady; // the labels are drawn once, on canvases
  const renderer = await getRenderer();
  const scene3 = new THREE.Scene();
  scene3.background = new THREE.Color('#0b0a12');
  const camera = new THREE.PerspectiveCamera(64, innerWidth / innerHeight, 0.05, 100);
  camera.rotation.order = 'YXZ';

  let mode: 'sphere' | 'pano' | 'room' = 'sphere';
  let room: Classroom | null = null;
  let panoH = 0;

  // Check for true 360° equirectangular render FIRST — avoids loading 9 PBR textures + HDRI + 7 3D characters!
  const has360 = await exists(ASSETS.vr.classroom360);
  if (has360) {
    mode = 'sphere';
    const tex = await new THREE.TextureLoader().loadAsync(url(ASSETS.vr.classroom360));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const geo = new THREE.SphereGeometry(20, 64, 40);
    geo.scale(-1, 1, 1);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex }));
    mesh.rotation.y = -Math.PI / 2;
    scene3.add(mesh);
    camera.fov = innerHeight > innerWidth ? 72 : 62;
    camera.updateProjectionMatrix();
  } else if (await exists(ASSETS.vr.classroomPano)) {
    mode = 'pano';
    const tex = await new THREE.TextureLoader().loadAsync(url(ASSETS.vr.classroomPano));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.x = -1;
    tex.offset.x = 1;
    const img = tex.image as HTMLImageElement;
    const arc = PANO.arc * DEG;
    panoH = (PANO.radius * arc * img.height) / img.width;
    const geo = new THREE.CylinderGeometry(PANO.radius, PANO.radius, panoH, 72, 1, true, Math.PI - arc / 2, arc);
    scene3.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide })));
    camera.fov = PANO.fov;
    camera.updateProjectionMatrix();
  } else {
    mode = 'room';
    const { buildClassroom } = await import('./vr/classroom');
    room = buildClassroom(renderer, scene3);
    camera.fov = 70;
    camera.updateProjectionMatrix();
  }

  // Create label planes + glowing golden discovery beacons for each hotspot
  const beaconGeo = new THREE.RingGeometry(0.18, 0.25, 32);
  opts.hotspots.forEach((h) => {
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.185),
      new THREE.MeshBasicMaterial({ map: captionTexture(h.text), transparent: true, opacity: 0, depthTest: false }),
    );
    plane.renderOrder = 3;
    scene3.add(plane);
    h.plane = plane;

    const beacon = new THREE.Mesh(
      beaconGeo,
      new THREE.MeshBasicMaterial({ color: 0xf2b544, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthTest: false }),
    );
    beacon.renderOrder = 2;
    scene3.add(beacon);
    h.beacon = beacon;
  });

  // Reusable scratch objects (zero per-frame GC allocation!)
  const tmp = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const ndc = new THREE.Vector2();
  const raycaster = new THREE.Raycaster();
  const autoPathYaws = [0, 0, 0, 0, 0];
  const autoPathPitches = [0, 0, 0, 0, 0];

  const syncStaticHotspots = () => {
    if (mode === 'sphere') {
      opts.hotspots.forEach((h, i) => {
        const s = SPHERE_SPOTS[h.id];
        const phi = (s.u - 0.5) * Math.PI * 2;
        const theta = s.v * Math.PI;
        h.dir.set(Math.sin(phi) * Math.sin(theta), Math.cos(theta), -Math.cos(phi) * Math.sin(theta)).normalize();
        const r = 12;
        h.beacon!.position.copy(h.dir).multiplyScalar(r);
        h.beacon!.scale.setScalar(2.4);
        h.beacon!.lookAt(0, 0, 0);
        h.plane!.position.copy(h.dir).multiplyScalar(r * 0.92);
        h.plane!.position.y += 1.35;
        h.plane!.scale.setScalar(3.4);
        h.plane!.lookAt(0, 0, 0);
        autoPathYaws[i + 1] = phi / DEG;
        autoPathPitches[i + 1] = Math.max(-22, Math.min(22, (0.5 - s.v) * 140));
      });
    } else if (mode === 'pano') {
      opts.hotspots.forEach((h, i) => {
        const s = PANO_SPOTS[h.id];
        const yawR = (s.u - 0.5) * PANO.arc * DEG;
        const y = (0.5 - s.v) * panoH;
        tmp.set(Math.sin(yawR) * PANO.radius, y, -Math.cos(yawR) * PANO.radius);
        h.dir.copy(tmp).normalize();
        h.beacon!.position.copy(tmp).multiplyScalar(0.86);
        h.beacon!.scale.setScalar(1.8);
        h.beacon!.lookAt(0, 0, 0);
        const ly = yawR * 0.8;
        h.plane!.position.set(Math.sin(ly) * PANO.radius * 0.82, y * 0.82 + (h.id === 'schedule' ? 1.5 : 1.1), -Math.cos(ly) * PANO.radius * 0.82);
        h.plane!.scale.setScalar(3.2);
        h.plane!.lookAt(0, 0, 0);
        autoPathYaws[i + 1] = yawR / DEG;
        autoPathPitches[i + 1] = 0;
      });
    }
  };
  syncStaticHotspots();

  const updateRoomHotspots = () => {
    if (!room) return;
    opts.hotspots.forEach((h, i) => {
      room!.targets[h.id].getWorldPosition(tmp);
      h.dir.copy(tmp).normalize();
      h.beacon!.position.copy(tmp);
      h.beacon!.lookAt(0, 0, 0);
      h.plane!.position.copy(tmp).add(new THREE.Vector3(0, h.id === 'schedule' ? 0.78 : 0.32, 0));
      h.plane!.lookAt(0, 0, 0);
      autoPathYaws[i + 1] = Math.atan2(h.dir.x, -h.dir.z) / DEG;
      autoPathPitches[i + 1] = -8;
    });
  };

  let yaw = 0;
  let pitch = 0;
  let tYaw = 0;
  let tPitch = 0;
  let velYaw = 0;
  let velPitch = 0;
  let dwell = 0;
  let dwellId = '';
  let clockT = 0;
  let stereo: { setSize(w: number, h: number): void; render(s: THREE.Scene, c: THREE.Camera): void } | null = null;

  const revealHotspot = (h: VrHotspot) => {
    if (h.found) return;
    opts.onFound(h);
    if (h.plane) gsap.to(h.plane.material as THREE.MeshBasicMaterial, { opacity: 1, duration: 0.55 });
    if (h.beacon) gsap.to(h.beacon.material as THREE.MeshBasicMaterial, { opacity: 0.15, duration: 0.55 });
  };

  const view: View = {
    scene: scene3,
    camera,
    tick: (dt) => {
      clockT += dt;
      if (mode === 'room' && room) {
        room.update(clockT);
        updateRoomHotspots();
      }

      // Gentle pulse on undiscovered discovery beacons
      const pulse = 1 + Math.sin(clockT * 3.4) * 0.14;
      for (let i = 0; i < opts.hotspots.length; i++) {
        const h = opts.hotspots[i];
        if (!h.found && h.beacon) {
          const base = mode === 'sphere' ? 2.4 : mode === 'pano' ? 1.8 : 1;
          h.beacon.scale.setScalar(base * pulse);
        }
      }

      const progress = opts.getProgress();
      const idle = performance.now() - opts.getLastInteract() > 2600;
      if (idle && !opts.isGyro() && !renderer.xr.isPresenting && !isReduced()) {
        const k = range(progress, 0.08, 0.9);
        const segs = autoPathYaws.length - 1;
        const seg = Math.min(segs - 1, Math.floor(k * segs));
        const f = k * segs - seg;
        const sm = f * f * (3 - 2 * f);
        tYaw = autoPathYaws[seg] + (autoPathYaws[seg + 1] - autoPathYaws[seg]) * sm;
        tPitch = autoPathPitches[seg] + (autoPathPitches[seg + 1] - autoPathPitches[seg]) * sm;
        velYaw *= 0.85;
        velPitch *= 0.85;
      } else {
        // Apply inertial glide after releasing finger/mouse drag
        tYaw += velYaw * dt;
        tPitch += velPitch * dt;
        const damp = Math.exp(-5.5 * dt);
        velYaw *= damp;
        velPitch *= damp;
      }

      if (mode === 'pano') {
        const halfH = Math.atan((Math.tan((PANO.fov / 2) * DEG) * innerWidth) / innerHeight) / DEG;
        const maxYaw = Math.max(0, PANO.arc / 2 - halfH);
        tYaw = Math.max(-maxYaw, Math.min(maxYaw, tYaw));
        tPitch = 0;
      } else {
        tPitch = Math.max(-36, Math.min(36, tPitch));
      }

      const follow = Math.min(1, dt * 6);
      yaw += (tYaw - yaw) * follow;
      pitch += (tPitch - pitch) * follow;
      camera.rotation.y = -yaw * DEG;
      camera.rotation.x = pitch * DEG;

      // Gaze dwell discovery
      const cam = renderer.xr.isPresenting ? renderer.xr.getCamera() : camera;
      cam.getWorldDirection(fwd);
      let target: VrHotspot | null = null;
      const cone = (mode === 'room' ? 12 : 18) * DEG;
      for (let i = 0; i < opts.hotspots.length; i++) {
        const h = opts.hotspots[i];
        if (!h.found && fwd.angleTo(h.dir) < cone) {
          target = h;
          break;
        }
      }
      if (target && progress > 0.06 && progress < 0.92) {
        dwell = dwellId === target.id ? dwell + dt : 0;
        dwellId = target.id;
        if (dwell > 1.0) revealHotspot(target);
      } else {
        dwell = 0;
        dwellId = '';
      }
      opts.reticle.style.setProperty('--fill', `${Math.min(1, dwell / 1.0) * 360}deg`);
      opts.reticle.classList.toggle('is-target', !!target);
    },
  };

  return {
    view,
    camera,
    dragDelta(dx, dy) {
      const sens = innerWidth < 820 ? 0.22 : 0.14;
      tYaw -= dx * sens;
      tPitch = Math.max(-36, Math.min(36, tPitch + dy * sens));
      velYaw = -dx * sens * 8;
      velPitch = dy * sens * 8;
    },
    tapPick(clientX, clientY) {
      ndc.set((clientX / innerWidth) * 2 - 1, -(clientY / innerHeight) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      for (let i = 0; i < opts.hotspots.length; i++) {
        const h = opts.hotspots[i];
        if (raycaster.ray.direction.angleTo(h.dir) < 16 * DEG) revealHotspot(h);
      }
    },
    setGyroAngles(yawDeg, pitchDeg) {
      tYaw = yawDeg;
      tPitch = Math.max(-36, Math.min(36, pitchDeg));
      velYaw = velPitch = 0;
    },
    async toggleCardboard() {
      if (!stereo) {
        const { StereoEffect } = await import('three/addons/effects/StereoEffect.js');
        stereo = new StereoEffect(renderer);
        stereo.setSize(innerWidth, innerHeight);
      }
      const on = !view.render;
      view.render = on ? () => stereo!.render(scene3, camera) : undefined;
      if (!on) renderer.setSize(innerWidth, innerHeight);
      return on;
    },
    disableCardboard() {
      if (view.render) {
        view.render = undefined;
        renderer.setSize(innerWidth, innerHeight);
      }
    },
    async enterWebXr() {
      const xr = (navigator as Navigator & { xr?: XRSystem }).xr;
      if (!xr) return;
      const session = await xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
      opts.hotspots.forEach((h) => h.plane && ((h.plane.material as THREE.MeshBasicMaterial).opacity = h.found ? 1 : 0.35));
      await renderer.xr.setSession(session);
    },
  };
}
