import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BoardSkin, CharacterSkin, GAME_CONFIG, PowerUpType } from './types';
import { ProceduralTextureLibrary } from './textures';

export interface RunnerMaterials {
  cap: THREE.MeshStandardMaterial;
  hoodie: THREE.MeshStandardMaterial;
  vest: THREE.MeshStandardMaterial;
  jeans: THREE.MeshStandardMaterial;
  shoe: THREE.MeshStandardMaterial;
  backpack: THREE.MeshStandardMaterial;
  boardDeck: THREE.MeshPhysicalMaterial;
  boardStripe: THREE.MeshStandardMaterial;
  boardThruster: THREE.MeshBasicMaterial;
}

export interface RunnerRig {
  root: THREE.Group;
  body: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  leftFoot: THREE.Group;
  rightFoot: THREE.Group;
  backpack: THREE.Group;
  jetpack: THREE.Group;
  leftFlame: THREE.Mesh;
  rightFlame: THREE.Mesh;
  hoverboard: THREE.Group;
  magnetAura: THREE.Mesh;
  sneakerGlowLeft: THREE.Mesh;
  sneakerGlowRight: THREE.Mesh;
  scarf: THREE.Group;
  scarfTailA: THREE.Mesh;
  scarfTailB: THREE.Mesh;
  sprayCan: THREE.Group;
  materials: RunnerMaterials;
}

export interface InspectorRig {
  root: THREE.Group;
  body: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  flashlightBeam: THREE.Mesh;
  alertMark: THREE.Group;
}

export interface DogRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftEar: THREE.Group;
  rightEar: THREE.Group;
  legs: THREE.Group[];
  tail: THREE.Mesh;
}

function shadowOn<T extends THREE.Mesh>(mesh: T, cast = true, receive = true): T {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

function addStylizedEye(parent: THREE.Group, x: number, y: number, z: number, scale = 1, irisHex = 0x2563eb): void {
  const eye = new THREE.Group();
  eye.position.set(x, y, z);

  const sclera = new THREE.Mesh(
    new THREE.SphereGeometry(0.056 * scale, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.18, metalness: 0 }),
  );
  sclera.scale.set(0.95, 1.12, 0.55);
  eye.add(sclera);

  const iris = new THREE.Mesh(
    new THREE.SphereGeometry(0.034 * scale, 10, 8),
    new THREE.MeshStandardMaterial({ color: irisHex, roughness: 0.15, metalness: 0.05 }),
  );
  iris.position.set(0, -0.003 * scale, -0.02 * scale);
  iris.scale.set(1, 1.08, 0.5);
  eye.add(iris);

  const pupil = new THREE.Mesh(
    new THREE.SphereGeometry(0.02 * scale, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0x0b1220 }),
  );
  pupil.position.set(0, -0.003 * scale, -0.03 * scale);
  pupil.scale.set(1, 1, 0.5);
  eye.add(pupil);

  const glint = new THREE.Mesh(
    new THREE.SphereGeometry(0.011 * scale, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  glint.position.set(0.012 * scale, 0.014 * scale, -0.036 * scale);
  eye.add(glint);

  parent.add(eye);
}

function makeRoundedDeckGeometry(width: number, length: number, thickness: number): THREE.ExtrudeGeometry {
  const hw = width / 2;
  const hl = length / 2;
  const r = Math.min(hw, 0.34);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hl);
  shape.lineTo(hw - r, -hl);
  shape.quadraticCurveTo(hw, -hl, hw, -hl + r * 1.4);
  shape.lineTo(hw, hl - r * 1.4);
  shape.quadraticCurveTo(hw, hl, hw - r, hl);
  shape.lineTo(-hw + r, hl);
  shape.quadraticCurveTo(-hw, hl, -hw, hl - r * 1.4);
  shape.lineTo(-hw, -hl + r * 1.4);
  shape.quadraticCurveTo(-hw, -hl, -hw + r, -hl);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.025,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, thickness / 2, 0);
  return geo;
}

function makeStarShape(outerR: number, innerR: number, points = 5): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

// ==================== STYLIZED RUNNER (NOT BLOCKY!) ====================

