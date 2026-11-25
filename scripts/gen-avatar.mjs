// Generates the placeholder avatar: public/assets/models/avatar.glb
// Run from the project root:  node scripts/gen-avatar.mjs
//
// Faceless, hairless mannequin built from lofted oval cross-sections.
// Metres, Y-up, standing on y = 0, facing +Z. A-pose rest (arms 45 degrees down).
// One skinned sub-mesh per Body_Zone, one shared skin, one neutral material,
// exactly two clips: `stand` and `lying`.
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import {
  add, sub, scale, cross, normalize, smoothstep,
  sampleProfile, chainWeights, mixWeights, loft, toBuffers,
} from './lib/mesh.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'public/assets/models/avatar.glb');

const X = [1, 0, 0];
const Y = [0, 1, 0];
const Z = [0, 0, 1];
const SQ = Math.SQRT1_2;

// ---------------------------------------------------------------- skeleton
// [name, parent, world rest position]. All rest rotations are identity.
const JOINTS = [
  ['root', null, [0, 0, 0]],
  ['hips', 'root', [0, 0.95, 0]],
  ['spine', 'hips', [0, 1.05, 0]],
  ['spine1', 'spine', [0, 1.17, 0]],
  ['chest', 'spine1', [0, 1.29, 0]],
  ['upperChest', 'chest', [0, 1.39, 0]],
  ['neck', 'upperChest', [0, 1.49, -0.005]],
  ['neck1', 'neck', [0, 1.56, -0.002]],
  ['head', 'neck1', [0, 1.62, 0]],
  ['headEnd', 'head', [0, 1.757, 0]],
];
const armPoints = (sg) => {
  const d = [sg * SQ, -SQ, 0];
  const upperArm = [sg * 0.165, 1.42, 0];
  const elbow = add(upperArm, scale(d, 0.29));
  const wrist = add(elbow, scale(d, 0.26));
  const tip = add(wrist, scale(d, 0.18));
  return { d, upperArm, elbow, wrist, tip };
};
for (const [side, sg] of [['L', 1], ['R', -1]]) {
  const a = armPoints(sg);
  JOINTS.push(
    [`shoulder${side}`, 'upperChest', [sg * 0.03, 1.44, 0]],
    [`upperArm${side}`, `shoulder${side}`, a.upperArm],
    [`lowerArm${side}`, `upperArm${side}`, a.elbow],
    [`hand${side}`, `lowerArm${side}`, a.wrist],
    [`handTip${side}`, `hand${side}`, a.tip],
  );
}
for (const [side, sg] of [['L', 1], ['R', -1]]) {
  JOINTS.push(
    [`upperLeg${side}`, 'hips', [sg * 0.09, 0.92, 0]],
    [`lowerLeg${side}`, `upperLeg${side}`, [sg * 0.088, 0.5, 0.005]],
    [`foot${side}`, `lowerLeg${side}`, [sg * 0.086, 0.08, 0]],
    [`toe${side}`, `foot${side}`, [sg * 0.088, 0.02, 0.12]],
    [`toeEnd${side}`, `toe${side}`, [sg * 0.088, 0.02, 0.205]],
  );
}
const J = Object.fromEntries(JOINTS.map(([n], i) => [n, i]));

// ---------------------------------------------------------------- zones
const ringsAlong = (count, s0, s1, fn) =>
  Array.from({ length: count }, (_, i) => fn(s0 + ((s1 - s0) * i) / (count - 1)));

