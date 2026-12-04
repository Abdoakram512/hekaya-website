import * as THREE from 'three';

/**
 * Stylised, softly-lit 3D people built from primitives (no external models needed).
 * Every character exposes `update(t)` for idle life: breathing, head turns, hands.
 * When the team has real rigged models (e.g. Meshy → GLB), swap them in with `replaceWithModel`.
 */
export interface Character {
  root: THREE.Group;
  head: THREE.Object3D;
  update(t: number): void;
}

const skinMat = (hex: number) =>
  new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.55, sheen: 0.4, sheenColor: new THREE.Color(0xffc4a8), sheenRoughness: 0.6 });
const cloth = (hex: number) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.88 });
const hairMat = (hex: number) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.6, metalness: 0.05 });
const eyeMat = new THREE.MeshPhysicalMaterial({ color: 0x1b1410, roughness: 0.15, clearcoat: 1 });
const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8f4ee, roughness: 0.3 });
const shoeMat = new THREE.MeshStandardMaterial({ color: 0x2a2630, roughness: 0.5 });

function shadowed<T extends THREE.Object3D>(o: T): T {
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  return o;
}

function capsule(r: number, len: number, mat: THREE.Material) {
  return new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 8, 16), mat);
}

/** A limb from a to b (local coords), as a capsule. */
function limb(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material) {
  const len = a.distanceTo(b);
  const m = capsule(r, Math.max(0.001, len - r * 2 + r * 0.6), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}

interface HeadOpts {
  skin: number;
  hair: number;
  style: 'short' | 'ponytail' | 'bob' | 'hijab';
  scarf?: number;
  r: number;
}

function buildHead(o: HeadOpts): THREE.Group {
  const g = new THREE.Group();
  const skin = skinMat(o.skin);
  const head = new THREE.Mesh(new THREE.SphereGeometry(o.r, 40, 32), skin);
  head.scale.set(0.96, 1.06, 1);
  g.add(head);
  // ears
  [-1, 1].forEach((s) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(o.r * 0.22, 16, 12), skin);
    ear.scale.set(0.5, 1, 0.8);
    ear.position.set(s * o.r * 0.95, -o.r * 0.05, 0);
    g.add(ear);
  });
  // eyes with tiny highlights
  [-1, 1].forEach((s) => {
    const white = new THREE.Mesh(new THREE.SphereGeometry(o.r * 0.17, 20, 16), whiteMat);
    white.scale.set(1, 1.15, 0.5);
    white.position.set(s * o.r * 0.36, o.r * 0.05, o.r * 0.86);
    g.add(white);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(o.r * 0.11, 20, 16), eyeMat);
    iris.scale.set(1, 1.1, 0.5);
    iris.position.set(s * o.r * 0.36, o.r * 0.03, o.r * 0.93);
    g.add(iris);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(o.r * 0.035, o.r * 0.22, 4, 8), hairMat(o.hair));
    brow.rotation.z = Math.PI / 2 + s * 0.12;
    brow.position.set(s * o.r * 0.36, o.r * 0.32, o.r * 0.88);
    g.add(brow);
  });
  const nose = new THREE.Mesh(new THREE.SphereGeometry(o.r * 0.12, 16, 12), skin);
  nose.position.set(0, -o.r * 0.12, o.r * 1.0);
  g.add(nose);
  // gentle smile
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(o.r * 0.22, o.r * 0.03, 8, 24, Math.PI * 0.7),
    new THREE.MeshStandardMaterial({ color: 0x8a3b32, roughness: 0.6 }),
  );
  smile.rotation.z = Math.PI + Math.PI * 0.15;
  smile.position.set(0, -o.r * 0.34, o.r * 0.9);
  g.add(smile);
  // cheeks
  [-1, 1].forEach((s) => {
    const c = new THREE.Mesh(
      new THREE.SphereGeometry(o.r * 0.14, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xf29b8a, roughness: 0.8, transparent: true, opacity: 0.35 }),
    );
    c.scale.set(1, 0.7, 0.3);
    c.position.set(s * o.r * 0.55, -o.r * 0.2, o.r * 0.8);
    g.add(c);
  });

  if (o.style === 'hijab') {
    const scarf = cloth(o.scarf ?? 0x6b5ca5);
    scarf.side = THREE.DoubleSide;
    // wraps the head but leaves an oval opening for the face (+Z = phi π/2)
    const open = 0.8;
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(o.r * 1.13, 48, 32, Math.PI / 2 + open, Math.PI * 2 - open * 2, 0, Math.PI * 0.78),
      scarf,
    );
    cap.position.z = -o.r * 0.04;
    g.add(cap);
    const brow = new THREE.Mesh(new THREE.TorusGeometry(o.r * 0.78, o.r * 0.1, 10, 32, Math.PI), scarf);
    brow.position.set(0, o.r * 0.1, o.r * 0.55);
    brow.rotation.x = -0.35;
    g.add(brow);
    const drape = new THREE.Mesh(new THREE.CylinderGeometry(o.r * 1.0, o.r * 1.5, o.r * 1.3, 32, 1, true), scarf);
    drape.position.y = -o.r * 1.05;
    g.add(drape);
    const chin = new THREE.Mesh(new THREE.SphereGeometry(o.r * 1.02, 32, 16, 0, Math.PI * 2, Math.PI * 0.72, Math.PI * 0.28), scarf);
    chin.position.y = -o.r * 0.1;
    g.add(chin);
    return g;
  }

  const hm = hairMat(o.hair);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(o.r * 1.06, 40, 32, 0, Math.PI * 2, 0, Math.PI * 0.55), hm);
  cap.rotation.x = -0.45;
  cap.position.set(0, o.r * 0.06, -o.r * 0.06);
  g.add(cap);
  if (o.style === 'bob' || o.style === 'ponytail') {
    const back = new THREE.Mesh(new THREE.SphereGeometry(o.r * 1.05, 32, 24, Math.PI * 0.15, Math.PI * 1.7, Math.PI * 0.3, Math.PI * 0.45), hm);
    back.rotation.y = Math.PI;
    g.add(back);
  }
  if (o.style === 'ponytail') {
    const tie = new THREE.Mesh(new THREE.TorusGeometry(o.r * 0.12, o.r * 0.04, 8, 16), cloth(0xe0403a));
    tie.position.set(0, o.r * 0.3, -o.r * 1.02);
    g.add(tie);
    const tail = capsule(o.r * 0.16, o.r * 0.7, hm);
    tail.position.set(0, -o.r * 0.25, -o.r * 1.15);
    tail.rotation.x = 0.35;
    g.add(tail);
  }
  return g;
}