export function createRunnerModel(): RunnerRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.88;
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf4be93, roughness: 0.62, metalness: 0.0 });
  const blushMat = new THREE.MeshStandardMaterial({ color: 0xf09382, roughness: 0.72, metalness: 0.0, transparent: true, opacity: 0.45 });
  const hoodieMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.72, metalness: 0.04 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.68, metalness: 0.0 });
  const jeansMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.84, metalness: 0.02 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.36, metalness: 0.08 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.52, metalness: 0.0 });
  const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.2 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55, metalness: 0.04 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.78, metalness: 0.04 });
  const backpackMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.48, metalness: 0.1 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.88 });

  // Upper body group pivots at waist so chest twists independently from hips/legs!
  const torso = new THREE.Group();
  torso.position.set(0, 0, 0);
  body.add(torso);

  // Sculpted athletic torso via LatheGeometry (tapered waist, rounded broad chest & hips)
  const torsoProfile = [
    new THREE.Vector2(0.0, -0.14),
    new THREE.Vector2(0.22, -0.12),
    new THREE.Vector2(0.24, -0.02),
    new THREE.Vector2(0.22, 0.14),
    new THREE.Vector2(0.28, 0.36),
    new THREE.Vector2(0.29, 0.48),
    new THREE.Vector2(0.22, 0.57),
    new THREE.Vector2(0.11, 0.6),
    new THREE.Vector2(0.0, 0.6),
  ];
  const torsoInner = shadowOn(new THREE.Mesh(new THREE.LatheGeometry(torsoProfile, 18), vestMat));
  torsoInner.scale.set(1.06, 1.0, 0.72);
  torso.add(torsoInner);

  // Open hoodie jacket shell wrapping back & flanks
  const hoodieJacket = shadowOn(
    new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.64, 0.36, 4, 0.12), hoodieMat),
  );
  hoodieJacket.position.set(0, 0.27, 0.05);
  torso.add(hoodieJacket);

  // Front open hoodie lapels framing white tee
  [-0.17, 0.17].forEach((lx) => {
    const lapel = shadowOn(new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.44, 6, 10), hoodieMat));
    lapel.position.set(lx, 0.26, -0.11);
    torso.add(lapel);
  });

  // Hoodie drawstrings on chest
  [-0.08, 0.08].forEach((dx) => {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 6), soleMat);
    cord.position.set(dx, 0.42, -0.19);
    torso.add(cord);
    const aglet = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), metalMat);
    aglet.position.set(dx, 0.31, -0.19);
    torso.add(aglet);
  });

  // Plush folded hood collar behind neck
  const hoodCollar = shadowOn(new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.085, 10, 20), hoodieMat));
  hoodCollar.rotation.x = Math.PI / 2 - 0.18;
  hoodCollar.position.set(0, 0.56, 0.04);
  torso.add(hoodCollar);

  // Rounded denim hip / belt with metallic buckle (stays on pelvis/body)
  const pelvis = shadowOn(new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.25, 0.18, 16), jeansMat));
  pelvis.scale.set(1.06, 1, 0.72);
  pelvis.position.set(0, -0.04, 0);
  body.add(pelvis);

  const belt = shadowOn(new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.032, 8, 22), darkTrimMat));
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.06, 0.74, 1);
  belt.position.set(0, 0.01, 0);
  body.add(belt);

  const buckle = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.075, 0.04, 2, 0.015), metalMat);
  buckle.position.set(0, 0.01, -0.2);
  body.add(buckle);

  // Smooth tapered neck
  const neck = shadowOn(new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.16, 12), skinMat));
  neck.position.set(0, 0.62, 0);
  torso.add(neck);

  // Dynamic curved wind-whipped neck scarf with independent tail ribbons
  const scarf = new THREE.Group();
  scarf.position.set(0, 0.56, 0.16);
  const scarfKnot = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), capMat);
  scarf.add(scarfKnot);
  const makeRibbon = (x: number, y: number, len: number, mat: THREE.Material) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, 0, 0),
      new THREE.Vector3(x * 1.4, y * 0.4, len * 0.45),
      new THREE.Vector3(x * 0.9, y, len),
    ]);
    const geo = new THREE.TubeGeometry(curve, 10, 0.048, 8, false);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.set(1.35, 0.55, 1);
    return mesh;
  };
  const scarfTailA = makeRibbon(0.06, -0.06, 0.46, capMat);
  const scarfTailB = makeRibbon(-0.07, -0.1, 0.36, backpackMat);
  scarf.add(scarfTailA, scarfTailB);
  torso.add(scarf);

  // Rounded sculpted backpack with front pouch, straps & spray can
  const backpack = new THREE.Group();
  backpack.position.set(0, 0.28, 0.26);
  const packBody = shadowOn(new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.48, 0.22, 4, 0.08), backpackMat));
  backpack.add(packBody);
  const packPocket = shadowOn(
    new THREE.Mesh(new RoundedBoxGeometry(0.31, 0.2, 0.1, 3, 0.045), darkTrimMat),
  );
  packPocket.position.set(0, -0.09, 0.1);
  backpack.add(packPocket);
  const zipLine = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.018, 0.02), metalMat);
  zipLine.position.set(0, -0.01, 0.155);
  backpack.add(zipLine);
  // Curved shoulder straps connecting pack around body
  [-0.18, 0.18].forEach((sx) => {
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.032, 6, 16, Math.PI * 0.95), darkTrimMat);
    strap.rotation.y = Math.PI / 2;
    strap.rotation.x = -0.35;
    strap.position.set(sx, 0.09, -0.12);
    backpack.add(strap);
  });
  // Spray can peeking out of side pocket
  const can = shadowOn(
    new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.048, 0.2, 12),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.26, metalness: 0.65 }),
    ),
  );
  can.position.set(0.14, 0.25, 0.02);
  can.rotation.z = -0.15;
  backpack.add(can);
  const canNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.035, 8), soleMat);
  canNozzle.position.set(0.156, 0.365, 0.02);
  backpack.add(canNozzle);
  torso.add(backpack);

  // Sleek capsule Jetpack (toggled when active)
  const jetpack = new THREE.Group();
  jetpack.position.set(0, 0.28, 0.3);
  jetpack.visible = false;
  const tankMat = new THREE.MeshPhysicalMaterial({
    color: 0xea580c,
    roughness: 0.26,
    metalness: 0.65,
    clearcoat: 0.85,
  });
  [-0.16, 0.16].forEach((tx) => {
    const tank = shadowOn(new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.42, 8, 14), tankMat));
    tank.position.x = tx;
    jetpack.add(tank);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.122, 0.018, 6, 16), metalMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(tx, 0.08, 0);
    jetpack.add(band);
    const nozzle = shadowOn(new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.115, 0.14, 14), darkTrimMat));
    nozzle.position.set(tx, -0.36, 0);
    jetpack.add(nozzle);
  });
  const jpBridge = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.24, 0.1, 2, 0.03), metalMat);
  jpBridge.position.set(0, 0.05, -0.04);
  jetpack.add(jpBridge);

  const flameMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const flameOuterMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.65 });
  const makeFlame = (tx: number) => {
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.6, 12), flameMat);
    inner.rotation.x = Math.PI;
    inner.position.set(tx, -0.7, 0);
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.125, 0.78, 12), flameOuterMat);
    outer.position.set(0, 0.06, 0);
    inner.add(outer);
    return inner;
  };
  const leftFlame = makeFlame(-0.16);
  const rightFlame = makeFlame(0.16);
  jetpack.add(leftFlame, rightFlame);
  torso.add(jetpack);

  // Sculpted stylized Head (smooth Pixar-like oval with expressive eyes, brows, nose, ears, hair & curved cap)
  const head = new THREE.Group();
  head.position.set(0, 0.82, -0.01);

  const skull = shadowOn(new THREE.Mesh(new THREE.SphereGeometry(0.245, 22, 18), skinMat));
  skull.scale.set(0.95, 1.06, 0.94);
  head.add(skull);

  // Rounded ears
  [-0.225, 0.225].forEach((ex) => {
    const ear = shadowOn(new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), skinMat));
    ear.position.set(ex, -0.01, 0.02);
    ear.scale.set(0.55, 1.05, 0.85);
    head.add(ear);
  });

  // Soft cheek blush & rounded nose facing -Z
  [-0.125, 0.125].forEach((cx) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), blushMat);
    cheek.position.set(cx, -0.045, -0.19);
    cheek.scale.set(1.2, 0.7, 0.35);
    head.add(cheek);
  });
  const nose = shadowOn(new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), skinMat));
  nose.position.set(0, -0.025, -0.238);
  nose.scale.set(0.95, 0.88, 1.15);
  head.add(nose);

  // Expressive glossy eyes + arched eyebrows + happy smile
  addStylizedEye(head, -0.088, 0.028, -0.205, 1.02, 0x0284c7);
  addStylizedEye(head, 0.088, 0.028, -0.205, 1.02, 0x0284c7);

  [-0.088, 0.088].forEach((bx, idx) => {
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.068, 4, 8), hairMat);
    brow.rotation.z = idx === 0 ? Math.PI / 2 - 0.16 : Math.PI / 2 + 0.16;
    brow.position.set(bx, 0.105, -0.21);
    head.add(brow);
  });

  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.055, 0.011, 6, 12, Math.PI * 0.85),
    new THREE.MeshBasicMaterial({ color: 0x7c2d12 }),
  );
  smile.rotation.z = Math.PI + 0.24;
  smile.position.set(0, -0.09, -0.212);
  head.add(smile);

  // Stylized swooping hair fringe peeking out beneath the cap
  const hairBack = shadowOn(new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat));
  hairBack.position.set(0, 0.01, 0.03);
  hairBack.rotation.x = -0.35;
  head.add(hairBack);
  [-0.12, -0.04, 0.05, 0.13].forEach((hx, idx) => {
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), hairMat);
    tuft.position.set(hx, 0.135 - Math.abs(idx - 1.5) * 0.018, -0.17);
    tuft.scale.set(0.95, 0.72, 0.9);
    tuft.rotation.z = (idx - 1.5) * -0.2;
    head.add(tuft);
  });

  // Curved backwards baseball cap (smooth dome + white front emblem panel + curved brim)
  const capDome = shadowOn(
    new THREE.Mesh(new THREE.SphereGeometry(0.258, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), capMat),
  );
  capDome.position.set(0, 0.055, 0.015);
  capDome.rotation.x = 0.2;
  head.add(capDome);

  const capPanel = new THREE.Mesh(
    new THREE.SphereGeometry(0.252, 16, 10, Math.PI * 0.3, Math.PI * 0.4, Math.PI * 0.18, Math.PI * 0.32),
    soleMat,
  );
  capPanel.position.set(0, 0.055, 0.015);
  capPanel.rotation.y = Math.PI;
  head.add(capPanel);

  const capButton = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 6), soleMat);
  capButton.position.set(0, 0.305, 0.05);
  head.add(capButton);

  // Smooth curved brim pointing backwards (+Z)
  const brimShape = new THREE.Shape();
  brimShape.absellipse(0, 0, 0.19, 0.2, 0, Math.PI, false, 0);
  brimShape.lineTo(-0.19, 0);
  const brimGeo = new THREE.ExtrudeGeometry(brimShape, {
    depth: 0.03,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  brimGeo.rotateX(Math.PI / 2);
  const capBrim = shadowOn(new THREE.Mesh(brimGeo, soleMat));
  capBrim.position.set(0, 0.125, 0.16);
  capBrim.rotation.x = 0.18;
  head.add(capBrim);

  // Cushioned street headphones with headband arch & glowing trim rings
  const headBand = new THREE.Mesh(new THREE.TorusGeometry(0.268, 0.028, 8, 24, Math.PI), darkTrimMat);
  headBand.position.set(0, 0.06, 0.0);
  head.add(headBand);
  [-0.252, 0.252].forEach((hx) => {
    const cup = shadowOn(new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.068, 16), metalMat));
    cup.rotation.z = Math.PI / 2;
    cup.position.set(hx, 0.03, 0);
    head.add(cup);
    const pad = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.024, 8, 16), darkTrimMat);
    pad.rotation.y = Math.PI / 2;
    pad.position.set(hx * 0.9, 0.03, 0);
    head.add(pad);
    const accent = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.009, 6, 16), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    accent.rotation.y = Math.PI / 2;
    accent.position.set(hx + (hx < 0 ? -0.036 : 0.036), 0.03, 0);
    head.add(accent);
  });

  torso.add(head);

  // Smooth articulated Arms with Elbow joints (shoulder -> sleeve -> elbow -> forearm -> hand + thumb)
  const createArm = (side: number): { arm: THREE.Group; elbow: THREE.Group } => {
    const g = new THREE.Group();
    g.position.set(side * 0.34, 0.49, 0);

    const shoulder = shadowOn(new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), hoodieMat));
    g.add(shoulder);

    const sleeve = shadowOn(new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.2, 6, 12), hoodieMat));
    sleeve.position.y = -0.14;
    g.add(sleeve);

    const elbow = new THREE.Group();
    elbow.position.y = -0.26;
    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), skinMat);
    elbow.add(elbowJoint);

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.022, 6, 14), vestMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = 0;
    elbow.add(cuff);

    const forearm = shadowOn(new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.18, 6, 12), skinMat));
    forearm.position.y = -0.11;
    elbow.add(forearm);

    const wristBand = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.05, 12), capMat);
    wristBand.position.y = -0.2;
    elbow.add(wristBand);

    const hand = shadowOn(new THREE.Mesh(new THREE.SphereGeometry(0.078, 12, 10), skinMat));
    hand.position.y = -0.28;
    hand.scale.set(0.85, 1.05, 0.95);
    elbow.add(hand);

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.04, 4, 6), skinMat);
    thumb.position.set(-side * 0.055, -0.26, -0.048);
    thumb.rotation.x = -0.5;
    elbow.add(thumb);

    g.add(elbow);
    return { arm: g, elbow };
  };
  const lArm = createArm(-1);
  const rArm = createArm(1);

  // Glossy metallic street-art spray can held in the runner's right hand during menu tagging
  const sprayCan = new THREE.Group();
  sprayCan.position.set(0, -0.28, -0.09);
  sprayCan.rotation.x = Math.PI * 0.42;
  const canBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.048, 0.19, 14),
    new THREE.MeshPhysicalMaterial({ color: 0x06b6d4, roughness: 0.22, metalness: 0.65, clearcoat: 0.9 }),
  );
  const canLabel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.085, 14),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 }),
  );
  canLabel.position.y = -0.01;
  const canShoulder = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.048, 0.032, 14),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.85 }),
  );
  canShoulder.position.y = 0.11;
  const canCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.024, 0.032, 10),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }),
  );
  canCap.position.y = 0.138;
  const sprayTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.01, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xf43f5e }),
  );
  sprayTip.position.set(0, 0.142, -0.022);
  sprayCan.add(canBody, canLabel, canShoulder, canCap, sprayTip);
  sprayCan.visible = false;
  rArm.elbow.add(sprayCan);

  torso.add(lArm.arm, rArm.arm);

  // Smooth articulated Legs with Knee & Ankle joints + chunky sculpted high-top Sneakers
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xa3e635, transparent: true, opacity: 0.85 });
  const createLeg = (
    side: number,
  ): { group: THREE.Group; knee: THREE.Group; foot: THREE.Group; glow: THREE.Mesh } => {
    const g = new THREE.Group();
    g.position.set(side * 0.15, -0.07, 0);

    const thigh = shadowOn(new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.24, 8, 12), jeansMat));
    thigh.position.y = -0.18;
    g.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.32;
    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.098, 10, 8), jeansMat);
    knee.add(kneeCap);

    const shin = shadowOn(new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.22, 8, 12), jeansMat));
    shin.position.y = -0.12;
    knee.add(shin);

    // Rolled denim cuff
    const cuff = new THREE.Mesh(
      new THREE.TorusGeometry(0.095, 0.028, 6, 14),
      new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.85 }),
    );
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.24;
    knee.add(cuff);

    // Articulated ankle / foot pivot
    const foot = new THREE.Group();
    foot.position.set(0, -0.39, 0);

    // Sculpted sneaker (rounded upper + thick curved rubber sole + rounded toe cap + tongue)
    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, 0, -0.06);

    const upper = shadowOn(new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.15, 0.34, 3, 0.055), shoeMat));
    upper.position.set(0, 0.02, 0.02);
    shoeGroup.add(upper);

    const toeCap = shadowOn(new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), soleMat));
    toeCap.scale.set(1.02, 0.7, 1.15);
    toeCap.position.set(0, -0.005, -0.11);
    shoeGroup.add(toeCap);

    const sole = shadowOn(new THREE.Mesh(new RoundedBoxGeometry(0.245, 0.07, 0.41, 3, 0.03), soleMat));
    sole.position.set(0, -0.06, -0.01);
    shoeGroup.add(sole);

    const tongue = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.1, 0.06, 2, 0.02), soleMat);
    tongue.position.set(0, 0.1, -0.02);
    tongue.rotation.x = -0.25;
    shoeGroup.add(tongue);

    // Side accent stripe
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.028, 0.18), soleMat);
    stripe.position.set(0, 0.01, 0.02);
    shoeGroup.add(stripe);

    foot.add(shoeGroup);

    const glow = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.035, 8, 18), glowMat);
    glow.rotation.x = Math.PI / 2;
    glow.position.set(0, -0.05, -0.04);
    glow.visible = false;
    foot.add(glow);

    knee.add(foot);
    g.add(knee);

    return { group: g, knee, foot, glow };
  };
  const lLeg = createLeg(-1);
  const rLeg = createLeg(1);
  body.add(lLeg.group, rLeg.group);

  // Contoured Beveled Hoverboard with kicktail, racing stripe & plasma thruster pods
  const hoverboard = new THREE.Group();
  hoverboard.position.set(0, 0.14, 0);
  hoverboard.visible = false;
  const deckMat = new THREE.MeshPhysicalMaterial({
    color: 0x06b6d4,
    roughness: 0.18,
    metalness: 0.38,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const deck = shadowOn(new THREE.Mesh(makeRoundedDeckGeometry(0.72, 1.92, 0.07), deckMat));
  hoverboard.add(deck);

  const deckStripeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.15 });
  const deckStripe = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.02, 1.62, 2, 0.008), deckStripeMat);
  deckStripe.position.y = 0.062;
  hoverboard.add(deckStripe);

  // Grip edge trim + underside plasma thruster rings
  const thrusterMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  [-0.56, 0.56].forEach((tz) => {
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.055, 16), darkTrimMat);
    housing.position.set(0, -0.045, tz);
    hoverboard.add(housing);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.04, 16), thrusterMat);
    pad.position.set(0, -0.068, tz);
    hoverboard.add(pad);
    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.018, 6, 18), thrusterMat);
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.set(0, -0.075, tz);
    hoverboard.add(glowRing);
    const plasmaCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 0.24, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    plasmaCone.rotation.x = Math.PI;
    plasmaCone.position.set(0, -0.18, tz);
    hoverboard.add(plasmaCone);
  });
  root.add(hoverboard);

  // Magnet aura ring around waist
  const magnetAura = new THREE.Mesh(
    new THREE.TorusGeometry(0.78, 0.045, 10, 28),
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.72 }),
  );
  magnetAura.rotation.x = Math.PI / 2;
  magnetAura.position.y = 1.05;
  magnetAura.visible = false;
  root.add(magnetAura);

  return {
    root,
    body,
    torso,
    head,
    leftArm: lArm.arm,
    rightArm: rArm.arm,
    leftElbow: lArm.elbow,
    rightElbow: rArm.elbow,
    leftLeg: lLeg.group,
    rightLeg: rLeg.group,
    leftKnee: lLeg.knee,
    rightKnee: rLeg.knee,
    leftFoot: lLeg.foot,
    rightFoot: rLeg.foot,
    backpack,
    jetpack,
    leftFlame,
    rightFlame,
    hoverboard,
    magnetAura,
    sneakerGlowLeft: lLeg.glow,
    sneakerGlowRight: rLeg.glow,
    scarf,
    scarfTailA,
    scarfTailB,
    sprayCan,
    materials: {
      cap: capMat,
      hoodie: hoodieMat,
      vest: vestMat,
      jeans: jeansMat,
      shoe: shoeMat,
      backpack: backpackMat,
      boardDeck: deckMat,
      boardStripe: deckStripeMat,
      boardThruster: thrusterMat,
    },
  };
}