function torso() {
  // [y, rx, rz, dz]
  const P = [
    [0.86, 0.12, 0.09, -0.005],
    [0.9, 0.165, 0.105, -0.01],
    [0.95, 0.18, 0.112, -0.012],
    [1.01, 0.17, 0.102, -0.008],
    [1.07, 0.148, 0.092, 0],
    [1.11, 0.135, 0.088, 0],
    [1.17, 0.143, 0.093, 0.004],
    [1.25, 0.158, 0.103, 0.01],
    [1.32, 0.166, 0.11, 0.012],
    [1.39, 0.172, 0.103, 0.006],
    [1.44, 0.175, 0.09, 0],
    [1.48, 0.15, 0.075, -0.005],
    [1.51, 0.095, 0.06, -0.005],
    [1.53, 0.055, 0.05, -0.005],
  ];
  const rings = ringsAlong(30, 0.86, 1.53, (y) => {
    const [a, b, dz] = sampleProfile(P, y);
    return { c: [0, y, dz], u: X, v: Z, a, b, n: 2.3, s: y };
  });
  const chain = [J.hips, J.spine, J.spine1, J.chest, J.upperChest, J.neck];
  const bounds = [[1.0, 0.04], [1.11, 0.04], [1.23, 0.04], [1.35, 0.04], [1.5, 0.025]];
  const weightFn = (p, s) => {
    const base = chainWeights(s, chain, bounds);
    // Upper outer torso follows the clavicle a little so shoulders deform with the arm.
    const k = 0.5 * smoothstep(0.1, 0.17, Math.abs(p[0])) * smoothstep(1.34, 1.42, p[1]);
    return k > 0 ? mixWeights(base, [[p[0] > 0 ? J.shoulderL : J.shoulderR, 1]], k) : base;
  };
  return loft({ rings, segments: 48, capStart: { depth: 0.04, steps: 5 }, capEnd: { depth: 0.015, steps: 4 }, weightFn });
}

function neck() {
  const P = [
    [1.43, 0.052, 0.05, -0.005],
    [1.52, 0.048, 0.048, -0.004],
    [1.61, 0.046, 0.048, 0],
  ];
  const rings = ringsAlong(10, 1.43, 1.61, (y) => {
    const [a, b, dz] = sampleProfile(P, y);
    return { c: [0, y, dz], u: X, v: Z, a, b, s: y };
  });
  const chain = [J.upperChest, J.neck, J.neck1, J.head];
  const bounds = [[1.49, 0.03], [1.56, 0.02], [1.61, 0.02]];
  return loft({
    rings, segments: 32, capStart: { depth: 0.02, steps: 3 }, capEnd: { depth: 0.02, steps: 3 },
    weightFn: (p, s) => chainWeights(s, chain, bounds),
  });
}

function head() {
  const cy = 1.645;
  const ry = 0.112;
  const rx = 0.074;
  const rz = 0.092;
  const phi0 = 0.12;
  const rings = ringsAlong(30, phi0, Math.PI - phi0, (phi) => {
    const h = -Math.cos(phi); // -1 bottom (chin), +1 crown
    const jaw = 1 - 0.16 * smoothstep(0, -0.9, h);
    const dz = 0.012 * smoothstep(0, -0.8, h) - 0.006 * smoothstep(0, 0.7, h);
    const y = cy + ry * h;
    return { c: [0, y, 0.005 + dz], u: X, v: Z, a: rx * Math.sin(phi) * jaw, b: rz * Math.sin(phi), s: y };
  });
  const cap = { depth: ry * (1 - Math.cos(phi0)), steps: 1 };
  return loft({
    rings, segments: 40, capStart: cap, capEnd: cap,
    weightFn: (p, s) => chainWeights(s, [J.neck1, J.head], [[1.585, 0.03]]),
  });
}

function arm(side, sg) {
  const { d, upperArm } = armPoints(sg);
  const p0 = sub(upperArm, scale(d, 0.04));
  const v = normalize(cross(d, Z));
  // [s, depth radius, lateral radius]
  const P = [
    [0, 0.045, 0.045],
    [0.06, 0.05, 0.052],
    [0.14, 0.045, 0.046],
    [0.24, 0.041, 0.042],
    [0.33, 0.034, 0.035],
    [0.4, 0.036, 0.036],
    [0.5, 0.031, 0.03],
    [0.59, 0.025, 0.021],
    [0.61, 0.025, 0.021],
  ];
  const rings = ringsAlong(22, 0, 0.61, (s) => {
    const [a, b] = sampleProfile(P, s);
    return { c: add(p0, scale(d, s)), u: Z, v, a, b, s };
  });
  const chain = [J[`shoulder${side}`], J[`upperArm${side}`], J[`lowerArm${side}`], J[`hand${side}`]];
  const bounds = [[0.04, 0.04], [0.33, 0.04], [0.59, 0.025]];
  return loft({
    rings, segments: 24, capStart: { depth: 0.045, steps: 5 }, capEnd: { depth: 0.01, steps: 3 },
    weightFn: (p, s) => chainWeights(s, chain, bounds),
  });
}