export interface KidOpts {
  skin: number;
  hair: number;
  shirt: number;
  pants: number;
  style: HeadOpts['style'];
  /** 0 = writing/colouring, 1 = looking up */
  pose?: 'draw' | 'sit';
  seed?: number;
}

/** A seated child, about 1.0 m tall seated; origin at the chair seat centre on the floor. */
export function makeKid(o: KidOpts): Character {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const shirt = cloth(o.shirt);
  const pants = cloth(o.pants);
  const skin = skinMat(o.skin);
  const seatY = 0.42;

  // torso
  const torso = capsule(0.13, 0.2, shirt);
  torso.scale.set(1, 1, 0.72);
  torso.position.set(0, seatY + 0.22, 0);
  body.add(torso);
  // legs (seated): thighs forward, shins down
  [-1, 1].forEach((s) => {
    body.add(limb(new THREE.Vector3(s * 0.07, seatY + 0.05, 0), new THREE.Vector3(s * 0.08, seatY + 0.05, 0.3), 0.055, pants));
    body.add(limb(new THREE.Vector3(s * 0.08, seatY + 0.05, 0.3), new THREE.Vector3(s * 0.08, 0.06, 0.32), 0.045, pants));
    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.08, 6, 12), shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(s * 0.08, 0.04, 0.36);
    body.add(shoe);
  });
  // arms reaching to the desk
  const armL = new THREE.Group();
  const armR = new THREE.Group();
  [
    [armL, -1],
    [armR, 1],
  ].forEach(([arm, s]) => {
    const g = arm as THREE.Group;
    const sx = (s as number) * 0.15;
    g.position.set(sx, seatY + 0.36, 0);
    g.add(limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3((s as number) * 0.02, -0.16, 0.12), 0.04, shirt));
    g.add(limb(new THREE.Vector3((s as number) * 0.02, -0.16, 0.12), new THREE.Vector3(-(s as number) * 0.05, -0.12, 0.36), 0.035, skin));
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), skin);
    hand.position.set(-(s as number) * 0.06, -0.12, 0.39);
    g.add(hand);
    body.add(g);
  });
  // crayon in the right hand
  const crayon = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.09, 8), cloth(0xe0403a));
  crayon.rotation.x = 0.9;
  crayon.position.set(-0.06, -0.1, 0.4);
  armR.add(crayon);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.06, 12), skin);
  neck.position.set(0, seatY + 0.43, 0);
  body.add(neck);
  const head = buildHead({ skin: o.skin, hair: o.hair, style: o.style, r: 0.115 });
  head.position.set(0, seatY + 0.56, 0.01);
  body.add(head);

  shadowed(root);
  const seed = o.seed ?? Math.random() * 10;
  const drawing = (o.pose ?? 'draw') === 'draw';
  head.rotation.x = drawing ? 0.35 : 0.05;

  return {
    root,
    head,
    update(t) {
      const tt = t + seed;
      torso.scale.y = 1 + Math.sin(tt * 1.6) * 0.012; // breathing
      head.rotation.y = Math.sin(tt * 0.35) * 0.18;
      head.rotation.x = (drawing ? 0.35 : 0.05) + Math.sin(tt * 0.5) * 0.04;
      if (drawing) {
        armR.rotation.x = Math.sin(tt * 6) * 0.05;
        armR.rotation.y = Math.cos(tt * 6) * 0.05;
      }
    },
  };
}

