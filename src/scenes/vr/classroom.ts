import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { url } from '../../core/assets';
import { makeKid, makeTeacher, type Character } from './characters';

/**
 * A real 3D classroom (situation 02: "the bell rang and I didn't hear it").
 * PBR textures + HDRI from Poly Haven (CC0), soft shadows, a sunbeam through the windows.
 * The viewer sits at a desk; `root` is offset so the viewer's eyes are at the origin (works for WebXR 'local').
 */
export interface Classroom {
  root: THREE.Group;
  targets: Record<'adam' | 'schedule' | 'teacher', THREE.Object3D>;
  setAlarm(on: boolean): void;
  update(t: number): void;
}

const VIEWER = new THREE.Vector3(0.35, 1.05, 1.7);
const ROOM = { w: 10, d: 8, h: 3.2 };

function tex(path: string, repeat: [number, number], srgb = false): THREE.Texture {
  const t = new THREE.TextureLoader().load(url(path));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function pbr(name: string, repeat: [number, number], tint: THREE.ColorRepresentation = 0xffffff, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({
    map: tex(`textures/${name}_diff.jpg`, repeat, true),
    normalMap: tex(`textures/${name}_nor_gl.jpg`, repeat),
    roughnessMap: tex(`textures/${name}_rough.jpg`, repeat),
    color: tint,
    ...extra,
  });
}

/** Canvas → texture, with Arabic text drawn once the web fonts are ready. */
function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const paint = () => {
    draw(c.getContext('2d')!);
    t.needsUpdate = true;
  };
  paint();
  void document.fonts.ready.then(paint);
  return t;
}

const ar = (g: CanvasRenderingContext2D, text: string, x: number, y: number, font: string, color: string) => {
  g.font = font;
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.direction = 'rtl';
  g.fillText(text, x, y);
};

