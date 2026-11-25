// Generates the PoC garment: public/assets/3d/garments/cape-black-floor.glb
// Run from the project root after the avatar exists:  node scripts/gen-cape.mjs
//
// Floor-length cape, open at the front, hanging from a yoke that rests over the neck and
// shoulders and falls behind the A-pose arms. Same conventions as gen-avatar.mjs: metres,
// Y-up, feet on y = 0, facing +Z, rest pose = bind pose.
//
// Construction (a scripted stand-in for the Blender steps in design.md "Garments"):
//  1. A grid of NU columns x NV rows: yoke rows from the neckline to the shoulder line, then
//     skirt rows of elliptical arcs down to the hem, with baked flutes that grow toward the hem.
//  2. Shrinkwrap with offset: yoke rows are pulled onto the real avatar surface at the layer
//     offset; every vertex closer than the offset is pushed out along the body normal.
//  3. Solidify: the fitted grid is the crimson `lining` (normals toward the body); the black
//     `primary` outer shell is the grid offset outward by THICKNESS; a rim band joins the two
//     around the neckline, front edges and hem, so the edge thickness is real geometry.
//
// Skinning: the file carries a copy of the avatar armature (same joint names, order, rest
// translations and inverse bind matrices, read from avatar.glb). The scene builder rebinds
// the cape to the avatar's own skeleton by joint name, so one pose drives both
// (design.md: garments share the avatar armature).
import { mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { add, sub, scale, dot, normalize, smoothstep, sampleProfile, chainWeights, mixWeights, computeNormals, packSkin } from './lib/mesh.mjs';
import { buildField, readMeshes } from './lib/clearance.mjs';
import { CAPE } from './lib/cape-spec.mjs';
// Read-only data imports (no edits under src/).
import { SLOT_LAYER } from '../src/data/taxonomy.js';
import { colours } from '../src/data/colours.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const AVATAR = resolve(ROOT, CAPE.avatarFile);
const OUT = resolve(ROOT, CAPE.file);

const LAYER = SLOT_LAYER.outerwear; // 4
const OFFSET = CAPE.layerOffsetPerLayer * LAYER; // design.md Layering: 4 mm per layer -> 16 mm
const THICKNESS = CAPE.thickness; // outer shell to lining
const HEM_Y = CAPE.hemY;
const NU = 48; // columns, front edge to front edge around the back
const NY = 8; // yoke rows (neckline .. just above the shoulder line)
const NS = 40; // skirt rows (shoulder line .. hem)
const NV = NY + NS;
const SL_Y = 1.42; // shoulder line height (top of the skirt)
const DEG = Math.PI / 180;

// ---------------------------------------------------------------- avatar reference
const { doc: avatarDoc, meshes: bodyMeshes } = await readMeshes(AVATAR);
const field = buildField(bodyMeshes.filter((m) => m.extras.bodyZone));
const avatarSkin = avatarDoc.getRoot().listSkins()[0];
const avatarJoints = avatarSkin.listJoints();
const J = Object.fromEntries(avatarJoints.map((n, i) => [n.getName(), i]));

// ---------------------------------------------------------------- base surface
const lerp = (a, b, t) => add(a, scale(sub(b, a), t));

function neckline(u) {
  const phi = u * 95 * DEG;
  return [0.066 * Math.sin(phi), 1.555 - 0.012 * u * u, -0.004 - 0.064 * Math.cos(phi)];
}

// Skirt arc profile by height: [y, A (half width), B (depth), zc (arc centre z), edge angle deg].
const SKIRT = [
  [HEM_Y, 0.44, 0.2, -0.02, 115],
  [0.4, 0.4, 0.17, -0.03, 110],
  [0.8, 0.36, 0.14, -0.05, 100],
  [0.95, 0.34, 0.12, -0.065, 92],
  [1.1, 0.32, 0.1, -0.07, 90],
  [1.3, 0.29, 0.07, -0.07, 90],
  [SL_Y, 0.26, 0.05, -0.065, 90],
];

function skirtPoint(u, y, folds) {
  const [A, B, zc, edge] = sampleProfile(SKIRT, y);
  const th = u * edge * DEG;
  const p = [A * Math.sin(th), y, zc - B * Math.cos(th)];
  if (!folds) return p;
  // Baked drape: flutes along the arc normal, zero at the shoulder line, deepest at the hem.
  const n = normalize([Math.sin(th) / A, 0, -Math.cos(th) / B]);
  const amp = 0.028 * smoothstep(SL_Y - 0.04, 0, y) ** 1.3;
  const f = 0.75 * Math.cos(Math.PI * 3.5 * u + 0.6 * (SL_Y - y)) + 0.25 * Math.cos(Math.PI * 7.3 * u + 1.3);
  return add(p, scale(n, amp * (0.8 * f + 0.2)));
}

const grid = []; // lining positions, index j * NU + i
const rowY = [];
for (let j = 0; j < NV; j++) {
  for (let i = 0; i < NU; i++) {
    const u = -1 + (2 * i) / (NU - 1);
    if (j < NY) {
      const t = j / NY;
      const p = lerp(neckline(u), skirtPoint(u, SL_Y, false), t);
      p[1] += 0.045 * Math.sin(Math.PI * t) * (0.4 + 0.6 * Math.abs(u)); // arch over the shoulders
      grid.push(p);
    } else {
      const s = (j - NY) / (NS - 1);
      const y = SL_Y - (SL_Y - HEM_Y) * s ** 1.15;
      grid.push(skirtPoint(u, y, true));
    }
  }
}
const at = (j, i) => j * NU + i;
// Shrinkwrap weight: full on the upper yoke, fading to zero at the shoulder line.
const wrapWeight = (j) => (j >= NY ? 0 : 1 - smoothstep(0.5, 1, j / NY));

// ---------------------------------------------------------------- fit to the body
function fitVertex(k, pull) {
  const p = grid[k];
  const q = field.signed(p, 0.2);
  if (!Number.isFinite(q.d)) return false;
  const dir = q.inside ? q.n : scale(sub(p, q.cp), 1 / q.d);
  const target = add(q.cp, scale(dir, OFFSET));
  if (q.d < OFFSET - 1e-5) {
    grid[k] = target;
    return true;
  }
  if (pull > 0 && q.d - OFFSET < 0.06) grid[k] = lerp(p, target, pull);
  return false;
}

function smoothYoke(lambda) {
  const next = grid.map((p) => p.slice());
  for (let j = 0; j <= NY + 1; j++) {
    for (let i = 0; i < NU; i++) {
      const nb = [];
      const edgeRow = j === 0;
      const edgeCol = i === 0 || i === NU - 1;
      if (!edgeCol || edgeRow) {
        if (i > 0) nb.push(grid[at(j, i - 1)]);
        if (i < NU - 1) nb.push(grid[at(j, i + 1)]);
      }
      if (!edgeRow) {
        nb.push(grid[at(j - 1, i)]);
        nb.push(grid[at(j + 1, i)]);
      }
      if (nb.length < 2) continue;
      const avg = scale(nb.reduce(add, [0, 0, 0]), 1 / nb.length);
      next[at(j, i)] = lerp(grid[at(j, i)], avg, lambda);
    }
  }
  for (let k = 0; k < grid.length; k++) grid[k] = next[k];
}

let pushed = 0;
for (let it = 0; it < 6; it++) {
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) fitVertex(at(j, i), 0.6 * wrapWeight(j));
  smoothYoke(0.35);
}
for (let it = 0; it < 3; it++) {
  pushed = 0;
  for (let k = 0; k < grid.length; k++) if (fitVertex(k, 0)) pushed++;
}