/** A standing teacher (≈1.65 m) pointing towards the door. Origin at the feet. */
export function makeTeacher(): Character {
  const root = new THREE.Group();
  const dress = cloth(0x2f5d50);
  const skin = skinMat(0xdba57e);
  const body = capsule(0.17, 0.62, dress);
  body.scale.set(1, 1, 0.75);
  body.position.y = 0.98;
  root.add(body);
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.27, 0.78, 28), dress);
  skirt.position.y = 0.42;
  root.add(skirt);
  [-1, 1].forEach((s) => {
    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.1, 6, 12), shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(s * 0.08, 0.04, 0.06);
    root.add(shoe);
  });
  const armL = new THREE.Group();
  armL.position.set(-0.21, 1.33, 0);
  armL.add(limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.04, -0.28, 0.02), 0.05, dress));
  armL.add(limb(new THREE.Vector3(-0.04, -0.28, 0.02), new THREE.Vector3(-0.02, -0.52, 0.06), 0.042, skin));
  root.add(armL);
  // pointing arm (to her left = towards the door)
  const armR = new THREE.Group();
  armR.position.set(0.21, 1.33, 0);
  armR.add(limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.24, 0.05, 0.12), 0.05, dress));
  armR.add(limb(new THREE.Vector3(0.24, 0.05, 0.12), new THREE.Vector3(0.48, 0.1, 0.22), 0.042, skin));
  const finger = capsule(0.012, 0.06, skin);
  finger.rotation.z = -Math.PI / 2.3;
  finger.position.set(0.53, 0.11, 0.24);
  armR.add(finger);
  root.add(armR);
  const head = buildHead({ skin: 0xdba57e, hair: 0x1e1611, style: 'hijab', scarf: 0x8c7ac4, r: 0.12 });
  head.position.y = 1.55;
  root.add(head);
  shadowed(root);
  return {
    root,
    head,
    update(t) {
      body.scale.y = 1 + Math.sin(t * 1.3) * 0.008;
      armR.rotation.z = Math.sin(t * 1.1) * 0.04;
      head.rotation.y = 0.15 + Math.sin(t * 0.4) * 0.2;
    },
  };
}