export function buildClassroom(renderer: THREE.WebGLRenderer, scene: THREE.Scene): Classroom {
  const root = new THREE.Group();
  root.position.copy(VIEWER).multiplyScalar(-1);
  scene.add(root);
  const characters: Character[] = [];

  // ---------------------------------------------------------------- light & environment
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMappingExposure = 1.05;
  const pmrem = new THREE.PMREMGenerator(renderer);
  new HDRLoader().load(url('hdri/empty_play_room_1k.hdr'), (hdr) => {
    scene.environment = pmrem.fromEquirectangular(hdr).texture;
    scene.environmentIntensity = 0.55;
    hdr.dispose();
  });
  scene.background = new THREE.Color(0xe9dfcf);

  const sun = new THREE.DirectionalLight(0xfff0d6, 3.2);
  sun.position.set(-9, 5.5, 1.5);
  sun.target.position.set(0, 0, -0.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -6;
  sun.shadow.camera.right = 6;
  sun.shadow.camera.top = 5;
  sun.shadow.camera.bottom = -5;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  root.add(sun, sun.target);
  root.add(new THREE.HemisphereLight(0xfff6e8, 0xc8a878, 0.9));
  // ceiling panels as soft fill
  [-2, 2].forEach((x) =>
    [-1.5, 1.5].forEach((z) => {
      const l = new THREE.PointLight(0xfff3e0, 6, 6, 1.8);
      l.position.set(x, ROOM.h - 0.2, z);
      root.add(l);
    }),
  );

  // ---------------------------------------------------------------- shell
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.d), pbr('laminate_floor_02', [4, 3.2], 0xf2e2c6));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  const wallMat = pbr('painted_plaster_wall', [3, 1.2], 0xf6e7cc, { roughness: 0.95 });
  const wall = (w: number, x: number, z: number, ry: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, ROOM.h), wallMat);
    m.position.set(x, ROOM.h / 2, z);
    m.rotation.y = ry;
    m.receiveShadow = true;
    root.add(m);
    // baseboard
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 0.02), new THREE.MeshStandardMaterial({ color: 0xc9a36f, roughness: 0.6 }));
    b.position.set(x, 0.05, z);
    b.rotation.y = ry;
    b.translateZ(0.011);
    root.add(b);
    return m;
  };
  wall(ROOM.w, 0, -ROOM.d / 2, 0);
  wall(ROOM.w, 0, ROOM.d / 2, Math.PI);
  wall(ROOM.d, -ROOM.w / 2, 0, Math.PI / 2);
  wall(ROOM.d, ROOM.w / 2, 0, -Math.PI / 2);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.d), new THREE.MeshStandardMaterial({ color: 0xfbf8f2, roughness: 1 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = ROOM.h;
  root.add(ceiling);
  [-2, 2].forEach((x) =>
    [-1.5, 1.5].forEach((z) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.03, 0.6), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4e2, emissiveIntensity: 1.4 }));
      p.position.set(x, ROOM.h - 0.02, z);
      root.add(p);
    }),
  );

  // ---------------------------------------------------------------- windows (left wall) + sunbeams
  const skyTex = canvasTex(256, 512, (g) => {
    const grd = g.createLinearGradient(0, 0, 0, 512);
    grd.addColorStop(0, '#9fd2ef');
    grd.addColorStop(0.65, '#dff1fb');
    grd.addColorStop(0.66, '#9fc48a');
    grd.addColorStop(1, '#7fae6a');
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 512);
    g.fillStyle = 'rgba(255,255,255,0.8)';
    [
      [60, 120, 40],
      [170, 80, 30],
    ].forEach(([x, y, r]) => {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.arc(x + r, y + 6, r * 0.8, 0, Math.PI * 2);
      g.fill();
    });
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xfaf7f0, roughness: 0.4 });
  [-2.2, 0.2, 2.6].forEach((z) => {
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.6), new THREE.MeshBasicMaterial({ map: skyTex, toneMapped: false }));
    glass.position.set(-ROOM.w / 2 + 0.01, 1.75, z);
    glass.rotation.y = Math.PI / 2;
    root.add(glass);
    const f = new THREE.Group();
    [
      [1.62, 0.07, 0, 0.82],
      [1.62, 0.07, 0, -0.82],
      [0.07, 1.7, 0.78, 0],
      [0.07, 1.7, -0.78, 0],
      [0.05, 1.6, 0, 0],
    ].forEach(([w, h, dz, dy]) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, w), frameMat);
      bar.position.set(-ROOM.w / 2 + 0.03, 1.75 + dy, z + dz);
      f.add(bar);
    });
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 1.7), frameMat);
    sill.position.set(-ROOM.w / 2 + 0.1, 0.93, z);
    f.add(sill);
    root.add(f);
    // a soft volumetric-looking sunbeam
    const beam = new THREE.Mesh(
      new THREE.PlaneGeometry(5.5, 1.6),
      new THREE.MeshBasicMaterial({
        map: canvasTex(256, 64, (g) => {
          const grd = g.createLinearGradient(0, 0, 256, 0);
          grd.addColorStop(0, 'rgba(255,236,190,0.28)');
          grd.addColorStop(1, 'rgba(255,236,190,0)');
          g.fillStyle = grd;
          g.fillRect(0, 0, 256, 64);
        }),
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    );
    beam.position.set(-ROOM.w / 2 + 2.6, 1.25, z);
    beam.rotation.set(0, 0, -0.5);
    root.add(beam);
  });

  // ---------------------------------------------------------------- front wall: chalkboard, clock, alarm light
  const board = new THREE.Group();
  const boardFrame = new THREE.Mesh(new RoundedBoxGeometry(3.1, 1.36, 0.06, 3, 0.02), new THREE.MeshStandardMaterial({ color: 0x9a6b3e, roughness: 0.6 }));
  board.add(boardFrame);
  const chalk = new THREE.Mesh(
    new THREE.PlaneGeometry(2.96, 1.22),
    new THREE.MeshStandardMaterial({
      roughness: 0.95,
      map: canvasTex(1480, 610, (g) => {
        g.fillStyle = '#2f5b48';
        g.fillRect(0, 0, 1480, 610);
        for (let i = 0; i < 900; i++) {
          g.fillStyle = `rgba(255,255,255,${Math.random() * 0.035})`;
          g.fillRect(Math.random() * 1480, Math.random() * 610, 40 + Math.random() * 120, 2);
        }
        ar(g, 'الحصة الثالثة', 740, 190, '700 110px "Aref Ruqaa"', '#eef6f0');
        ar(g, 'نرسم حيوان من المكعبات', 740, 360, '500 76px "IBM Plex Sans Arabic"', '#d7ebdf');
        g.strokeStyle = '#f2b544';
        g.lineWidth = 6;
        [0, 1, 2].forEach((i) => g.strokeRect(520 + i * 160, 450, 120, 100));
      }),
    }),
  );
  chalk.position.z = 0.032;
  board.add(chalk);
  board.position.set(-0.4, 1.65, -ROOM.d / 2 + 0.04);
  root.add(board);

  const clockFace = canvasTex(256, 256, (g) => {
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(128, 128, 124, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#2b2230';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.fillRect(128 + Math.sin(a) * 100 - 4, 128 - Math.cos(a) * 100 - 4, 8, 8);
    }
  });
  const clock = new THREE.Group();
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.22, 48), new THREE.MeshStandardMaterial({ map: clockFace, roughness: 0.4 }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.02, 12, 48), new THREE.MeshStandardMaterial({ color: 0x3a3646, roughness: 0.3, metalness: 0.4 }));
  clock.add(face, rim);
  const hand = (len: number, w: number, color = 0x2b2230) => {
    const h = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.006), new THREE.MeshStandardMaterial({ color }));
    h.geometry.translate(0, len / 2, 0);
    h.position.z = 0.01;
    clock.add(h);
    return h;
  };
  const hourHand = hand(0.11, 0.016);
  const minHand = hand(0.16, 0.011);
  const secHand = hand(0.18, 0.004, 0xe0403a);
  clock.position.set(2.0, 2.55, -ROOM.d / 2 + 0.03);
  root.add(clock);

  const alarmBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xd9d4cc, emissive: 0xff2a1f, emissiveIntensity: 0, roughness: 0.3 }),
  );
  alarmBulb.rotation.x = Math.PI;
  alarmBulb.position.set(-0.4, 2.62, -ROOM.d / 2 + 0.1);
  const alarmBase = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.12), new THREE.MeshStandardMaterial({ color: 0x8f8a84 }));
  alarmBase.position.set(-0.4, 2.65, -ROOM.d / 2 + 0.07);
  const alarmLight = new THREE.PointLight(0xff3326, 0, 6, 1.6);
  alarmLight.position.set(-0.4, 2.5, -ROOM.d / 2 + 0.4);
  root.add(alarmBulb, alarmBase, alarmLight);

  // ---------------------------------------------------------------- visual schedule (front-right)
  const schedule = new THREE.Mesh(
    new RoundedBoxGeometry(0.95, 1.25, 0.03, 3, 0.02),
    [
      new THREE.MeshStandardMaterial({ color: 0xffffff }),
      new THREE.MeshStandardMaterial({ color: 0xffffff }),
      new THREE.MeshStandardMaterial({ color: 0xffffff }),
      new THREE.MeshStandardMaterial({ color: 0xffffff }),
      new THREE.MeshStandardMaterial({
        roughness: 0.6,
        map: canvasTex(380, 500, (g) => {
          g.fillStyle = '#fffaf0';
          g.fillRect(0, 0, 380, 500);
          ar(g, 'جدول اليوم', 190, 52, '600 40px "IBM Plex Sans Arabic"', '#6b4f2a');
          const rows: [string, string, string][] = [
            ['رسم', '#fde7b5', '#e0403a'],
            ['فسحة', '#d9ecff', '#4f7fd1'],
            ['حكاية', '#e1f5ee', '#1d9e75'],
          ];
          rows.forEach(([label, bg, dot], i) => {
            const y = 110 + i * 125;
            g.fillStyle = bg;
            g.beginPath();
            g.roundRect(26, y, 328, 100, 16);
            g.fill();
            g.fillStyle = dot;
            g.beginPath();
            g.arc(290, y + 50, 30, 0, Math.PI * 2);
            g.fill();
            ar(g, label, 140, y + 52, '600 40px "IBM Plex Sans Arabic"', '#3a2606');
          });
          g.strokeStyle = '#f2b544';
          g.lineWidth = 8;
          g.beginPath();
          g.roundRect(20, 229, 340, 112, 18);
          g.stroke();
        }),
      }),
      new THREE.MeshStandardMaterial({ color: 0xffffff }),
    ],
  );
  schedule.position.set(2.7, 1.55, -ROOM.d / 2 + 0.04);
  schedule.castShadow = true;
  root.add(schedule);

  // ---------------------------------------------------------------- right wall: door + exit sign + kids' drawings
  const door = new THREE.Mesh(new RoundedBoxGeometry(1.0, 2.15, 0.06, 3, 0.02), pbr('fine_grained_wood', [1, 2], new THREE.Color(1.9, 1.35, 0.9)));
  door.position.set(ROOM.w / 2 - 0.04, 1.075, 1.6);
  door.rotation.y = -Math.PI / 2;
  root.add(door);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), new THREE.MeshStandardMaterial({ color: 0xd4b06a, metalness: 1, roughness: 0.25 }));
  knob.position.set(ROOM.w / 2 - 0.09, 1.05, 1.95);
  root.add(knob);
  const exit = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.22, 0.6),
    new THREE.MeshStandardMaterial({
      emissive: 0xffffff,
      emissiveIntensity: 0.9,
      emissiveMap: canvasTex(300, 110, (g) => {
        g.fillStyle = '#1d9e75';
        g.fillRect(0, 0, 300, 110);
        ar(g, 'خروج', 150, 58, '700 64px "IBM Plex Sans Arabic"', '#ffffff');
      }),
      color: 0x1d9e75,
    }),
  );
  exit.position.set(ROOM.w / 2 - 0.04, 2.45, 1.6);
  root.add(exit);
  const drawings = ['#f2b544', '#7bbf8e', '#d97aa6', '#4f7fd1'];
  drawings.forEach((c, i) => {
    const d = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.32),
      new THREE.MeshStandardMaterial({
        map: canvasTex(210, 160, (g) => {
          g.fillStyle = '#fffdf6';
          g.fillRect(0, 0, 210, 160);
          g.fillStyle = c;
          g.beginPath();
          g.arc(70 + (i % 2) * 60, 80, 34, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#f2b544';
          g.beginPath();
          g.arc(170, 30, 16, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#7bbf8e';
          g.fillRect(0, 130, 210, 30);
        }),
      }),
    );
    d.position.set(ROOM.w / 2 - 0.01, 1.7 + (i % 2) * 0.42, -2.6 + Math.floor(i / 2) * 0.6 + (i % 2) * 0.1);
    d.rotation.y = -Math.PI / 2 + (i % 2 ? 0.03 : -0.04);
    root.add(d);
  });

  // ---------------------------------------------------------------- back wall: bookshelf
  const shelf = new THREE.Group();
  const shelfMat = pbr('fine_grained_wood', [1, 1], new THREE.Color(2.2, 1.75, 1.3));
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.4, 0.36), shelfMat);
  frame.position.y = 0.7;
  shelf.add(frame);
  const books = [0xe0403a, 0x4f7fd1, 0xf2b544, 0x1d9e75, 0x7f77dd, 0xd97aa6];
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < 16; i++) {
      const h = 0.22 + Math.random() * 0.1;
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.06 + Math.random() * 0.03, h, 0.22), new THREE.MeshStandardMaterial({ color: books[(i + row) % books.length], roughness: 0.7 }));
      b.position.set(-1.05 + i * 0.13, 0.35 + row * 0.6 + h / 2 - 0.15, 0.08);
      shelf.add(b);
    }
  shelf.position.set(-1.8, 0, ROOM.d / 2 - 0.2);
  shelf.rotation.y = Math.PI;
  root.add(shadowedAll(shelf));

  // ---------------------------------------------------------------- desks, chairs, kids
  const deskTop = pbr('fine_grained_wood', [1, 0.6], new THREE.Color(2.4, 1.9, 1.35), { roughness: 0.5 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x8a8f98, metalness: 0.85, roughness: 0.35 });
  const chairColors = [0x4f7fd1, 0xf2b544, 0x1d9e75, 0xe0403a];
  const desk = (x: number, z: number, colour: number) => {
    const g = new THREE.Group();
    const top = new THREE.Mesh(new RoundedBoxGeometry(1.2, 0.05, 0.6, 2, 0.015), deskTop);
    top.position.y = 0.66;
    g.add(top);
    [
      [-0.55, -0.25],
      [0.55, -0.25],
      [-0.55, 0.25],
      [0.55, 0.25],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.64, 10), metal);
      leg.position.set(lx, 0.32, lz);
      g.add(leg);
    });
    const chairs: THREE.Group[] = [];
    [-0.3, 0.3].forEach((cx) => {
      const ch = new THREE.Group();
      const seat = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.035, 0.34, 2, 0.012), new THREE.MeshStandardMaterial({ color: colour, roughness: 0.45 }));
      seat.position.y = 0.4;
      const back = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.26, 0.03, 2, 0.012), seat.material);
      back.position.set(0, 0.62, -0.17);
      ch.add(seat, back);
      [
        [-0.15, -0.14],
        [0.15, -0.14],
        [-0.15, 0.14],
        [0.15, 0.14],
      ].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.4, 8), metal);
        leg.position.set(lx, 0.2, lz);
        ch.add(leg);
      });
      ch.position.set(cx, 0, 0.42);
      ch.rotation.y = Math.PI;
      g.add(ch);
      chairs.push(ch);
    });
    g.position.set(x, 0, z);
    root.add(shadowedAll(g));
    return { group: g, chairs };
  };

  const rows = [-1.7, -0.5, 0.7];
  const cols = [-2.3, -0.9, 0.5, 1.9];
  const desks: ReturnType<typeof desk>[] = [];
  rows.forEach((z, ri) => cols.forEach((x, ci) => desks.push(desk(x, z, chairColors[(ri + ci) % 4]))));

  // the kids (seated, facing the board = -Z)
  const kidSpecs = [
    { d: 4, seat: 1, o: { skin: 0xc99470, hair: 0x1e1611, shirt: 0x4f7fd1, pants: 0x2c3a52, style: 'short' as const, seed: 1 } }, // Adam
    { d: 5, seat: 0, o: { skin: 0xe8b48c, hair: 0x3b2a1e, shirt: 0xd97aa6, pants: 0x5a4a66, style: 'ponytail' as const, seed: 2 } },
    { d: 1, seat: 0, o: { skin: 0xf0c39e, hair: 0x5a3a1c, shirt: 0x7bbf8e, pants: 0x3e4a3a, style: 'bob' as const, seed: 3 } },
    { d: 2, seat: 1, o: { skin: 0xb07d5b, hair: 0x1e1611, shirt: 0xf2b544, pants: 0x3a3646, style: 'short' as const, seed: 4 } },
    { d: 7, seat: 0, o: { skin: 0xe8b48c, hair: 0x2d1e14, shirt: 0x7f77dd, pants: 0x2c3a52, style: 'ponytail' as const, seed: 5 } },
    { d: 9, seat: 1, o: { skin: 0xc99470, hair: 0x1e1611, shirt: 0xe0403a, pants: 0x3a3646, style: 'short' as const, seed: 6 } },
  ];
  let adam: Character | null = null;
  kidSpecs.forEach((k, i) => {
    const kid = makeKid({ ...k.o, pose: 'draw' });
    const d = desks[k.d];
    const seatPos = new THREE.Vector3(k.seat ? 0.3 : -0.3, 0, 0.42);
    kid.root.position.copy(d.group.position).add(seatPos);
    kid.root.rotation.y = Math.PI; // face -Z
    // face the board: our characters are built facing +Z, so turn them around
    kid.root.rotation.y = Math.PI;
    root.add(kid.root);
    characters.push(kid);
    if (i === 0) adam = kid;
  });
  // kids sit facing -Z: flip so their front (+Z local) points to -Z world
  characters.forEach((c) => (c.root.rotation.y = Math.PI));

  // Adam's drawing: a red racing car on paper
  const paper = new THREE.Mesh(
    new THREE.PlaneGeometry(0.34, 0.24),
    new THREE.MeshStandardMaterial({
      roughness: 0.9,
      map: canvasTex(340, 240, (g) => {
        g.fillStyle = '#fffdf8';
        g.fillRect(0, 0, 340, 240);
        g.fillStyle = '#e0403a';
        g.beginPath();
        g.roundRect(60, 110, 220, 60, 20);
        g.fill();
        g.beginPath();
        g.roundRect(120, 80, 100, 44, 14);
        g.fill();
        g.fillStyle = '#222';
        [100, 240].forEach((x) => {
          g.beginPath();
          g.arc(x, 175, 22, 0, Math.PI * 2);
          g.fill();
        });
      }),
    }),
  );
  paper.rotation.x = -Math.PI / 2;
  const adamDesk = desks[4].group.position;
  paper.position.set(adamDesk.x + 0.3, 0.687, adamDesk.z + 0.05);
  paper.rotation.z = Math.PI + 0.1;
  root.add(paper);
  [0xe0403a, 0x4f7fd1, 0xf2b544].forEach((c, i) => {
    const cr = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.09, 8), new THREE.MeshStandardMaterial({ color: c }));
    cr.rotation.z = Math.PI / 2;
    cr.rotation.y = 0.3 * i;
    cr.position.set(adamDesk.x + 0.05 + i * 0.03, 0.695, adamDesk.z - 0.08);
    root.add(cr);
  });

  // the teacher, by the door, pointing to it
  const teacher = makeTeacher();
  teacher.root.position.set(3.7, 0, 0.6);
  teacher.root.rotation.y = -Math.PI / 2 + 0.5;
  root.add(teacher.root);
  characters.push(teacher);

  // hotspot anchors (world-space points the viewer can gaze at)
  const anchor = (parent: THREE.Object3D, y = 0) => {
    const a = new THREE.Object3D();
    a.position.y = y;
    parent.add(a);
    return a;
  };
  const targets = {
    adam: anchor((adam as Character | null)?.head ?? root),
    schedule: anchor(schedule),
    teacher: anchor(teacher.head),
  };

  let alarm = false;
  return {
    root,
    targets,
    setAlarm(on) {
      alarm = on;
    },
    update(t) {
      characters.forEach((c) => c.update(t));
      // 10:42 and ticking
      const secs = 7 + (t % 53);
      secHand.rotation.z = -(Math.floor(secs) / 60) * Math.PI * 2;
      minHand.rotation.z = -((42 + secs / 60) / 60) * Math.PI * 2;
      hourHand.rotation.z = -((10 + 42 / 60) / 12) * Math.PI * 2;
      const pulse = alarm ? (Math.sin(t * 5) > 0 ? 1 : 0.15) : 0;
      (alarmBulb.material as THREE.MeshStandardMaterial).emissiveIntensity = pulse * 3;
      alarmLight.intensity = pulse * 8;
    },
  };
}

function shadowedAll<T extends THREE.Object3D>(o: T): T {
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  return o;
}
