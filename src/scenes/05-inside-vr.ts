import * as THREE from 'three';
import { gsap } from 'gsap';
import { StereoEffect } from 'three/addons/effects/StereoEffect.js';
import type { Scene } from '../core/scroll';
import { range } from '../core/scroll';
import { ASSETS, exists, url } from '../core/assets';
import { play, type Handle } from '../core/audio';
import { getRenderer, setView, type View } from '../core/three-stage';
import { letterbox, ripple } from '../core/film-ui';
import { caption, narrationBeat, stopNarration } from '../core/subtitles';
import { addSticker } from '../core/state';
import { isReduced } from '../core/motion';
import { buildClassroom, type Classroom } from './vr/classroom';

const DEG = Math.PI / 180;
interface Hotspot {
  id: 'adam' | 'schedule' | 'teacher';
  text: string;
  found: boolean;
  /** direction from the viewer (origin) to the target, updated every frame */
  dir: THREE.Vector3;
  plane?: THREE.Mesh;
}
const HOTSPOTS: Hotspot[] = [
  { id: 'adam', text: 'آدم مركّز في التلوين', found: false, dir: new THREE.Vector3(0, 0, -1) },
  { id: 'schedule', text: 'الجدول البصري: بعد الرسم… الفسحة', found: false, dir: new THREE.Vector3(0, 0, -1) },
  { id: 'teacher', text: 'المعلمة بتشاور على الباب', found: false, dir: new THREE.Vector3(0, 0, -1) },
];
/**
 * The painted classroom (same film look as the rest of the site) wraps a cylinder around the viewer.
 * Where each thing sits in that picture, as fractions of its width and height.
 */
const PANO = { arc: 120, fov: 48, radius: 10 };
const PANO_SPOTS: Record<Hotspot['id'], { u: number; v: number }> = {
  adam: { u: 0.45, v: 0.56 },
  schedule: { u: 0.73, v: 0.3 },
  teacher: { u: 0.865, v: 0.42 },
};
/** yaw in degrees of a direction: 0 = straight ahead (-Z), positive = to the right */
const yawOf = (d: THREE.Vector3) => Math.atan2(d.x, -d.z) / DEG;

function captionTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 200;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(11,10,18,0.82)';
  g.beginPath();
  g.roundRect(8, 8, 1008, 184, 40);
  g.fill();
  g.strokeStyle = '#f2b544';
  g.lineWidth = 4;
  g.stroke();
  g.fillStyle = '#f7e3b5';
  g.font = '500 62px "IBM Plex Sans Arabic", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.direction = 'rtl';
  g.fillText(text, 512, 104);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function insideVr(): Scene {
  let view: View;
  let camera: THREE.PerspectiveCamera;
  let scene3: THREE.Scene;
  let stereo: StereoEffect | null = null;
  let room: Classroom;
  let built = false;
  let pano = false;
  let panoH = 0;
  let progress = 0;
  let lastP = 0;
  let vrBed: Handle | null = null;
  const inside = narrationBeat(ASSETS.audio.narration.n05, ASSETS.subtitles.n05, ["دلوقتي… إنت جوّه الحكاية.", "بص حواليك.", "آدم… مركّز في التلوين.", "الجدول على الحيطة… بيقولك إيه اللي جاي.", "والمعلمة… بتشاور على الباب!", "هنا، كل حاجة… بتتشاف."], 0.04);

  // look state
  let yaw = 0;
  let pitch = 0;
  let tYaw = 0;
  let tPitch = 0;
  let lastInteract = 0;
  let dragging = false;
  let gyro = false;
  let alpha0: number | null = null;
  let dwell = 0;
  let dwellId = '';

  // DOM
  let lens: SVGGElement[] = [];
  let hud: HTMLElement;
  let reticle: HTMLElement;
  let counter: HTMLElement;
  let hint: HTMLElement;
  let blackout: HTMLElement;
  let xrBtn: HTMLButtonElement;
  let stage: HTMLElement;

  const found = () => HOTSPOTS.filter((h) => h.found).length;

  function markFound(h: Hotspot) {
    if (h.found) return;
    h.found = true;
    addSticker(`vr-${h.id}`);
    play(ASSETS.audio.scene.chime, 'chime', { volume: 0.7 });
    ripple(innerWidth / 2, innerHeight / 2, 2);
    if (h.plane) gsap.to((h.plane.material as THREE.MeshBasicMaterial), { opacity: 1, duration: 0.6 });
    counter.textContent = `شفت ${toAr(found())} من ${toAr(HOTSPOTS.length)}`;
    caption(h.text, 2800);
    if (found() === HOTSPOTS.length) setTimeout(() => caption('شفت كل حاجة… كمّل السكرول', 3000), 3000);
  }

  function build3D() {
    if (built) return;
    built = true;
    const renderer = getRenderer();
    scene3 = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 100);
    camera.rotation.order = 'YXZ';

    room = buildClassroom(renderer, scene3);

    // The painted panorama replaces the blocky 3D room and its toy-like children.
    void exists(ASSETS.vr.classroomPano).then((ok) => {
      if (!ok) return;
      new THREE.TextureLoader().load(url(ASSETS.vr.classroomPano), (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = THREE.RepeatWrapping;
        t.repeat.x = -1;
        t.offset.x = 1;
        t.anisotropy = 8;
        const img = t.image as HTMLImageElement;
        const arc = PANO.arc * DEG;
        panoH = (PANO.radius * arc * img.height) / img.width;
        const geo = new THREE.CylinderGeometry(PANO.radius, PANO.radius, panoH, 96, 1, true, Math.PI - arc / 2, arc);
        const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide }));
        scene3.add(mesh);
        scene3.background = new THREE.Color('#0b0a12');
        room.root.visible = false;
        camera.fov = PANO.fov;
        camera.updateProjectionMatrix();
        pano = true;
      });
    });

    // A real 360° photo/render, if the team adds one, replaces the 3D room.
    void exists(ASSETS.vr.classroom360).then((ok) => {
      if (!ok) return;
      new THREE.TextureLoader().load(url(ASSETS.vr.classroom360), (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        const geo = new THREE.SphereGeometry(50, 64, 40);
        geo.scale(-1, 1, 1);
        scene3.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t })));
        room.root.visible = false;
      });
    });

    HOTSPOTS.forEach((h) => {
      const plane = new THREE.Mesh(
        new THREE.PlaneGeometry(0.9, 0.176),
        new THREE.MeshBasicMaterial({ map: captionTexture(h.text), transparent: true, opacity: 0, depthTest: false }),
      );
      plane.renderOrder = 2;
      scene3.add(plane);
      h.plane = plane;
    });
    const tmp = new THREE.Vector3();
    const placeHotspots = () => {
      if (pano) {
        HOTSPOTS.forEach((h) => {
          const s = PANO_SPOTS[h.id];
          const yawR = (s.u - 0.5) * PANO.arc * DEG;
          const y = (0.5 - s.v) * panoH;
          tmp.set(Math.sin(yawR) * PANO.radius, y, -Math.cos(yawR) * PANO.radius);
          h.dir.copy(tmp).normalize();
          // the label sits a little towards the middle so it is never cut by the edge of the picture
          const ly = yawR * 0.8;
          h.plane!.position.set(Math.sin(ly) * PANO.radius * 0.82, y * 0.82 + (h.id === 'schedule' ? 1.5 : 1.1), -Math.cos(ly) * PANO.radius * 0.82);
          h.plane!.scale.setScalar(3.2);
          h.plane!.lookAt(0, 0, 0);
        });
        return;
      }
      HOTSPOTS.forEach((h) => {
        room.targets[h.id].getWorldPosition(tmp);
        h.dir.copy(tmp).normalize();
        h.plane!.position.copy(tmp).add(new THREE.Vector3(0, h.id === 'schedule' ? 0.78 : 0.32, 0));
        h.plane!.lookAt(0, 0, 0);
      });
    };
    let clockT = 0;

    view = {
      scene: scene3,
      camera,
      tick: (dt) => {
        clockT += dt;
        room.update(clockT);
        placeHotspots();
        // Auto-pan with scroll when the visitor isn't looking around themselves.
        const idle = performance.now() - lastInteract > 2200;
        if (idle && !gyro && !renderer.xr.isPresenting && !isReduced()) {
          const k = range(progress, 0.1, 0.88);
          const path = [0, ...HOTSPOTS.map((h) => yawOf(h.dir)), 0];
          const seg = Math.min(path.length - 2, Math.floor(k * (path.length - 1)));
          const f = k * (path.length - 1) - seg;
          const ease = f * f * (3 - 2 * f);
          tYaw = path[seg] + (path[seg + 1] - path[seg]) * ease;
          tPitch = -10;
        }
        if (pano) {
          const halfH = Math.atan((Math.tan((PANO.fov / 2) * DEG) * innerWidth) / innerHeight) / DEG;
          const maxYaw = Math.max(0, PANO.arc / 2 - halfH);
          tYaw = Math.max(-maxYaw, Math.min(maxYaw, tYaw));
          tPitch = 0;
        }
        yaw += (tYaw - yaw) * Math.min(1, dt * 4);
        pitch += (tPitch - pitch) * Math.min(1, dt * 4);
        camera.rotation.y = -yaw * DEG;
        camera.rotation.x = pitch * DEG;

        // Gaze: which hotspot is under the reticle?
        const cam = renderer.xr.isPresenting ? renderer.xr.getCamera() : camera;
        const fwd = new THREE.Vector3();
        cam.getWorldDirection(fwd);
        let target: Hotspot | null = null;
        for (const h of HOTSPOTS) if (!h.found && fwd.angleTo(h.dir) < (pano ? 24 : 10) * DEG) target = h;
        if (target && progress > 0.08 && progress < 0.9) {
          dwell = dwellId === target.id ? dwell + dt : 0;
          dwellId = target.id;
          if (dwell > 1.2) markFound(target);
        } else {
          dwell = 0;
          dwellId = '';
        }
        reticle.style.setProperty('--fill', `${Math.min(1, dwell / 1.2) * 360}deg`);
        reticle.classList.toggle('is-target', !!target);
      },
    };
  }

  function onDown(e: PointerEvent) {
    if (!stage.classList.contains('is-live') || (e.target as HTMLElement).closest('button')) return;
    dragging = true;
    lastInteract = performance.now();
    hint.classList.add('is-gone');
  }
  function onMove(e: PointerEvent) {
    if (!dragging) return;
    lastInteract = performance.now();
    tYaw -= e.movementX * 0.12;
    tPitch = Math.max(-75, Math.min(75, tPitch + e.movementY * 0.12));
  }
  function onUp(e: PointerEvent) {
    if (!dragging) return;
    dragging = false;
    // A click (no real drag) on a hotspot also finds it.
    if (Math.abs(e.movementX) < 2 && camera) {
      const ndc = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      const ray = new THREE.Raycaster();
      ray.setFromCamera(ndc, camera);
      for (const h of HOTSPOTS) if (ray.ray.direction.angleTo(h.dir) < 12 * DEG) markFound(h);
    }
  }

  async function enableGyro() {
    const DOE = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
    try {
      if (typeof DOE.requestPermission === 'function' && (await DOE.requestPermission()) !== 'granted') return;
    } catch {
      return;
    }
    gyro = true;
    hint.classList.add('is-gone');
    window.addEventListener('deviceorientation', (e) => {
      if (e.alpha == null || e.beta == null) return;
      if (alpha0 == null) alpha0 = e.alpha;
      tYaw = -(e.alpha - alpha0);
      tPitch = Math.max(-75, Math.min(75, e.beta - 90));
    });
  }

  function toggleCardboard(btn: HTMLButtonElement) {
    const r = getRenderer();
    if (!stereo) {
      stereo = new StereoEffect(r);
      stereo.setSize(innerWidth, innerHeight);
    }
    const on = !view.render;
    view.render = on ? () => stereo!.render(scene3, camera) : undefined;
    if (!on) r.setSize(innerWidth, innerHeight);
    stage.classList.toggle('is-cardboard', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = on ? 'اخرج من وضع الكرتون' : 'وضع النظارة الكرتون';
  }

  async function setupXr() {
    const xr = (navigator as Navigator & { xr?: XRSystem }).xr;
    if (!xr || !(await xr.isSessionSupported('immersive-vr').catch(() => false))) return;
    xrBtn.hidden = false;
    xrBtn.addEventListener('click', async () => {
      const r = getRenderer();
      const session = await xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
      HOTSPOTS.forEach((h) => h.plane && ((h.plane.material as THREE.MeshBasicMaterial).opacity = h.found ? 1 : 0.35));
      await r.xr.setSession(session);
    });
  }

  return {
    id: '05',
    title: 'جوه الواقع الافتراضي',
    vh: 5,
    chapter: true,
    build(s) {
      stage = s;
      stage.classList.add('vr');
      stage.innerHTML = `
        <svg class="vr-lens" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <radialGradient id="soft"><stop offset="76%" stop-color="#000" stop-opacity="1"/><stop offset="100%" stop-color="#000" stop-opacity="0"/></radialGradient>
            <mask id="eyes">
              <rect width="1600" height="900" fill="#fff"/>
              <g class="eye" transform="translate(575 450)"><circle r="360" fill="url(#soft)"/></g>
              <g class="eye" transform="translate(1025 450)"><circle r="360" fill="url(#soft)"/></g>
            </mask>
          </defs>
          <rect width="1600" height="900" fill="#05040a" mask="url(#eyes)"/>
        </svg>
        <div class="vr-hud">
          <div class="vr-level">المستوى الأول · الموقف ٠٢</div>
          <div class="vr-reticle"><i></i></div>
          <div class="vr-hint">اسحب عشان تبص حواليك</div>
          <div class="vr-counter">شفت ٠ من ٣</div>
          <div class="vr-actions">
            <button class="btn-ghost vr-gyro" hidden>فعّل حركة التليفون</button>
            <button class="btn-ghost vr-cardboard" aria-pressed="false">وضع النظارة الكرتون</button>
            <button class="btn-gold vr-xr" hidden>ادخل الواقع الافتراضي</button>
          </div>
        </div>
        <div class="vr-black"></div>`;
      lens = [...stage.querySelectorAll<SVGGElement>('.eye')];
      hud = stage.querySelector('.vr-hud')!;
      reticle = stage.querySelector('.vr-reticle')!;
      counter = stage.querySelector('.vr-counter')!;
      hint = stage.querySelector('.vr-hint')!;
      blackout = stage.querySelector('.vr-black')!;
      xrBtn = stage.querySelector('.vr-xr')!;
      const coarse = matchMedia('(pointer: coarse)').matches;
      if (coarse) {
        hint.textContent = 'حرّك تليفونك أو اسحب بصباعك';
        const gb = stage.querySelector<HTMLButtonElement>('.vr-gyro')!;
        gb.hidden = !('DeviceOrientationEvent' in window);
        gb.addEventListener('click', () => void enableGyro().then(() => (gb.hidden = true)));
      }
      const cb = stage.querySelector<HTMLButtonElement>('.vr-cardboard')!;
      cb.addEventListener('click', () => toggleCardboard(cb));
      void setupXr();
      window.addEventListener('pointerdown', onDown);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    preload() {
      build3D();
    },
    enter() {
      build3D();
      setView(view);
      letterbox.close(0.6);
      stage.classList.add('is-live');
    },
    leave() {
      stage.classList.remove('is-live');
      vrBed?.stop(400);
      vrBed = null;
      stopNarration();
      inside.reset();
      if (view?.render) toggleCardboard(stage.querySelector('.vr-cardboard')!);
      // going on: the film's dissolve fades the 3D view out and stops it (core/transitions)
    },
    update(p) {
      inside(p);
      const bedVol = range(p, 0.02, 0.12) * (1 - range(p, 0.86, 0.97));
      if (bedVol > 0 && !vrBed) vrBed = play(ASSETS.audio.scene.vrMuffled, 'roomTone', { channel: 'ambience', loop: true, volume: 0.01 });
      if (bedVol <= 0 && vrBed) {
        vrBed.stop(300);
        vrBed = null;
      }
      vrBed?.setVolume(bedVol * 0.9 * 0.55, 150);
      if (lastP < 0.02 && p >= 0.02) play(ASSETS.audio.scene.whoosh, null, { volume: 0.5 });
      progress = p;
      // eyes open (0–8%) and close (90–97%)
      const open = range(p, 0.0, 0.08) * (1 - range(p, 0.9, 0.97));
      lens.forEach((e, i) => e.setAttribute('transform', `translate(${i ? 1025 : 575} 450) scale(${Math.max(0.0001, open)})`));
      gsap.set(hud, { opacity: range(p, 0.06, 0.1) * (1 - range(p, 0.88, 0.9)) });
      // no blackout at the end: the film's dissolve carries us into the next scene
      gsap.set(blackout, { opacity: 0 });
      if (lastP < 0.04 && p >= 0.04) caption('دلوقتي إنت جوه الحكاية.', 2600);
      lastP = p;
    },
  };
}

const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);
