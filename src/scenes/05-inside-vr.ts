import * as THREE from 'three';
import { gsap } from 'gsap';
import { StereoEffect } from 'three/addons/effects/StereoEffect.js';
import type { Scene } from '../core/scroll';
import { range } from '../core/scroll';
import { ASSETS, exists, placeholderTag, url } from '../core/assets';
import { play } from '../core/audio';
import { getRenderer, setView, type View } from '../core/three-stage';
import { letterbox, ripple } from '../core/film-ui';
import { caption } from '../core/subtitles';
import { addSticker } from '../core/state';
import { isReduced } from '../core/motion';

const DEG = Math.PI / 180;
interface Hotspot {
  id: string;
  yaw: number;
  pitch: number;
  text: string;
  found: boolean;
  plane?: THREE.Mesh;
}
const HOTSPOTS: Hotspot[] = [
  { id: 'adam', yaw: -28, pitch: -12, text: 'آدم مركّز في التلوين', found: false },
  { id: 'schedule', yaw: 46, pitch: 4, text: 'الجدول البصري: بعد الرسم… الفسحة', found: false },
  { id: 'teacher', yaw: 104, pitch: -2, text: 'المعلمة بتشاور على الباب', found: false },
];

/** yaw 0 = straight ahead (-Z), positive = to the right. */
const dirFrom = (yawDeg: number, pitchDeg: number) =>
  new THREE.Vector3(Math.sin(yawDeg * DEG) * Math.cos(pitchDeg * DEG), Math.sin(pitchDeg * DEG), -Math.cos(yawDeg * DEG) * Math.cos(pitchDeg * DEG));