function hand(side, sg) {
  const { d, wrist } = armPoints(sg);
  const p0 = sub(wrist, scale(d, 0.02));
  const v = normalize(cross(d, Z));
  // [s, width (front-back), thickness]
  const P = [
    [0, 0.026, 0.021],
    [0.03, 0.034, 0.02],
    [0.07, 0.044, 0.019],
    [0.11, 0.044, 0.017],
    [0.15, 0.04, 0.015],
    [0.18, 0.032, 0.013],
  ];
  const rings = ringsAlong(14, 0, 0.18, (s) => {
    const [a, b] = sampleProfile(P, s);
    return { c: add(p0, scale(d, s)), u: Z, v, a, b, n: 2.5, s };
  });
  return loft({
    rings, segments: 20, capStart: { depth: 0.01, steps: 3 }, capEnd: { depth: 0.022, steps: 5 },
    weightFn: (p, s) => chainWeights(s, [J[`lowerArm${side}`], J[`hand${side}`]], [[0.02, 0.02]]),
  });
}

function leg(side, sg) {
  const top = [sg * 0.095, 1.0, 0];
  const bottom = [sg * 0.086, 0.05, 0];
  const len = Math.hypot(...sub(bottom, top));
  const d = normalize(sub(bottom, top));
  const v = normalize(cross(d, Z));
  // [s, depth radius, lateral radius, dz]
  const P = [
    [0, 0.07, 0.07, 0],
    [0.07, 0.088, 0.09, -0.004],
    [0.25, 0.075, 0.072, 0],
    [0.4, 0.058, 0.056, 0.004],
    [0.5, 0.05, 0.048, 0.008],
    [0.58, 0.054, 0.048, 0],
    [0.66, 0.056, 0.05, -0.008],
    [0.82, 0.04, 0.036, -0.004],
    [0.9, 0.032, 0.03, 0],
    [len, 0.032, 0.03, 0],
  ];
  const rings = ringsAlong(26, 0, len, (s) => {
    const [a, b, dz] = sampleProfile(P, s);
    return { c: add(add(top, scale(d, s)), [0, 0, dz]), u: Z, v, a, b, s };
  });
  const chain = [J.hips, J[`upperLeg${side}`], J[`lowerLeg${side}`], J[`foot${side}`]];
  const bounds = [[0.08, 0.06], [0.5, 0.05], [0.92, 0.03]];
  return loft({
    rings, segments: 28, capStart: { depth: 0.04, steps: 4 }, capEnd: { depth: 0.015, steps: 3 },
    weightFn: (p, s) => chainWeights(s, chain, bounds),
  });
}

function foot(side, sg) {
  const x = sg * 0.088;
  // [z, half width, half height, centre y]
  const P = [
    [-0.05, 0.028, 0.03, 0.035],
    [-0.035, 0.036, 0.045, 0.047],
    [0, 0.04, 0.062, 0.062],
    [0.05, 0.045, 0.045, 0.045],
    [0.1, 0.048, 0.032, 0.033],
    [0.15, 0.046, 0.024, 0.025],
    [0.185, 0.038, 0.018, 0.019],
  ];
  const rings = ringsAlong(16, -0.05, 0.185, (z) => {
    const [a, b, cy] = sampleProfile(P, z);
    return { c: [x, cy, z], u: X, v: Y, a, b, n: 2.4, s: z };
  });
  const weightFn = (p, s) => {
    const base = chainWeights(s, [J[`foot${side}`], J[`toe${side}`]], [[0.12, 0.03]]);
    const k = smoothstep(0.07, 0.12, p[1]);
    return k > 0 ? mixWeights(base, [[J[`lowerLeg${side}`], 1]], k) : base;
  };
  return loft({ rings, segments: 20, capStart: { depth: 0.02, steps: 4 }, capEnd: { depth: 0.025, steps: 4 }, weightFn });
}

const ZONES = [
  ['head', head()],
  ['neck', neck()],
  ['torso', torso()],
  ['armL', arm('L', 1)],
  ['armR', arm('R', -1)],
  ['handL', hand('L', 1)],
  ['handR', hand('R', -1)],
  ['legL', leg('L', 1)],
  ['legR', leg('R', -1)],
  ['footL', foot('L', 1)],
  ['footR', foot('R', -1)],
];

// ---------------------------------------------------------------- glTF document
const doc = new Document();
doc.getRoot().getAsset().generator = 'Kiroween scripts/gen-avatar.mjs';
const buffer = doc.createBuffer();
const accessor = (array, type) => doc.createAccessor().setArray(array).setType(type).setBuffer(buffer);
const scene = doc.createScene('Avatar');
doc.getRoot().setDefaultScene(scene);

