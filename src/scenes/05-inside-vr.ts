import { gsap } from 'gsap';
import type { Scene } from '../core/scroll';
import { range } from '../core/scroll';
import { ASSETS } from '../core/assets';
import { play, type Handle } from '../core/audio';
import { setView } from '../core/three-stage';
import { letterbox, ripple } from '../core/film-ui';
import { caption, narrationBeat, stopNarration } from '../core/subtitles';
import { addSticker } from '../core/state';
import { holdAutoPlay } from '../core/autoplay';
import type { VrController, VrHotspot } from './05-inside-vr-3d';

const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);

export function insideVr(): Scene {
  const hotspots: VrHotspot[] = [
    { id: 'adam', text: 'آدم مركّز في التلوين', found: false, dir: { x: 0, y: 0, z: -1 } as VrHotspot['dir'] },
    { id: 'schedule', text: 'الجدول البصري: بعد الرسم… الفسحة', found: false, dir: { x: 0, y: 0, z: -1 } as VrHotspot['dir'] },
    { id: 'teacher', text: 'المعلمة بتشاور على الباب', found: false, dir: { x: 0, y: 0, z: -1 } as VrHotspot['dir'] },
  ];

  let ctrl: VrController | null = null;
  let loading: Promise<void> | null = null;
  let isActive = false;
  let progress = 0;
  let lastP = 0;
  let vrBed: Handle | null = null;
  const inside = narrationBeat(
    ASSETS.audio.narration.n05,
    ASSETS.subtitles.n05,
    ['دلوقتي… إنت جوّه الحكاية.', 'بص حواليك.', 'آدم… مركّز في التلوين.', 'الجدول على الحيطة… بيقولك إيه اللي جاي.', 'والمعلمة… بتشاور على الباب!', 'هنا، كل حاجة… بتتشاف.'],
    0.04,
  );

  // Look & touch drag state (uses manual clientX/clientY deltas so mobile touch works 100%!)
  let lastInteract = 0;
  let dragging = false;
  let dragMoved = 0;
  let prevX = 0;
  let prevY = 0;
  let gyro = false;
  let alpha0: number | null = null;
  let gyroHandler: ((e: DeviceOrientationEvent) => void) | null = null;

  // DOM
  let lens: SVGGElement[] = [];
  let lensMobile: HTMLElement;
  let hud: HTMLElement;
  let reticle: HTMLElement;
  let counter: HTMLElement;
  let hint: HTMLElement;
  let blackout: HTMLElement;
  let xrBtn: HTMLButtonElement;
  let cbBtn: HTMLButtonElement;
  let stage: HTMLElement;

  const foundCount = () => hotspots.filter((h) => h.found).length;

  function markFound(h: VrHotspot) {
    if (h.found) return;
    h.found = true;
    addSticker(`vr-${h.id}`);
    ripple(innerWidth / 2, innerHeight / 2, 2);
    counter.textContent = `شفت ${toAr(foundCount())} من ${toAr(hotspots.length)}`;
    caption(h.text, 2800);
    if (foundCount() === hotspots.length) setTimeout(() => caption('شفت كل حاجة… كمّل السكرول', 3000), 3000);
  }

  function ensure3D(): Promise<void> {
    if (ctrl) return Promise.resolve();
    if (!loading) {
      loading = import('./05-inside-vr-3d')
        .then(async (m) => {
          const THREE = await import('three');
          hotspots.forEach((h) => (h.dir = new THREE.Vector3(0, 0, -1)));
          return m.createVrController({
            hotspots,
            getProgress: () => progress,
            getLastInteract: () => lastInteract,
            isGyro: () => gyro,
            reticle,
            onFound: markFound,
          });
        })
        .then((c) => {
          ctrl = c;
          if (isActive) setView(c.view);
        });
    }
    return loading;
  }

  function onDown(e: PointerEvent) {
    if (!stage.classList.contains('is-live') || (e.target as HTMLElement).closest('button, .timeline, .controls')) return;
    dragging = true;
    dragMoved = 0;
    prevX = e.clientX;
    prevY = e.clientY;
    lastInteract = performance.now();
    holdAutoPlay(4500);
    hint.classList.add('is-gone');
  }
  function onMove(e: PointerEvent) {
    if (!dragging) return;
    const dx = e.clientX - prevX;
    const dy = e.clientY - prevY;
    prevX = e.clientX;
    prevY = e.clientY;
    dragMoved += Math.abs(dx) + Math.abs(dy);
    lastInteract = performance.now();
    ctrl?.dragDelta(dx, dy);
  }
  function onUp(e: PointerEvent) {
    if (!dragging) return;
    dragging = false;
    if (dragMoved < 8) ctrl?.tapPick(e.clientX, e.clientY);
  }

  async function enableGyro() {
    const DOE = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
    try {
      if (typeof DOE.requestPermission === 'function' && (await DOE.requestPermission()) !== 'granted') return;
    } catch {
      return;
    }
    gyro = true;
    alpha0 = null;
    hint.classList.add('is-gone');
    if (gyroHandler) window.removeEventListener('deviceorientation', gyroHandler);
    gyroHandler = (e: DeviceOrientationEvent) => {
      if (e.alpha == null || e.beta == null) return;
      if (alpha0 == null) alpha0 = e.alpha;
      const orient = ((screen.orientation?.angle ?? 0) + 360) % 360;
      const pitchBase = orient === 90 || orient === 270 ? (e.gamma ?? 0) : e.beta - 90;
      ctrl?.setGyroAngles(-(e.alpha - alpha0), pitchBase);
    };
    window.addEventListener('deviceorientation', gyroHandler);
  }

  function disableGyro() {
    gyro = false;
    if (gyroHandler) {
      window.removeEventListener('deviceorientation', gyroHandler);
      gyroHandler = null;
    }
  }

  async function toggleCardboard() {
    await ensure3D();
    if (!ctrl) return;
    const on = await ctrl.toggleCardboard();
    stage.classList.toggle('is-cardboard', on);
    cbBtn.setAttribute('aria-pressed', String(on));
    cbBtn.textContent = on ? 'اخرج من وضع الكرتون' : 'وضع النظارة الكرتون';
  }

  async function setupXr() {
    const xr = (navigator as Navigator & { xr?: XRSystem }).xr;
    if (!xr || !(await xr.isSessionSupported('immersive-vr').catch(() => false))) return;
    xrBtn.hidden = false;
    xrBtn.addEventListener('click', async () => {
      await ensure3D();
      await ctrl?.enterWebXr();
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
            <radialGradient id="soft"><stop offset="78%" stop-color="#000" stop-opacity="1"/><stop offset="100%" stop-color="#000" stop-opacity="0"/></radialGradient>
            <mask id="eyes">
              <rect width="1600" height="900" fill="#fff"/>
              <g class="eye" transform="translate(575 450)"><circle r="380" fill="url(#soft)"/></g>
              <g class="eye" transform="translate(1025 450)"><circle r="380" fill="url(#soft)"/></g>
            </mask>
          </defs>
          <rect width="1600" height="900" fill="#05040a" mask="url(#eyes)"/>
        </svg>
        <div class="vr-lens-mobile" aria-hidden="true"></div>
        <div class="vr-hud">
          <div class="vr-level">المستوى الأول · الموقف ٠٢</div>
          <div class="vr-reticle"><i></i></div>
          <div class="vr-hint">اسحب عشان تلف ٣٦٠° وتكتشف الفصل</div>
          <div class="vr-counter">شفت ٠ من ٣</div>
          <div class="vr-actions">
            <button class="btn-ghost vr-gyro" hidden>فعّل حركة التليفون</button>
            <button class="btn-ghost vr-cardboard" aria-pressed="false">وضع النظارة الكرتون</button>
            <button class="btn-gold vr-xr" hidden>ادخل الواقع الافتراضي</button>
          </div>
        </div>
        <div class="vr-black"></div>`;
      lens = [...stage.querySelectorAll<SVGGElement>('.eye')];
      lensMobile = stage.querySelector('.vr-lens-mobile')!;
      hud = stage.querySelector('.vr-hud')!;
      reticle = stage.querySelector('.vr-reticle')!;
      counter = stage.querySelector('.vr-counter')!;
      hint = stage.querySelector('.vr-hint')!;
      blackout = stage.querySelector('.vr-black')!;
      xrBtn = stage.querySelector('.vr-xr')!;
      cbBtn = stage.querySelector('.vr-cardboard')!;

      const coarse = matchMedia('(pointer: coarse)').matches;
      if (coarse) {
        hint.textContent = 'اسحب بصباعك أو حرّك تليفونك ٣٦٠°';
        const gb = stage.querySelector<HTMLButtonElement>('.vr-gyro')!;
        gb.hidden = !('DeviceOrientationEvent' in window);
        gb.addEventListener('click', () => void enableGyro().then(() => (gb.hidden = true)));
      }
      cbBtn.addEventListener('click', () => void toggleCardboard());
      void setupXr();
      window.addEventListener('pointerdown', onDown);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    preload() {
      void ensure3D();
    },
    enter() {
      isActive = true;
      void ensure3D();
      if (ctrl) setView(ctrl.view);
      letterbox.close(0.6);
      stage.classList.add('is-live');
    },
    leave() {
      isActive = false;
      stage.classList.remove('is-live', 'is-cardboard');
      disableGyro();
      vrBed?.stop(400);
      vrBed = null;
      stopNarration();
      inside.reset();
      ctrl?.disableCardboard();
      cbBtn.setAttribute('aria-pressed', 'false');
      cbBtn.textContent = 'وضع النظارة الكرتون';
    },
    update(p) {
      inside(p);
      const bedVol = range(p, 0.02, 0.12) * (1 - range(p, 0.86, 0.97));
      if (bedVol > 0 && !vrBed) vrBed = play(ASSETS.audio.scene.vrMuffled, 'roomTone', { channel: 'ambience', loop: true, volume: 0.01 });
      if (bedVol <= 0 && vrBed) {
        vrBed.stop(300);
        vrBed = null;
      }
      vrBed?.setVolume(bedVol * 0.9 * 0.55, 0);
      if (lastP < 0.02 && p >= 0.02) play(ASSETS.audio.scene.whoosh, null, { volume: 0.5 });
      progress = p;
      const open = range(p, 0.0, 0.08) * (1 - range(p, 0.9, 0.97));
      lens.forEach((e, i) => e.setAttribute('transform', `translate(${i ? 1025 : 575} 450) scale(${Math.max(0.0001, open)})`));
      lensMobile.style.setProperty('--open', `${Math.max(0.01, open) * 100}%`);
      gsap.set(hud, { opacity: range(p, 0.06, 0.1) * (1 - range(p, 0.88, 0.9)) });
      gsap.set(blackout, { opacity: 0 });
      if (lastP < 0.04 && p >= 0.04) caption('دلوقتي إنت جوه الحكاية.', 2600);
      lastP = p;
    },
  };
}