export function applyRunnerSkin(rig: RunnerRig, skin: CharacterSkin): void {
  rig.materials.cap.color.setHex(skin.cap);
  rig.materials.hoodie.color.setHex(skin.hoodie);
  rig.materials.vest.color.setHex(skin.vest);
  rig.materials.jeans.color.setHex(skin.jeans);
  rig.materials.shoe.color.setHex(skin.shoe);
  rig.materials.backpack.color.setHex(skin.backpack);
}

export function applyBoardSkin(rig: RunnerRig, board: BoardSkin): void {
  rig.materials.boardDeck.color.setHex(board.deck);
  rig.materials.boardStripe.color.setHex(board.stripe);
  rig.materials.boardThruster.color.setHex(board.thruster);
}

// ==================== STYLIZED INSPECTOR / GUARD ====================

export function createInspectorModel(): InspectorRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.95;
  root.add(body);

  const uniformMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.08 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.65, metalness: 0.02 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xebb088, roughness: 0.64, metalness: 0.0 });
  const stacheMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.85, metalness: 0.0 });
  const badgeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.22, metalness: 0.9 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.28 });

  // Upper torso group so the guard's shoulders twist independently from hips
  const torso = new THREE.Group();
  body.add(torso);

  // Classic burly pear-shaped guard torso via LatheGeometry
  const bellyProfile = [
    new THREE.Vector2(0, -0.14),
    new THREE.Vector2(0.32, -0.12),
    new THREE.Vector2(0.39, 0.08),
    new THREE.Vector2(0.38, 0.28),
    new THREE.Vector2(0.34, 0.48),
    new THREE.Vector2(0.26, 0.61),
    new THREE.Vector2(0.14, 0.64),
    new THREE.Vector2(0, 0.64),
  ];
  const torsoMesh = shadowOn(new THREE.Mesh(new THREE.LatheGeometry(bellyProfile, 20), shirtMat));
  torsoMesh.scale.set(1.06, 1.0, 0.88);
  torso.add(torsoMesh);

  // Duty belt + brass buckle + side utility pouches (stay on pelvis/body)
  const belt = shadowOn(new THREE.Mesh(new THREE.TorusGeometry(0.365, 0.048, 8, 22), darkMat));
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.06, 0.88, 1);
  belt.position.y = -0.02;
  body.add(belt);
  const buckle = new THREE.Mesh(new RoundedBoxGeometry(0.13, 0.1, 0.05, 2, 0.015), badgeMat);
  buckle.position.set(0, -0.02, -0.34);
  body.add(buckle);
  [-0.3, 0.3].forEach((px) => {
    const pouch = shadowOn(new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.14, 0.1, 2, 0.025), darkMat));
    pouch.position.set(px, -0.02, -0.2);
    body.add(pouch);
  });

  // Collar + navy tie + shiny star badge + epaulets
  const tie = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.32, 6), uniformMat);
  tie.rotation.x = Math.PI;
  tie.scale.set(1, 1, 0.4);
  tie.position.set(0, 0.42, -0.28);
  torso.add(tie);
  const starGeo = new THREE.ExtrudeGeometry(makeStarShape(0.075, 0.036, 5), { depth: 0.02, bevelEnabled: false });
  const badge = new THREE.Mesh(starGeo, badgeMat);
  badge.position.set(0.19, 0.42, -0.3);
  torso.add(badge);
  [-0.31, 0.31].forEach((ex) => {
    const ep = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.045, 0.12, 2, 0.015), uniformMat);
    ep.position.set(ex, 0.56, 0);
    ep.rotation.z = ex < 0 ? 0.25 : -0.25;
    torso.add(ep);
  });

  // Expressive articulated Head group (eyes, mustache, police cap)
  const head = new THREE.Group();
  head.position.set(0, 0.88, 0);
  torso.add(head);

  const skull = shadowOn(new THREE.Mesh(new THREE.SphereGeometry(0.255, 20, 16), skinMat));
  skull.scale.set(1.02, 1.04, 0.98);
  head.add(skull);

  [-0.24, 0.24].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), skinMat);
    ear.position.set(ex, -0.01, 0);
    ear.scale.set(0.55, 1, 0.8);
    head.add(ear);
  });

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), new THREE.MeshStandardMaterial({ color: 0xe69772, roughness: 0.65 }));
  nose.position.set(0, -0.02, -0.25);
  head.add(nose);

  addStylizedEye(head, -0.095, 0.04, -0.215, 0.9, 0x334155);
  addStylizedEye(head, 0.095, 0.04, -0.215, 0.9, 0x334155);

  // Grumpy bushy eyebrows
  [-0.095, 0.095].forEach((bx, idx) => {
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.075, 4, 8), stacheMat);
    brow.position.set(bx, 0.115, -0.22);
    brow.rotation.z = idx === 0 ? Math.PI / 2 - 0.35 : Math.PI / 2 + 0.35;
    head.add(brow);
  });

  // Iconic curved handlebar mustache
  [-0.075, 0.075].forEach((mx, idx) => {
    const side = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.09, 6, 10), stacheMat);
    side.position.set(mx, -0.08, -0.235);
    side.rotation.z = idx === 0 ? 1.2 : -1.2;
    head.add(side);
  });

  // Peaked police cap (flared crown + glossy visor + gold emblem)
  const capBand = shadowOn(new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.245, 0.11, 20), darkMat));
  capBand.position.y = 0.21;
  head.add(capBand);
  const capTop = shadowOn(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.255, 0.13, 20), uniformMat));
  capTop.position.y = 0.31;
  head.add(capTop);
  const capDome = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), uniformMat);
  capDome.position.y = 0.32;
  capDome.scale.set(1, 0.35, 1);
  head.add(capDome);
  const visor = shadowOn(new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.25, 0.03, 18, 1, false, Math.PI * 0.5, Math.PI), darkMat));
  visor.position.set(0, 0.165, -0.14);
  visor.rotation.x = 0.22;
  head.add(visor);
  const emblem = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), badgeMat);
  emblem.scale.set(0.85, 1.05, 0.45);
  emblem.position.set(0, 0.28, -0.27);
  head.add(emblem);

  // Muscular articulated arms with elbows + flashlight in right hand
  const makeArm = (side: number): { arm: THREE.Group; elbow: THREE.Group } => {
    const g = new THREE.Group();
    g.position.set(side * 0.44, 0.52, 0);
    const shoulder = shadowOn(new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), shirtMat));
    g.add(shoulder);
    const sleeve = shadowOn(new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.18, 6, 12), shirtMat));
    sleeve.position.y = -0.14;
    g.add(sleeve);

    const elbow = new THREE.Group();
    elbow.position.y = -0.26;
    const elbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), skinMat);
    elbow.add(elbowBall);
    const forearm = shadowOn(new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.2, 6, 12), skinMat));
    forearm.position.y = -0.11;
    elbow.add(forearm);
    const hand = shadowOn(new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), skinMat));
    hand.position.y = -0.29;
    elbow.add(hand);

    if (side === 1) {
      const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.24, 10), darkMat);
      torch.rotation.x = Math.PI / 2;
      torch.position.set(0, -0.29, -0.14);
      elbow.add(torch);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.034, 10), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      lens.rotation.y = Math.PI;
      lens.position.set(0, -0.29, -0.262);
      elbow.add(lens);
      const beam = new THREE.Mesh(
        new THREE.ConeGeometry(0.78, 3.8, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xfef08a,
          transparent: true,
          opacity: 0.18,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      beam.rotation.x = -Math.PI / 2;
      beam.position.set(0, -0.29, -2.14);
      beam.name = 'flashlightBeam';
      beam.visible = false;
      elbow.add(beam);
    }
    g.add(elbow);
    return { arm: g, elbow };
  };
  const lArm = makeArm(-1);
  const rArm = makeArm(1);
  torso.add(lArm.arm, rArm.arm);

  // Sturdy trousers with knee joints + chunky rounded leather boots
  const makeLeg = (side: number): { leg: THREE.Group; knee: THREE.Group } => {
    const g = new THREE.Group();
    g.position.set(side * 0.2, -0.05, 0);
    const thigh = shadowOn(new THREE.Mesh(new THREE.CapsuleGeometry(0.138, 0.24, 8, 12), uniformMat));
    thigh.position.y = -0.2;
    g.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.33;
    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), uniformMat);
    knee.add(kneeCap);
    const shin = shadowOn(new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.22, 8, 12), uniformMat));
    shin.position.y = -0.13;
    knee.add(shin);
    const boot = shadowOn(new THREE.Mesh(new RoundedBoxGeometry(0.25, 0.16, 0.38, 3, 0.06), darkMat));
    boot.position.set(0, -0.41, -0.06);
    knee.add(boot);
    const bootToe = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), darkMat);
    bootToe.scale.set(1.05, 0.68, 1.1);
    bootToe.position.set(0, -0.425, -0.2);
    knee.add(bootToe);
    g.add(knee);
    return { leg: g, knee };
  };
  const lLeg = makeLeg(-1);
  const rLeg = makeLeg(1);
  body.add(lLeg.leg, rLeg.leg);

  // Comic exclamation alert mark shown briefly when guard spots runner in start-chase intro!
  const alertMark = new THREE.Group();
  alertMark.position.set(0, 2.38, 0);
  const exBar = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.09, 0.42, 6, 12),
    new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
  );
  exBar.position.y = 0.16;
  const exOutline = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.115, 0.42, 6, 12),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.BackSide }),
  );
  exOutline.position.y = 0.16;
  const exDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.095, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xf43f5e }),
  );
  exDot.position.y = -0.24;
  alertMark.add(exOutline, exBar, exDot);
  alertMark.visible = false;
  root.add(alertMark);

  const flashlightBeam = (rArm.elbow.getObjectByName('flashlightBeam') as THREE.Mesh);

  return {
    root,
    body,
    torso,
    head,
    leftArm: lArm.arm,
    rightArm: rArm.arm,
    leftElbow: lArm.elbow,
    rightElbow: rArm.elbow,
    leftLeg: lLeg.leg,
    rightLeg: rLeg.leg,
    leftKnee: lLeg.knee,
    rightKnee: rLeg.knee,
    flashlightBeam,
    alertMark,
  };
}