const nodes = {};
for (const [name, parent, pos] of JOINTS) {
  const parentPos = parent ? JOINTS[J[parent]][2] : [0, 0, 0];
  const node = doc.createNode(name).setTranslation(sub(pos, parentPos));
  nodes[name] = node;
  if (parent) nodes[parent].addChild(node);
  else scene.addChild(node);
}

const ibm = new Float32Array(JOINTS.length * 16);
JOINTS.forEach(([, , pos], i) => {
  ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -pos[0], -pos[1], -pos[2], 1], i * 16);
});
const skin = doc.createSkin('avatarSkin').setSkeleton(nodes.root).setInverseBindMatrices(accessor(ibm, 'MAT4'));
for (const [name] of JOINTS) skin.addJoint(nodes[name]);

const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const material = doc
  .createMaterial('avatarBody')
  .setBaseColorFactor([0xb8, 0xa9, 0xc9].map((c) => srgbToLinear(c / 255)).concat(1))
  .setRoughnessFactor(0.85)
  .setMetallicFactor(0);

let totalTriangles = 0;
for (const [zone, mesh] of ZONES) {
  const b = toBuffers(mesh);
  totalTriangles += b.triangleCount;
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', accessor(b.position, 'VEC3'))
    .setAttribute('NORMAL', accessor(b.normal, 'VEC3'))
    .setAttribute('JOINTS_0', accessor(b.joints, 'VEC4'))
    .setAttribute('WEIGHTS_0', accessor(b.weights, 'VEC4'))
    .setIndices(accessor(b.indices, 'SCALAR'))
    .setMaterial(material);
  // Node names carry a `body_` prefix so they never collide with the bone names
  // `head`, `handL`, `handR` (three.js would rename duplicates). extras.bodyZone holds the exact zone id.
  const gltfMesh = doc.createMesh(`body_${zone}`).addPrimitive(prim).setExtras({ bodyZone: zone });
  const node = doc.createNode(`body_${zone}`).setMesh(gltfMesh).setSkin(skin).setExtras({ bodyZone: zone });
  scene.addChild(node);
}

// ---------------------------------------------------------------- animations
const quatAxisAngle = (axis, angle) => {
  const s = Math.sin(angle / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)];
};
const quatFromTo = (from, to) => {
  const f = normalize(from);
  const t = normalize(to);
  const axis = normalize(cross(f, t));
  const angle = Math.acos(Math.min(1, Math.max(-1, f[0] * t[0] + f[1] * t[1] + f[2] * t[2])));
  return quatAxisAngle(axis, angle);
};
const IDQ = [0, 0, 0, 1];
const times = new Float32Array([0, 1]);

function addClip(name, tracks) {
  const anim = doc.createAnimation(name);
  for (const [nodeName, path, value] of tracks) {
    const sampler = doc
      .createAnimationSampler()
      .setInput(accessor(times, 'SCALAR'))
      .setOutput(accessor(new Float32Array([...value, ...value]), value.length === 4 ? 'VEC4' : 'VEC3'))
      .setInterpolation('LINEAR');
    const channel = doc.createAnimationChannel().setTargetNode(nodes[nodeName]).setTargetPath(path).setSampler(sampler);
    anim.addSampler(sampler).addChannel(channel);
  }
}

// `stand`: rest A-pose held. Same channels as `lying` so switching clips fully resets.
addClip('stand', [
  ['root', 'translation', [0, 0, 0]],
  ['root', 'rotation', IDQ],
  ['upperArmL', 'rotation', IDQ],
  ['upperArmR', 'rotation', IDQ],
]);
// `lying`: on the left side along X, body centre line at y = 0.22 (side touches the floor).
// Lower (left) arm lies forward in front of the chest, upper (right) arm rests along the hip.
addClip('lying', [
  ['root', 'translation', [-0.9, 0.22, 0]],
  ['root', 'rotation', quatAxisAngle(Z, -Math.PI / 2)],
  ['upperArmL', 'rotation', quatFromTo(armPoints(1).d, [-0.15, -0.25, 0.956])],
  ['upperArmR', 'rotation', quatAxisAngle(Z, (40 * Math.PI) / 180)],
]);

mkdirSync(dirname(OUT), { recursive: true });
await new NodeIO().write(OUT, doc);
console.log(`wrote ${OUT}: ${totalTriangles} triangles, ${JOINTS.length} joints, ${ZONES.length} zones`);