// ---------------------------------------------------------------- shells
const quads = [];
for (let j = 0; j < NV - 1; j++) {
  for (let i = 0; i < NU - 1; i++) {
    const a = at(j, i), b = at(j, i + 1), c = at(j + 1, i + 1), d = at(j + 1, i);
    quads.push([a, b, c], [a, c, d]);
  }
}
// Orient so the normal points away from the body (outer winding).
{
  const k = at(NY + 15, NU >> 1);
  const n = computeNormals(grid, quads)[k];
  const q = field.closest(grid[k]);
  if (dot(n, sub(grid[k], q.cp)) < 0) for (const t of quads) [t[1], t[2]] = [t[2], t[1]];
}
const outward = computeNormals(grid, quads);
const outer = grid.map((p, k) => add(p, scale(outward[k], THICKNESS)));
for (let i = 0; i < NU; i++) outer[at(NV - 1, i)][1] = grid[at(NV - 1, i)][1]; // flat hem
const liningTris = quads.map(([a, b, c]) => [a, c, b]); // normals toward the body

// Rim band around the open edges: neckline, left front edge, hem, right front edge.
const loop = [];
for (let i = 0; i < NU; i++) loop.push([0, i]);
for (let j = 1; j < NV; j++) loop.push([j, NU - 1]);
for (let i = NU - 2; i >= 0; i--) loop.push([NV - 1, i]);
for (let j = NV - 2; j >= 1; j--) loop.push([j, 0]);
const rimPos = [];
const rimSrc = [];
for (const [j, i] of loop) {
  rimPos.push(grid[at(j, i)], outer[at(j, i)]);
  rimSrc.push(at(j, i), at(j, i));
}
const rimTris = [];
for (let m = 0; m < loop.length; m++) {
  const n = (m + 1) % loop.length;
  const [lp, op, lq, oq] = [2 * m, 2 * m + 1, 2 * n, 2 * n + 1];
  const [j, i] = loop[m];
  const inward = at(j === 0 ? 1 : j === NV - 1 ? NV - 2 : j, i === 0 ? 1 : i === NU - 1 ? NU - 2 : i);
  const out = sub(grid[at(j, i)], grid[inward]);
  const f = [
    (rimPos[lq][1] - rimPos[lp][1]) * (rimPos[op][2] - rimPos[lp][2]) - (rimPos[lq][2] - rimPos[lp][2]) * (rimPos[op][1] - rimPos[lp][1]),
    (rimPos[lq][2] - rimPos[lp][2]) * (rimPos[op][0] - rimPos[lp][0]) - (rimPos[lq][0] - rimPos[lp][0]) * (rimPos[op][2] - rimPos[lp][2]),
    (rimPos[lq][0] - rimPos[lp][0]) * (rimPos[op][1] - rimPos[lp][1]) - (rimPos[lq][1] - rimPos[lp][1]) * (rimPos[op][0] - rimPos[lp][0]),
  ];
  if (dot(f, out) >= 0) rimTris.push([lp, lq, oq], [lp, oq, op]);
  else rimTris.push([lp, oq, lq], [lp, op, oq]);
}