// ==================== STYLIZED ROUNDED POLICE DOG ====================

export function createDogModel(): DogRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.42;
  root.add(body);

  const furMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.78, metalness: 0.0 });
  const tanMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.76, metalness: 0.0 });
  const collarMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.15 });
  const noseMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.22, metalness: 0.2 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.22, metalness: 0.9 });
  const tongueMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.42, metalness: 0 });

  // Plump rounded capsule body
  const torso = shadowOn(new THREE.Mesh(new THREE.CapsuleGeometry(0.185, 0.36, 8, 16), furMat));
  torso.rotation.x = Math.PI / 2;
  body.add(torso);

  // Soft tan chest patch
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 10), tanMat);
  chest.position.set(0, -0.02, -0.2);
  chest.scale.set(0.9, 0.95, 0.85);
  body.add(chest);

  // Red leather collar + dangling golden tag
  const collar = shadowOn(new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.032, 8, 18), collarMat));
  collar.position.set(0, 0.03, -0.27);
  body.add(collar);
  const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.018, 12), goldMat);
  tag.rotation.x = Math.PI / 2;
  tag.position.set(0, -0.14, -0.3);
  body.add(tag);

  // Sculpted articulated Head group + snout + wet nose + tongue + floppy bouncing ears + glossy eyes
  const head = new THREE.Group();
  head.position.set(0, 0.16, -0.4);
  body.add(head);

  const skull = shadowOn(new THREE.Mesh(new THREE.SphereGeometry(0.185, 16, 14), furMat));
  skull.scale.set(1.04, 0.96, 1.02);
  head.add(skull);

  const snout = shadowOn(new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.1, 6, 12), tanMat));
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.06, -0.16);
  head.add(snout);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), noseMat);
  nose.scale.set(1.2, 0.82, 0.9);
  nose.position.set(0, -0.025, -0.25);
  head.add(nose);

  const tongue = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.06, 4, 8), tongueMat);
  tongue.position.set(0, -0.14, -0.18);
  tongue.rotation.x = -0.6;
  head.add(tongue);

  addStylizedEye(head, -0.075, 0.05, -0.135, 0.65, 0x451a03);
  addStylizedEye(head, 0.075, 0.05, -0.135, 0.65, 0x451a03);

  const makeEar = (ex: number): THREE.Group => {
    const earPivot = new THREE.Group();
    earPivot.position.set(ex, 0.1, 0.04);
    const ear = shadowOn(new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.14, 6, 10), furMat));
    ear.position.set(ex < 0 ? -0.02 : 0.02, -0.06, 0.01);
    ear.rotation.z = ex < 0 ? 0.45 : -0.45;
    ear.rotation.x = 0.25;
    earPivot.add(ear);
    head.add(earPivot);
    return earPivot;
  };
  const leftEar = makeEar(-0.155);
  const rightEar = makeEar(0.155);

  // Fluffy wagging rounded tail
  const tail = shadowOn(new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.22, 6, 10), tanMat));
  tail.position.set(0, 0.15, 0.4);
  tail.rotation.x = 0.72;
  body.add(tail);

  // Articulated rounded legs + cute paw pads
  const legs: THREE.Group[] = [];
  const legPos: [number, number][] = [
    [-0.11, -0.2],
    [0.11, -0.2],
    [-0.11, 0.2],
    [0.11, 0.2],
  ];
  legPos.forEach(([lx, lz]) => {
    const g = new THREE.Group();
    g.position.set(lx, -0.1, lz);
    const leg = shadowOn(new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.18, 6, 10), furMat));
    leg.position.y = -0.12;
    g.add(leg);
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), tanMat);
    paw.scale.set(0.95, 0.65, 1.25);
    paw.position.set(0, -0.26, -0.025);
    g.add(paw);
    body.add(g);
    legs.push(g);
  });

  return { root, body, head, leftEar, rightEar, legs, tail };
}

