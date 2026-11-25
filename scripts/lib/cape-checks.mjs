// Measurements of the generated cape against the avatar. Used by scripts/verify-cape.mjs
// and tests/cape-asset.test.js. Reads GLB files only; no generator code is reused here.
import { statSync } from 'node:fs';
import { buildField, readMeshes } from './clearance.mjs';
import { CAPE } from './cape-spec.mjs';

export function bbox(positions, box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }) {
  for (let i = 0; i < positions.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      box.min[a] = Math.min(box.min[a], positions[i + a]);
      box.max[a] = Math.max(box.max[a], positions[i + a]);
    }
  }
  return box;
}

function checkSkin(m) {
  const j = m.prim.getAttribute('JOINTS_0');
  const w = m.prim.getAttribute('WEIGHTS_0');
  const n = m.skin ? m.skin.listJoints().length : 0;
  let bad = 0;
  let maxSumError = 0;
  if (!j || !w || !m.skin) return { ok: false, bad: -1, maxSumError: NaN };
  const jv = [];
  const wv = [];
  for (let i = 0; i < w.getCount(); i++) {
    j.getElement(i, jv);
    w.getElement(i, wv);
    const err = Math.abs(wv.reduce((s, x) => s + x, 0) - 1);
    maxSumError = Math.max(maxSumError, err);
    if (err > 1e-3 || jv.some((x, k) => wv[k] > 0 && (x < 0 || x >= n))) bad++;
  }
  return { ok: bad === 0, bad, maxSumError };
}

/** Analyse the cape GLB against the avatar GLB. All lengths in metres. */
export async function analyseCape(capeFile = CAPE.file, avatarFile = CAPE.avatarFile) {
  const cape = await readMeshes(capeFile);
  const avatar = await readMeshes(avatarFile);

  const primitives = cape.meshes.map((m) => ({
    node: m.node,
    part: m.primExtras.part ?? null,
    material: m.material,
    triangles: m.indices.length / 3,
    vertices: m.positions.length / 3,
    bbox: bbox(m.positions),
    skin: checkSkin(m),
  }));
  const box = cape.meshes.reduce((b, m) => bbox(m.positions, b), undefined);
  const size = box.max.map((x, a) => x - box.min[a]);
  const meshExtents = [...new Set(cape.meshes.map((m) => m.node))].map((node) => {
    const b = cape.meshes.filter((m) => m.node === node).reduce((acc, m) => bbox(m.positions, acc), undefined);
    return { node, extent: b.max.map((x, a) => x - b.min[a]) };
  });

  // Hem: lowest point of the cape, and the highest point of the hem line (vertices within
  // 20 mm of the lowest point, which is below the first row above the hem).
  let hemMax = -Infinity;
  for (const m of cape.meshes) {
    for (let i = 1; i < m.positions.length; i += 3) {
      if (m.positions[i] < box.min[1] + 0.02) hemMax = Math.max(hemMax, m.positions[i]);
    }
  }

  // Edge thickness: distance from every lining vertex to the outer shell surface (rim excluded).
  const shell = cape.meshes.filter((m) => m.node === CAPE.outerMesh && m.primExtras.part === 'shell');
  const lining = cape.meshes.filter((m) => m.node === CAPE.liningMesh);
  const shellField = buildField(shell, 0.02);
  let minThickness = Infinity;
  let maxThickness = 0;
  for (const m of lining) {
    for (let i = 0; i < m.positions.length; i += 3) {
      const d = shellField.closest([m.positions[i], m.positions[i + 1], m.positions[i + 2]], 0.05).d;
      minThickness = Math.min(minThickness, d);
      maxThickness = Math.max(maxThickness, d);
    }
  }

  // Clearance of every cape vertex against the avatar body (rest pose).
  const body = buildField(avatar.meshes.filter((m) => m.extras.bodyZone));
  const contactMinY = CAPE.contactRegion.minY;
  let minAll = Infinity;
  let minOutside = Infinity;
  let worstOutside = null;
  let checked = 0;
  for (const m of cape.meshes) {
    for (let i = 0; i < m.positions.length; i += 3) {
      const p = [m.positions[i], m.positions[i + 1], m.positions[i + 2]];
      const { d } = body.signed(p, 0.1); // beyond 10 cm the exact value does not matter
      const dd = Number.isFinite(d) ? d : d > 0 ? 0.1 : -Infinity;
      checked++;
      minAll = Math.min(minAll, dd);
      if (p[1] < contactMinY && dd < minOutside) {
        minOutside = dd;
        worstOutside = p;
      }
    }
  }

  const avatarSkin = avatar.doc.getRoot().listSkins()[0];
  const avatarJointNames = avatarSkin.listJoints().map((n) => n.getName());
  const capeSkins = cape.doc.getRoot().listSkins();
  const capeJointNames = capeSkins[0] ? capeSkins[0].listJoints().map((n) => n.getName()) : [];

  return {
    file: capeFile,
    bytes: statSync(capeFile).size,
    primitives,
    triangles: primitives.reduce((s, p) => s + p.triangles, 0),
    materials: cape.doc.getRoot().listMaterials().map((m) => m.getName()),
    textures: cape.doc.getRoot().listTextures().length,
    bbox: box,
    size,
    meshExtents,
    hemMinY: box.min[1],
    hemMaxY: hemMax,
    edgeThickness: { min: minThickness, max: maxThickness },
    clearance: {
      checkedVertices: checked,
      minAll,
      minOutsideContact: minOutside,
      worstOutsideAt: worstOutside,
      maxPenetration: Math.max(0, -minAll),
      contactRegion: CAPE.contactRegion,
    },
    joints: {
      cape: capeJointNames,
      avatar: avatarJointNames,
      missingFromAvatar: capeJointNames.filter((n) => !avatarJointNames.includes(n)),
      sameOrder: capeJointNames.length === avatarJointNames.length && capeJointNames.every((n, i) => n === avatarJointNames[i]),
    },
    skins: capeSkins.length,
    weightsValid: primitives.every((p) => p.skin.ok),
    nodeExtras: cape.meshes.map((m) => ({ node: m.node, extras: m.extras })),
  };
}