// ---------------------------------------------------------------- skin weights
function weightsAt(p) {
  const base = chainWeights(
    p[1],
    [J.hips, J.spine, J.spine1, J.chest, J.upperChest, J.neck],
    [[1.0, 0.06], [1.11, 0.06], [1.23, 0.06], [1.35, 0.06], [1.53, 0.03]],
  );
  // Over the shoulders the yoke follows the clavicle joints (never the upper arms).
  const k = 0.6 * smoothstep(0.1, 0.22, Math.abs(p[0])) * smoothstep(1.36, 1.44, p[1]);
  return k > 0 ? mixWeights(base, [[p[0] > 0 ? J.shoulderL : J.shoulderR, 1]], k) : base;
}
const gridSkin = grid.map(weightsAt);

// ---------------------------------------------------------------- glTF document
const doc = new Document();
doc.getRoot().getAsset().generator = 'Kiroween scripts/gen-cape.mjs';
const buffer = doc.createBuffer();
const accessor = (array, type) => doc.createAccessor().setArray(array).setType(type).setBuffer(buffer);
const scene = doc.createScene(CAPE.assetId);
doc.getRoot().setDefaultScene(scene);

// Copy of the avatar armature: same names, order, local rest translations.
const nodes = new Map();
for (const src of avatarJoints) nodes.set(src, doc.createNode(src.getName()).setTranslation(src.getTranslation()));
for (const src of avatarJoints) {
  for (const child of src.listChildren()) if (nodes.has(child)) nodes.get(src).addChild(nodes.get(child));
}
const rootJoint = avatarSkin.getSkeleton() ?? avatarJoints[0];
scene.addChild(nodes.get(rootJoint));
const skin = doc
  .createSkin('capeSkin')
  .setSkeleton(nodes.get(rootJoint))
  .setInverseBindMatrices(accessor(new Float32Array(avatarSkin.getInverseBindMatrices().getArray()), 'MAT4'));