// ==================== SLEEK ROUNDED METRO TRAINS ====================

export function createTrainModel(textures: ProceduralTextureLibrary, variant: number, moving: boolean): THREE.Group {
  const g = new THREE.Group();
  const w = GAME_CONFIG.trainWidth;
  const h = GAME_CONFIG.trainHeight;
  const l = GAME_CONFIG.trainLength;

  const sideMat = new THREE.MeshStandardMaterial({
    map: textures.trainSides[variant % textures.trainSides.length],
    roughness: 0.3,
    metalness: 0.42,
  });
  const frontMat = new THREE.MeshStandardMaterial({
    map: textures.trainFronts[variant % textures.trainFronts.length],
    roughness: 0.26,
    metalness: 0.38,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.48,
    metalness: 0.32,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.42,
    metalness: 0.78,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.2,
    metalness: 0.92,
  });
  const acMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.42,
    metalness: 0.55,
  });

  // Main car shell (preserves crisp painted doors/windows/routes)
  const carMaterials = [sideMat, sideMat, roofMat, darkMetal, frontMat, frontMat];
  const carBody = shadowOn(new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, h - 0.46, l - 0.14), carMaterials));
  carBody.position.y = 0.38 + (h - 0.46) / 2;
  g.add(carBody);

  // Smooth rounded vertical corner pillars to break sharp box edges!
  [-1, 1].forEach((sx) => {
    [-1, 1].forEach((sz) => {
      const corner = shadowOn(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, h - 0.46, 10), chromeMat));
      corner.position.set(sx * (w / 2 - 0.07), 0.38 + (h - 0.46) / 2, sz * (l / 2 - 0.1));
      g.add(corner);
    });
  });

  // Sleek arched rounded roof fairing (smooth vaulted cap with flat running crown at y=h)
  const roofArch = shadowOn(new THREE.Mesh(new RoundedBoxGeometry(w, 0.28, l, 4, 0.12), roofMat));
  roofArch.position.y = h - 0.08;
  g.add(roofArch);

  // Beveled HVAC cooling pods on roof
  [-3.8, 3.6].forEach((az) => {
    const unit = shadowOn(new THREE.Mesh(new RoundedBoxGeometry(1.18, 0.2, 1.9, 3, 0.07), acMat), false, true);
    unit.position.set(0, h + 0.05, az);
    g.add(unit);
    // Cooling fan grilles
    [-0.45, 0.45].forEach((fz) => {
      const grille = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.03, 12), darkMetal);
      grille.position.set(0, h + 0.155, az + fz);
      g.add(grille);
    });
  });

  // Articulated metro pantograph frame on center roof
  const pantoBase = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.07, 0.95, 2, 0.025), darkMetal);
  pantoBase.position.set(0, h + 0.06, 0);
  g.add(pantoBase);
  [-0.28, 0.28].forEach((px) => {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.92, 8), chromeMat);
    arm.position.set(px, h + 0.2, 0);
    arm.rotation.x = 1.25;
    g.add(arm);
  });
  const pantoBar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.32, 8), darkMetal);
  pantoBar.rotation.z = Math.PI / 2;
  pantoBar.position.set(0, h + 0.36, 0.32);
  g.add(pantoBar);

  // Chrome side boarding handrails beside doors
  [-1, 1].forEach((sx) => {
    [-4.1, 4.1].forEach((dz) => {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.15, 6), chromeMat);
      rail.position.set(sx * (w / 2 - 0.01), 1.3, dz);
      g.add(rail);
    });
  });

  // Rounded front aerodynamic bumper + coupler hook (facing +Z)
  const bumper = shadowOn(new THREE.Mesh(new RoundedBoxGeometry(w + 0.1, 0.32, 0.36, 3, 0.09), darkMetal));
  bumper.position.set(0, 0.36, l / 2 + 0.06);
  g.add(bumper);
  const coupler = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.36, 10), chromeMat);
  coupler.rotation.x = Math.PI / 2;
  coupler.position.set(0, 0.36, l / 2 + 0.26);
  g.add(coupler);

  // Rounded rear bumper & glowing red tail-lights (-Z)
  const rearBumper = shadowOn(new THREE.Mesh(new RoundedBoxGeometry(w + 0.06, 0.28, 0.24, 3, 0.08), darkMetal));
  rearBumper.position.set(0, 0.36, -l / 2 - 0.02);
  g.add(rearBumper);
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  [-0.64, 0.64].forEach((lx) => {
    const tailLamp = new THREE.Mesh(new THREE.CircleGeometry(0.12, 12), tailMat);
    tailLamp.rotation.y = Math.PI;
    tailLamp.position.set(lx, 0.92, -l / 2 - 0.08);
    g.add(tailLamp);
  });

  // Undercarriage chassis + flanged steel wheel bogies
  const chassis = shadowOn(new THREE.Mesh(new RoundedBoxGeometry(w - 0.28, 0.34, l - 0.6, 2, 0.06), darkMetal));
  chassis.position.y = 0.22;
  g.add(chassis);

  const wheelGeo = new THREE.CylinderGeometry(0.29, 0.29, 0.14, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.17, 10);
  hubGeo.rotateZ(Math.PI / 2);
  [-5.2, -3.5, 3.5, 5.2].forEach((wz) => {
    [-0.78, 0.78].forEach((wx) => {
      const wheel = new THREE.Mesh(wheelGeo, darkMetal);
      wheel.position.set(wx, 0.29, wz);
      g.add(wheel);
      const hub = new THREE.Mesh(hubGeo, chromeMat);
      hub.position.set(wx, 0.29, wz);
      g.add(hub);
    });
  });

  // Chrome headlamp bezels, warm lenses, beam cone & flashing amber roof beacon on moving express trains!
  if (moving) {
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    [-0.64, 0.64].forEach((lx) => {
      const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.032, 8, 16), chromeMat);
      bezel.position.set(lx, 0.9, l / 2 + 0.04);
      g.add(bezel);
      const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.17, 14), glowMat);
      lamp.position.set(lx, 0.9, l / 2 + 0.045);
      g.add(lamp);
    });
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), beaconMat);
    beacon.position.set(0, h + 0.26, l / 2 - 0.55);
    beacon.name = 'expressBeacon';
    g.add(beacon);

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.24, 6.6, 14, 1, true), beamMat);
    cone.rotation.x = -Math.PI / 2;
    cone.position.set(0, 0.85, l / 2 + 3.3);
    g.add(cone);
  }

  return g;
}

// ==================== BEVELED RAMPS & TUBULAR BARRIERS ====================