// ------------------------------------------------------------ painted equirect stand-in
function paintClassroom(): HTMLCanvasElement {
  const W = 2048;
  const H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  // equirect: u = (yaw - 90°)/360 mod 1 ; v = (90° - pitch)/180
  const X = (yaw: number) => ((((yaw - 90) / 360) % 1) + 1) % 1 * W;
  const Y = (pitch: number) => ((90 - pitch) / 180) * H;

  g.fillStyle = '#f3e6cc';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#fbf3e3';
  g.fillRect(0, 0, W, Y(35));
  g.fillStyle = '#e7cfa2';
  g.fillRect(0, Y(-20), W, H);
  g.fillStyle = '#d9b98a';
  g.fillRect(0, Y(-18), W, 12);
  g.strokeStyle = '#d8bb88';
  g.lineWidth = 3;
  for (let i = 0; i < 40; i++) {
    g.beginPath();
    g.moveTo((i / 40) * W, Y(-20));
    g.lineTo((i / 40) * W, H);
    g.stroke();
  }

  const rect = (yaw: number, pitch: number, wDeg: number, hDeg: number, fill: string, r = 10) => {
    const x = X(yaw) - (wDeg / 360) * W * 0.5;
    const y = Y(pitch) - (hDeg / 180) * H * 0.5;
    const w = (wDeg / 360) * W;
    const h = (hDeg / 180) * H;
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
    return { x, y, w, h };
  };
  const text = (s: string, yaw: number, pitch: number, size: number, color: string, font = 'IBM Plex Sans Arabic') => {
    g.fillStyle = color;
    g.font = `${size}px "${font}", sans-serif`;
    g.textAlign = 'center';
    g.direction = 'rtl';
    g.fillText(s, X(yaw), Y(pitch));
  };
  const person = (yaw: number, pitch: number, s: number, skin: string, shirt: string, hair: string) => {
    const x = X(yaw);
    const y = Y(pitch);
    g.fillStyle = shirt;
    g.beginPath();
    g.roundRect(x - 26 * s, y, 52 * s, 64 * s, 20 * s);
    g.fill();
    g.fillStyle = skin;
    g.beginPath();
    g.arc(x, y - 22 * s, 26 * s, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = hair;
    g.beginPath();
    g.ellipse(x, y - 36 * s, 26 * s, 14 * s, 0, Math.PI, 0);
    g.fill();
  };

  // board (front)
  rect(0, 10, 70, 26, '#8c6a3e', 14);
  rect(0, 10, 66, 22, '#3f6b57', 10);
  text('الحصة الثالثة', 0, 14, 44, '#e8f3ec', 'Aref Ruqaa');
  text('نرسم حيوان من المكعبات', 0, 5, 30, '#cfe5d8');
  // visual schedule (right)
  rect(46, 6, 22, 30, '#ffffff', 12);
  text('جدول اليوم', 46, 17, 24, '#6b4f2a');
  rect(46, 9, 18, 6, '#fde7b5', 8);
  rect(46, 2, 18, 6, '#d9ecff', 8);
  rect(46, -5, 18, 6, '#e1f5ee', 8);
  text('رسم', 46, 7.5, 20, '#6b4f2a');
  text('فسحة', 46, 0.5, 20, '#185fa5');
  text('غدا', 46, -6.5, 20, '#085041');
  // window (left)
  rect(-82, 10, 34, 30, '#8c6a3e', 8);
  rect(-82, 10, 30, 26, '#cfe8f3', 6);
  // door + exit (behind right)
  rect(150, -4, 22, 34, '#a0673a', 8);
  rect(150, 18, 14, 5, '#1d9e75', 6);
  text('خروج', 150, 16.6, 22, '#ffffff');
  // desks + kids
  [-60, -28, 10, 60, -120, 200].forEach((yaw, i) => {
    rect(yaw, -16, 20, 3, '#b9874d', 4);
    const colors = ['#d97aa6', '#4f7fd1', '#7bbf8e', '#f2b544', '#7f77dd', '#e0403a'];
    person(yaw, -9, 1.1, ['#e8b48c', '#c99470', '#f0c39e', '#b07d5b'][i % 4], colors[i], '#2d1e14');
  });
  // Adam's red car drawing
  rect(-28, -17.5, 7, 2.4, '#ffffff', 3);
  rect(-28, -17.5, 4, 1.2, '#e0403a', 6);
  // teacher (standing)
  person(104, 2, 1.7, '#e8b48c', '#3f6b57', '#1e1611');
  g.strokeStyle = '#e8b48c';
  g.lineWidth = 14;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(X(104) + 30, Y(-2));
  g.lineTo(X(120), Y(4));
  g.stroke();
  return c;
}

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
  let built = false;
  let progress = 0;
  let lastP = 0;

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
    play(null, 'chime', { volume: 0.7 });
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
    camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.1, 200);
    camera.rotation.order = 'YXZ';

    const geo = new THREE.SphereGeometry(50, 64, 40);
    geo.scale(-1, 1, 1);
    const tex = new THREE.CanvasTexture(paintClassroom());
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const mat = new THREE.MeshBasicMaterial({ map: tex });
    scene3.add(new THREE.Mesh(geo, mat));

    // Real 360 image, if present.
    void exists(ASSETS.vr.classroom360).then((ok) => {
      if (!ok) {
        placeholderTag(ASSETS.vr.classroom360, stage);
        return;
      }
      new THREE.TextureLoader().load(url(ASSETS.vr.classroom360), (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        mat.map = t;
        mat.needsUpdate = true;
      });
    });

    HOTSPOTS.forEach((h) => {
      const plane = new THREE.Mesh(
        new THREE.PlaneGeometry(6, 1.17),
        new THREE.MeshBasicMaterial({ map: captionTexture(h.text), transparent: true, opacity: 0, depthTest: false }),
      );
      plane.position.copy(dirFrom(h.yaw, h.pitch + 7).multiplyScalar(20));
      plane.lookAt(0, 0, 0);
      plane.renderOrder = 2;
      scene3.add(plane);
      h.plane = plane;
    });

    view = {
      scene: scene3,
      camera,
      tick: (dt) => {
        // Auto-pan with scroll when the visitor isn't looking around themselves.
        const idle = performance.now() - lastInteract > 2200;
        if (idle && !gyro && !renderer.xr.isPresenting && !isReduced()) {
          const k = range(progress, 0.1, 0.88);
          const path = [0, ...HOTSPOTS.map((h) => h.yaw), 0];
          const seg = Math.min(path.length - 2, Math.floor(k * (path.length - 1)));
          const f = k * (path.length - 1) - seg;
          const ease = f * f * (3 - 2 * f);
          tYaw = path[seg] + (path[seg + 1] - path[seg]) * ease;
          tPitch = -4;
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
        for (const h of HOTSPOTS) if (!h.found && fwd.angleTo(dirFrom(h.yaw, h.pitch)) < 9 * DEG) target = h;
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
      for (const h of HOTSPOTS) if (ray.ray.direction.angleTo(dirFrom(h.yaw, h.pitch)) < 12 * DEG) markFound(h);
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
    leave(dir) {
      stage.classList.remove('is-live');
      if (view?.render) toggleCardboard(stage.querySelector('.vr-cardboard')!);
      if (dir > 0) setView(null);
    },
    update(p) {
      progress = p;
      // eyes open (0–8%) and close (90–97%)
      const open = range(p, 0.0, 0.08) * (1 - range(p, 0.9, 0.97));
      lens.forEach((e, i) => e.setAttribute('transform', `translate(${i ? 1025 : 575} 450) scale(${Math.max(0.0001, open)})`));
      gsap.set(hud, { opacity: range(p, 0.06, 0.1) * (1 - range(p, 0.88, 0.9)) });
      gsap.set(blackout, { opacity: range(p, 0.96, 0.99) });
      if (lastP < 0.04 && p >= 0.04) caption('دلوقتي إنت جوه الحكاية.', 2600);
      lastP = p;
    },
  };
}

const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);