for (const src of avatarJoints) skin.addJoint(nodes.get(src));

const hexToLinear = (hex) => {
  const v = parseInt(hex.slice(1), 16);
  return [16, 8, 0].map((s) => {
    const c = ((v >> s) & 255) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
};
const hexOf = (id) => colours.find((c) => c.id === id).hex;
const primary = doc
  .createMaterial('primary')
  .setBaseColorFactor([...hexToLinear(hexOf('black')), 1])
  .setRoughnessFactor(0.95)
  .setMetallicFactor(0);
const lining = doc
  .createMaterial('lining')
  .setBaseColorFactor([...hexToLinear(hexOf('crimson')), 1])
  .setRoughnessFactor(0.6)
  .setMetallicFactor(0);

function primitive(positions, tris, skinList, material, part) {
  const normals = computeNormals(positions, tris);
  const { joints, weights } = packSkin(skinList);
  return doc
    .createPrimitive()
    .setAttribute('POSITION', accessor(new Float32Array(positions.flat()), 'VEC3'))
    .setAttribute('NORMAL', accessor(new Float32Array(normals.flat()), 'VEC3'))
    .setAttribute('JOINTS_0', accessor(joints, 'VEC4'))
    .setAttribute('WEIGHTS_0', accessor(weights, 'VEC4'))
    .setIndices(accessor(new Uint16Array(tris.flat()), 'SCALAR'))
    .setMaterial(material)
    .setExtras({ part, slot: material.getName() });
}

const extras = {
  assetId: CAPE.assetId,
  attach: 'skinned',
  layer: LAYER,
  slots: { [CAPE.outerMesh]: 'primary', [CAPE.liningMesh]: 'lining' },
  contactRegion: CAPE.contactRegion,
  offset: OFFSET,
  thickness: THICKNESS,
  hemTarget: HEM_Y,
};
const outerMesh = doc
  .createMesh(CAPE.outerMesh)
  .addPrimitive(primitive(outer, quads, gridSkin, primary, 'shell'))
  .addPrimitive(primitive(rimPos, rimTris, rimSrc.map((k) => gridSkin[k]), primary, 'rim'))
  .setExtras(extras);
const liningMesh = doc
  .createMesh(CAPE.liningMesh)
  .addPrimitive(primitive(grid, liningTris, gridSkin, lining, 'lining'))
  .setExtras(extras);
for (const mesh of [outerMesh, liningMesh]) {
  scene.addChild(doc.createNode(mesh.getName()).setMesh(mesh).setSkin(skin).setExtras(extras));
}

mkdirSync(dirname(OUT), { recursive: true });
await new NodeIO().write(OUT, doc);
const tris = quads.length * 2 + rimTris.length;
console.log(
  `wrote ${OUT}: ${statSync(OUT).size} bytes, ${tris} triangles (shell ${quads.length}, lining ${liningTris.length}, rim ${rimTris.length}), ` +
    `${avatarJoints.length} joints, offset ${(OFFSET * 1000).toFixed(0)} mm, thickness ${(THICKNESS * 1000).toFixed(1)} mm, ` +
    `${pushed} vertices still pushed in the last fit pass`,
);