export function createRampModel(textures: ProceduralTextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const w = GAME_CONFIG.trainWidth;
  const h = GAME_CONFIG.trainHeight;
  const len = GAME_CONFIG.rampLength;

  const shape = new THREE.Shape();
  shape.moveTo(-len / 2, 0);
  shape.lineTo(len / 2, 0);
  shape.lineTo(-len / 2, h);
  shape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: w - 0.08,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  extrudeGeo.rotateY(-Math.PI / 2);
  extrudeGeo.translate((w - 0.08) / 2, 0, 0);

  const rampMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.52, metalness: 0.58 });
  const wedge = shadowOn(new THREE.Mesh(extrudeGeo, rampMat));
  g.add(wedge);

  const slopeAngle = Math.atan2(h, len);
  const slopeLen = Math.hypot(len, h);
  const deckBase = new THREE.Mesh(
    new RoundedBoxGeometry(w - 0.16, 0.08, slopeLen, 2, 0.025),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.5 }),
  );
  deckBase.position.set(0, h / 2 + 0.02, 0);
  deckBase.rotation.x = slopeAngle;
  g.add(deckBase);
  const deckMat = new THREE.MeshStandardMaterial({ map: textures.hazardStripe, roughness: 0.42, metalness: 0.14 });
  const deckTop = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.24, slopeLen - 0.12), deckMat);
  deckTop.position.set(0, h / 2 + 0.064, 0);
  deckTop.rotation.x = -Math.PI / 2 + slopeAngle;
  g.add(deckTop);

  // Tubular yellow safety side rails
  const railMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.25 });
  [-w / 2 + 0.06, w / 2 - 0.06].forEach((rx) => {
    const rail = shadowOn(new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, slopeLen, 10), railMat));
    rail.position.set(rx, h / 2 + 0.09, 0);
    rail.rotation.x = Math.PI / 2 + slopeAngle;
    g.add(rail);
  });

  return g;
}

export function createLowBarrierModel(textures: ProceduralTextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.8 });
  const footMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.78, metalness: 0.08 });
  const signMat = new THREE.MeshStandardMaterial({ map: textures.signLow, roughness: 0.35, metalness: 0.15 });

  [-0.95, 0.95].forEach((px) => {
    const foot = shadowOn(new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.16, 0.64, 3, 0.05), footMat));
    foot.position.set(px, 0.08, 0);
    g.add(foot);
    const post = shadowOn(new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.072, 1.18, 12), metalMat));
    post.position.set(px, 0.67, 0);
    g.add(post);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3 }));
    cap.position.set(px, 1.26, 0);
    g.add(cap);
  });

  const boardFrame = shadowOn(new THREE.Mesh(new RoundedBoxGeometry(2.26, 0.68, 0.16, 3, 0.045), metalMat));
  boardFrame.position.set(0, 0.86, 0);
  g.add(boardFrame);
  const frontSign = new THREE.Mesh(new THREE.PlaneGeometry(2.08, 0.56), signMat);
  frontSign.position.set(0, 0.86, 0.084);
  g.add(frontSign);
  const backSign = new THREE.Mesh(new THREE.PlaneGeometry(2.08, 0.56), signMat);
  backSign.rotation.y = Math.PI;
  backSign.position.set(0, 0.86, -0.084);
  g.add(backSign);

  const lowerBar = shadowOn(new THREE.Mesh(new RoundedBoxGeometry(2.14, 0.14, 0.12, 2, 0.03), metalMat));
  lowerBar.position.set(0, 0.35, 0);
  g.add(lowerBar);
  const hazardMat = new THREE.MeshStandardMaterial({ map: textures.hazardStripe, roughness: 0.45 });
  const lowerFront = new THREE.Mesh(new THREE.PlaneGeometry(2.02, 0.11), hazardMat);
  lowerFront.position.set(0, 0.35, 0.063);
  g.add(lowerFront);
  const lowerBack = new THREE.Mesh(new THREE.PlaneGeometry(2.02, 0.11), hazardMat);
  lowerBack.rotation.y = Math.PI;
  lowerBack.position.set(0, 0.35, -0.063);
  g.add(lowerBack);

  return g;
}

export function createHighBarrierModel(textures: ProceduralTextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.8 });
  const footMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.78, metalness: 0.08 });
  const signMat = new THREE.MeshStandardMaterial({ map: textures.signHigh, roughness: 0.35, metalness: 0.15 });

  [-1.02, 1.02].forEach((px) => {
    const foot = shadowOn(new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.18, 0.66, 3, 0.05), footMat));
    foot.position.set(px, 0.09, 0);
    g.add(foot);
    const post = shadowOn(new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.08, 2.38, 12), metalMat));
    post.position.set(px, 1.24, 0);
    g.add(post);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    lamp.position.set(px, 2.5, 0);
    g.add(lamp);
  });

  // High board with clear roll-under opening (bottom edge at y = 1.05m)
  const boardFrame = shadowOn(new THREE.Mesh(new RoundedBoxGeometry(2.3, 0.84, 0.18, 3, 0.05), metalMat));
  boardFrame.position.set(0, 1.48, 0);
  g.add(boardFrame);
  const frontSign = new THREE.Mesh(new THREE.PlaneGeometry(2.12, 0.7), signMat);
  frontSign.position.set(0, 1.48, 0.094);
  g.add(frontSign);
  const backSign = new THREE.Mesh(new THREE.PlaneGeometry(2.12, 0.7), signMat);
  backSign.rotation.y = Math.PI;
  backSign.position.set(0, 1.48, -0.094);
  g.add(backSign);

  const topBar = shadowOn(new THREE.Mesh(new RoundedBoxGeometry(2.36, 0.16, 0.18, 2, 0.03), metalMat));
  topBar.position.set(0, 2.38, 0);
  g.add(topBar);
  const hazardMat = new THREE.MeshStandardMaterial({ map: textures.hazardStripe, roughness: 0.45 });
  const topFront = new THREE.Mesh(new THREE.PlaneGeometry(2.22, 0.12), hazardMat);
  topFront.position.set(0, 2.38, 0.093);
  g.add(topFront);
  const topBack = new THREE.Mesh(new THREE.PlaneGeometry(2.22, 0.12), hazardMat);
  topBack.rotation.y = Math.PI;
  topBack.position.set(0, 2.38, -0.093);
  g.add(topBack);

  return g;
}

// ==================== GLOSSY COLLECTIBLES & PROPS ====================

export function createCoinGeometry(): { coinMesh: THREE.Group } {
  const coinMesh = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0x78350f,
    emissiveIntensity: 0.3,
    roughness: 0.14,
    metalness: 0.94,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    roughness: 0.12,
    metalness: 0.96,
  });
  const disk = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.095, 22), goldMat);
  disk.rotation.x = Math.PI / 2;
  coinMesh.add(disk);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 8, 22), rimMat);
  coinMesh.add(ring);

  // Embossed golden star on both sides
  const starGeo = new THREE.ExtrudeGeometry(makeStarShape(0.16, 0.072, 5), { depth: 0.13, bevelEnabled: false });
  starGeo.translate(0, 0, -0.065);
  const star = new THREE.Mesh(starGeo, rimMat);
  coinMesh.add(star);

  // Subtle crimson outer danger ring shown only during No Coin runs
  const warnRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.47, 0.032, 8, 22),
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.78 }),
  );
  warnRing.name = 'nocoinRing';
  warnRing.visible = false;
  coinMesh.add(warnRing);

  return { coinMesh };
}

export function createMysteryBoxModel(textures: ProceduralTextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const boxMat = new THREE.MeshStandardMaterial({
    map: textures.mysteryBox,
    roughness: 0.24,
    metalness: 0.28,
    emissive: 0x581c87,
    emissiveIntensity: 0.22,
  });
  const cube = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.82, 0.82), boxMat);
  g.add(cube);

  const metalMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.22, metalness: 0.88 });
  const ribbon1 = new THREE.Mesh(new RoundedBoxGeometry(0.88, 0.88, 0.13, 2, 0.03), metalMat);
  const ribbon2 = new THREE.Mesh(new RoundedBoxGeometry(0.13, 0.88, 0.88, 2, 0.03), metalMat);
  const cornerGeo = new THREE.SphereGeometry(0.085, 8, 8);
  [-0.38, 0.38].forEach((cx) => {
    [-0.38, 0.38].forEach((cy) => {
      [-0.38, 0.38].forEach((cz) => {
        const cap = new THREE.Mesh(cornerGeo, metalMat);
        cap.position.set(cx, cy, cz);
        g.add(cap);
      });
    });
  });
  g.add(ribbon1, ribbon2);

  const orbit = new THREE.Mesh(
    new THREE.TorusGeometry(0.75, 0.042, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.8 }),
  );
  orbit.rotation.x = Math.PI / 3;
  g.add(orbit);

  return g;
}

export function createPbGateModel(textures: ProceduralTextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.3, metalness: 0.6 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.88 });

  [-5.2, 5.2].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 6.2, 12), postMat);
    post.position.set(px, 3.1, 0);
    g.add(post);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.25, 14), postMat);
    base.position.set(px, 0.12, 0);
    g.add(base);
    const strip = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6.0, 10), glowMat);
    strip.position.set(px, 3.0, 0.16);
    g.add(strip);
  });

  const bannerGroup = new THREE.Group();
  bannerGroup.name = 'overheadBanner';
  bannerGroup.position.set(0, 5.6, 0);
  const bannerMat = new THREE.MeshStandardMaterial({
    map: textures.pbBanner,
    roughness: 0.3,
    emissive: 0x065f46,
    emissiveIntensity: 0.34,
  });
  const bannerFrame = new THREE.Mesh(new RoundedBoxGeometry(10.8, 1.85, 0.24, 3, 0.06), postMat);
  bannerGroup.add(bannerFrame);
  const bannerFront = new THREE.Mesh(new THREE.PlaneGeometry(10.25, 1.56), bannerMat);
  bannerFront.position.set(0, 0, 0.126);
  bannerGroup.add(bannerFront);
  const bannerBack = new THREE.Mesh(new THREE.PlaneGeometry(10.25, 1.56), bannerMat);
  bannerBack.rotation.y = Math.PI;
  bannerBack.position.set(0, 0, -0.126);
  bannerGroup.add(bannerBack);
  g.add(bannerGroup);

  const line = new THREE.Mesh(
    new THREE.PlaneGeometry(10.2, 0.55),
    new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  line.rotation.x = -Math.PI / 2;
  line.position.y = 0.03;
  g.add(line);

  return g;
}

export function createPowerUpModel(type: PowerUpType): THREE.Group {
  const g = new THREE.Group();
  const haloColor = new THREE.Color(GAME_CONFIG.powerUpColors[type]);
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.6, 0.052, 10, 28),
    new THREE.MeshBasicMaterial({ color: haloColor, transparent: true, opacity: 0.8 }),
  );
  g.add(halo);

  if (type === 'jetpack') {
    const tankMat = new THREE.MeshPhysicalMaterial({ color: 0xf97316, roughness: 0.24, metalness: 0.65, clearcoat: 0.9 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.9 });
    [-0.17, 0.17].forEach((x) => {
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.36, 8, 14), tankMat);
      tank.position.x = x;
      g.add(tank);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.018, 6, 16), trimMat);
      band.rotation.x = Math.PI / 2;
      band.position.set(x, 0.04, 0);
      g.add(band);
    });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.38, 12), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    flame.rotation.x = Math.PI;
    flame.position.y = -0.44;
    g.add(flame);
  } else if (type === 'magnet') {
    const redMat = new THREE.MeshPhysicalMaterial({ color: 0xef4444, roughness: 0.26, metalness: 0.48, clearcoat: 0.8 });
    const tipMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.9 });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.105, 12, 22, Math.PI), redMat);
    arch.rotation.z = Math.PI;
    arch.position.y = -0.02;
    g.add(arch);
    [-0.28, 0.28].forEach((x) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.28, 12), redMat);
      leg.position.set(x, 0.12, 0);
      g.add(leg);
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.108, 0.13, 12), tipMat);
      tip.position.set(x, 0.3, 0);
      g.add(tip);
    });
  } else if (type === 'sneakers') {
    const limeMat = new THREE.MeshPhysicalMaterial({ color: 0x84cc16, roughness: 0.26, metalness: 0.22, clearcoat: 0.7 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.05 });
    const upper = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.28, 0.48, 3, 0.09), limeMat);
    upper.position.y = 0.04;
    g.add(upper);
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), whiteMat);
    toe.scale.set(1.05, 0.72, 1.1);
    toe.position.set(0, -0.04, -0.22);
    g.add(toe);
    const sole = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.1, 0.62, 3, 0.04), whiteMat);
    sole.position.set(0, -0.14, -0.02);
    g.add(sole);
    [-0.22, 0.22].forEach((wx, idx) => {
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), whiteMat);
      wing.scale.set(1.2, 0.38, 0.75);
      wing.rotation.z = idx === 0 ? -0.4 : 0.4;
      wing.position.set(wx, 0.16, 0.12);
      g.add(wing);
    });
  } else {
    // Glossy beveled 2x multiplier star badge
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.18, metalness: 0.94 });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.32, metalness: 0.45 });
    const starGeo = new THREE.ExtrudeGeometry(makeStarShape(0.38, 0.18, 5), {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.025,
      bevelSegments: 2,
    });
    starGeo.translate(0, 0, -0.07);
    const star = new THREE.Mesh(starGeo, goldMat);
    g.add(star);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.065, 10, 22), blueMat);
    g.add(ring);
  }

  return g;
}

// ==================== RICH URBAN ENVIRONMENT CHUNKS ====================

export function createEnvironmentChunk(textures: ProceduralTextureLibrary, chunkIndex: number): THREE.Group {
  const chunk = new THREE.Group();
  const len = GAME_CONFIG.chunkLength;
  const trackTotalWidth = 10.6;

  // Gravel track bed with sleepers
  const bed = new THREE.Mesh(
    new THREE.PlaneGeometry(trackTotalWidth, len),
    new THREE.MeshStandardMaterial({ map: textures.trackBed, roughness: 0.92, metalness: 0.02 }),
  );
  bed.rotation.x = -Math.PI / 2;
  bed.position.y = 0;
  bed.receiveShadow = true;
  chunk.add(bed);

  // Gleaming steel rails for all 3 lanes
  const railMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.24, metalness: 0.9 });
  const railGeo = new THREE.BoxGeometry(0.11, 0.12, len);
  GAME_CONFIG.lanes.forEach((laneX) => {
    [-0.72, 0.72].forEach((offset) => {
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.set(laneX + offset, 0.06, 0);
      rail.receiveShadow = true;
      chunk.add(rail);
    });
  });

  // Left and right concrete sidewalks
  const walkMat = new THREE.MeshStandardMaterial({ map: textures.concreteSidewalk, roughness: 0.84, metalness: 0.02 });
  [-6.8, 6.8].forEach((sx, idx) => {
    const walk = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.42, len), walkMat);
    walk.position.set(sx, 0.21, 0);
    if (idx === 0) walk.rotation.y = Math.PI;
    walk.receiveShadow = true;
    chunk.add(walk);
  });

  // Ground skirt outside walls
  const groundSkirtMat = new THREE.MeshStandardMaterial({ color: 0xb7ab98, roughness: 0.95 });
  [-18, 18].forEach((gx) => {
    const skirt = new THREE.Mesh(new THREE.PlaneGeometry(24, len), groundSkirtMat);
    skirt.rotation.x = -Math.PI / 2;
    skirt.position.set(gx, 0.4, 0);
    chunk.add(skirt);
  });

  // Graffiti brick or tiled tunnel retaining walls along both sides
  const isTunnel = chunkIndex % 5 === 3;
  [-8.4, 8.4].forEach((wx, sideIdx) => {
    const wallTex = isTunnel
      ? textures.tunnelWall
      : textures.brickWalls[(chunkIndex + sideIdx) % textures.brickWalls.length];
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: isTunnel ? 0.42 : 0.88,
      metalness: isTunnel ? 0.14 : 0.02,
    });
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.65, isTunnel ? 11.4 : 4.4, len), wallMat);
    wall.position.set(wx, isTunnel ? 5.7 : 2.2, 0);
    wall.receiveShadow = true;
    chunk.add(wall);

    if (!isTunnel) {
      const cap = new THREE.Mesh(
        new RoundedBoxGeometry(0.92, 0.34, len, 2, 0.06),
        new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.78 }),
      );
      cap.position.set(wx, 4.45, 0);
      chunk.add(cap);
    }
  });

  // High subway tunnel overpass with rounded ceiling lights & neon side speed strips
  if (isTunnel) {
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78, metalness: 0.28 });
    const tunnelRoof = new THREE.Mesh(new THREE.BoxGeometry(17.6, 0.75, len), roofMat);
    tunnelRoof.position.set(0, 11.35, 0);
    chunk.add(tunnelRoof);

    const stripMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    [-10, 0, 10].forEach((lz) => {
      const strip = new THREE.Mesh(new RoundedBoxGeometry(9.2, 0.14, 0.46, 2, 0.05), stripMat);
      strip.position.set(0, 10.92, lz);
      chunk.add(strip);
    });

    // Sleek glowing cyan/amber tunnel wall speed strips for dramatic velocity rush!
    const neonMat = new THREE.MeshBasicMaterial({ color: chunkIndex % 10 === 3 ? 0x38bdf8 : 0xf59e0b });
    [-8.02, 8.02].forEach((nx) => {
      const lowerRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, len), neonMat);
      lowerRail.position.set(nx, 3.6, 0);
      const upperRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, len), neonMat);
      upperRail.position.set(nx, 7.2, 0);
      chunk.add(lowerRail, upperRail);
    });

    // Glowing tunnel entrance arch trim at front edge (+Z)
    const archTrimMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    [-8.02, 8.02].forEach((ax) => {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 10.6, 0.2), archTrimMat);
      edge.position.set(ax, 5.5, len / 2 - 0.12);
      chunk.add(edge);
    });
  }

  // Tubular steel catenary gantry arch + railway signals
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.36, metalness: 0.76 });
  [-6.2, 6.2].forEach((px) => {
    const pillar = shadowOn(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 7.6, 10), steelMat), true, false);
    pillar.position.set(px, 3.8, 0);
    chunk.add(pillar);
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.22, 10), steelMat);
    flange.position.set(px, 0.48, 0);
    chunk.add(flange);
  });
  const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 12.8, 10), steelMat);
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.set(0, 7.45, 0);
  chunk.add(crossbar);

  if (chunkIndex % 2 === 0) {
    const sigBox = new THREE.Mesh(new RoundedBoxGeometry(0.56, 1.38, 0.44, 3, 0.08), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45 }));
    sigBox.position.set(5.45, 5.2, 0.22);
    chunk.add(sigBox);
    const greenLamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    greenLamp.position.set(5.45, 5.5, 0.42);
    const amberLamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 10, 8),
      new THREE.MeshBasicMaterial({ color: chunkIndex % 4 === 0 ? 0xf59e0b : 0xef4444 }),
    );
    amberLamp.position.set(5.45, 4.95, 0.42);
    chunk.add(greenLamp, amberLamp);
  }

  // Overhead contact wires
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x334155 });
  GAME_CONFIG.lanes.forEach((lx) => {
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, len, 4), wireMat);
    wire.rotation.x = Math.PI / 2;
    wire.position.set(lx, 7.1, 0);
    chunk.add(wire);
  });

  // Curved gooseneck urban streetlamps
  const lampGlobeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  [-5.95, 5.95].forEach((lx, sIdx) => {
    const zPos = sIdx === 0 ? 11 : -11;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.1, 4.9, 10), steelMat);
    pole.position.set(lx, 2.65, zPos);
    chunk.add(pole);
    const arm = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.045, 6, 12, Math.PI * 0.72), steelMat);
    arm.position.set(lx + (sIdx === 0 ? 0.36 : -0.36), 4.9, zPos);
    arm.rotation.z = sIdx === 0 ? 0.2 : Math.PI - 0.9;
    chunk.add(arm);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), lampGlobeMat);
    globe.position.set(lx + (sIdx === 0 ? 0.68 : -0.68), 4.94, zPos);
    globe.name = 'streetLamp';
    chunk.add(globe);
  });

  // Urban skyline buildings with rooftop water towers & antennas
  const buildingDepth = 11.5;
  [-15.2, 15.2].forEach((bx, sideIdx) => {
    for (let b = 0; b < 2; b++) {
      const seed = (chunkIndex * 7 + sideIdx * 13 + b * 17) % 100;
      const bh = 11 + ((seed * 3) % 14);
      const facadeTex = textures.buildingFacades[(chunkIndex + sideIdx + b) % textures.buildingFacades.length];
      const mat = new THREE.MeshStandardMaterial({ map: facadeTex, roughness: 0.78, metalness: 0.08 });
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(buildingDepth, bh, len / 2 - 1.2), mat);
      bldg.position.set(bx + (sideIdx === 0 ? -((seed % 2) * 1.1) : (seed % 2) * 1.1), bh / 2, b === 0 ? -len / 4 : len / 4);
      bldg.receiveShadow = true;
      chunk.add(bldg);

      const parapet = new THREE.Mesh(
        new RoundedBoxGeometry(buildingDepth + 0.35, 0.56, len / 2 - 0.8, 2, 0.08),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.75 }),
      );
      parapet.position.set(bldg.position.x, bh + 0.25, bldg.position.z);
      chunk.add(parapet);

      if (b === 0 && (chunkIndex + sideIdx) % 2 === 0) {
        const tank = new THREE.Mesh(
          new THREE.CylinderGeometry(1.1, 1.1, 2.2, 14),
          new THREE.MeshStandardMaterial({ color: 0x7c5a3d, roughness: 0.85 }),
        );
        tank.position.set(bldg.position.x + (sideIdx === 0 ? 2.1 : -2.1), bh + 2.3, bldg.position.z);
        chunk.add(tank);
        const roofCone = new THREE.Mesh(
          new THREE.ConeGeometry(1.3, 0.95, 14),
          new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.58 }),
        );
        roofCone.position.set(tank.position.x, bh + 3.85, tank.position.z);
        chunk.add(roofCone);
      } else {
        const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 4.2, 8), steelMat);
        antenna.position.set(bldg.position.x, bh + 2.3, bldg.position.z);
        chunk.add(antenna);
        const beacon = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 8, 6),
          new THREE.MeshBasicMaterial({ color: 0xef4444 }),
        );
        beacon.position.set(bldg.position.x, bh + 4.42, bldg.position.z);
        beacon.name = 'roofBeacon';
        chunk.add(beacon);
      }
    }
  });

  // Lush rounded multi-lobe organic street trees (NO chunky Minecraft cubes!)
  if (!isTunnel) {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.92 });
    const leafColors = [0x2e8b57, 0x3b9a44, 0x4ca64c];
    [-7.2, 7.2].forEach((tx, sideIdx) => {
      const zOff = sideIdx === 0 ? -8 : 8;
      const trunk = shadowOn(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.25, 2.6, 10), trunkMat), false, true);
      trunk.position.set(tx, 1.5, zOff);
      chunk.add(trunk);

      const leafMat = new THREE.MeshStandardMaterial({
        color: leafColors[(chunkIndex + sideIdx) % leafColors.length],
        roughness: 0.78,
      });
      const lobes: [number, number, number, number][] = [
        [0, 3.15, 0, 1.05],
        [0.65, 3.0, 0.35, 0.76],
        [-0.58, 3.05, -0.35, 0.72],
        [0.18, 3.85, 0.12, 0.78],
        [-0.32, 3.7, 0.42, 0.65],
      ];
      lobes.forEach(([ox, oy, oz, r]) => {
        const lobe = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), leafMat);
        lobe.position.set(tx + ox * (sideIdx === 0 ? 1 : -1), oy, zOff + oz);
        lobe.scale.set(1.06, 0.92, 1.0);
        chunk.add(lobe);
      });
    });
  }

  // Rounded framed overhead billboards on gantries (lift smoothly during jetpack flight!)
  if (chunkIndex % 3 === 1 && !isTunnel) {
    const bannerGroup = new THREE.Group();
    bannerGroup.name = 'overheadBanner';
    bannerGroup.position.set(0, 9.0, 0);
    const bbTex = textures.billboards[chunkIndex % textures.billboards.length];
    const bbFrame = new THREE.Mesh(new RoundedBoxGeometry(6.8, 2.8, 0.3, 3, 0.08), steelMat);
    bannerGroup.add(bbFrame);
    const bbMat = new THREE.MeshStandardMaterial({ map: bbTex, roughness: 0.4 });
    const bbFront = new THREE.Mesh(new THREE.PlaneGeometry(6.35, 2.4), bbMat);
    bbFront.position.set(0, 0, 0.156);
    bannerGroup.add(bbFront);
    const bbBack = new THREE.Mesh(new THREE.PlaneGeometry(6.35, 2.4), bbMat);
    bbBack.rotation.y = Math.PI;
    bbBack.position.set(0, 0, -0.156);
    bannerGroup.add(bbBack);
    chunk.add(bannerGroup);
  }

  return chunk;
}

// Vibrant Subway Surfers graffiti mural panel applied to the menu staging train
export function createMenuGraffitiMural(): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Bold street-art splash backdrop
  const bg = ctx.createLinearGradient(0, 0, 512, 256);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(0.5, '#1e3a8a');
  bg.addColorStop(1, '#312e81');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  // Diagonal neon paint splashes
  const splashes: [number, number, number, string][] = [
    [95, 110, 72, 'rgba(244,63,94,0.68)'],
    [250, 128, 92, 'rgba(56,189,248,0.65)'],
    [395, 115, 76, 'rgba(250,204,21,0.72)'],
    [165, 168, 56, 'rgba(132,204,22,0.58)'],
    [335, 82, 48, 'rgba(249,115,22,0.62)'],
  ];
  splashes.forEach(([x, y, r, color]) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  });

  // Spray speckles & paint drips
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = ['#fde047', '#38bdf8', '#fb7185', '#a3e635'][i % 4];
    const sx = (i * 79) % 512;
    const sy = (i * 43) % 256;
    ctx.beginPath();
    ctx.arc(sx, sy, 2 + (i % 5), 0, Math.PI * 2);
    ctx.fill();
  }
  [85, 152, 238, 315, 408].forEach((dx, idx) => {
    ctx.fillStyle = ['#fb7185', '#38bdf8', '#facc15', '#a3e635', '#f97316'][idx];
    ctx.fillRect(dx, 175, 8, 28 + (idx % 3) * 18);
    ctx.beginPath();
    ctx.arc(dx + 4, 203 + (idx % 3) * 18, 5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Chunky graffiti lettering "DASH!"
  ctx.save();
  ctx.translate(256, 134);
  ctx.rotate(-0.07);
  ctx.font = 'italic 900 108px "Archivo", Impact, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 22;
  ctx.strokeStyle = '#090f20';
  ctx.strokeText('DASH!', 0, 6);
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#ffffff';
  ctx.strokeText('DASH!', 0, 0);
  const textGrad = ctx.createLinearGradient(0, -54, 0, 54);
  textGrad.addColorStop(0, '#fef08a');
  textGrad.addColorStop(0.55, '#facc15');
  textGrad.addColorStop(1, '#f97316');
  ctx.fillStyle = textGrad;
  ctx.fillText('DASH!', 0, 0);
  ctx.restore();

  // Subtle dashed crown doodle above
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(96, 62);
  ctx.lineTo(106, 36);
  ctx.lineTo(126, 54);
  ctx.lineTo(142, 26);
  ctx.lineTo(156, 54);
  ctx.lineTo(176, 36);
  ctx.lineTo(186, 62);
  ctx.closePath();
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 2.35),
    new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.38,
      metalness: 0.08,
      emissive: 0x1e293b,
      emissiveIntensity: 0.16,
    }),
  );
  return panel;
}
