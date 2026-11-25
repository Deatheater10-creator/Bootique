// Unit tests for the dev-only PoC helpers (dev/lib/poc-3d.js, task 1.4).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Bone, BufferGeometry, Float32BufferAttribute, Uint16BufferAttribute, Group, Matrix4, MeshBasicMaterial, Skeleton, SkinnedMesh, Vector3 } from 'three';
import {
  distanceForZoom, rebindToAvatar, skinnedMeshesOf, mergeAvatarZones, mergeSkinnedMeshes, setHiddenZones, getHiddenZones,
} from '../dev/lib/poc-3d.js';

function rig(names) {
  const root = new Group();
  const bones = names.map((n) => Object.assign(new Bone(), { name: n }));
  for (let i = 1; i < bones.length; i++) { bones[i].position.y = 0.5; bones[i - 1].add(bones[i]); }
  root.add(bones[0]);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute([0, 1, 0, 0.1, 1, 0, 0, 1.1, 0], 3));
  geo.setAttribute('skinIndex', new Uint16BufferAttribute(Array(3).fill([names.length - 1, 0, 0, 0]).flat(), 4));
  geo.setAttribute('skinWeight', new Float32BufferAttribute(Array(3).fill([1, 0, 0, 0]).flat(), 4));
  const mesh = new SkinnedMesh(geo, new MeshBasicMaterial());
  root.add(mesh);
  root.updateMatrixWorld(true);
  mesh.bind(new Skeleton(bones));
  return { root, mesh, bones };
}

test('distanceForZoom maps 1x to dMax, 3x to dMin and clamps outside', () => {
  assert.equal(distanceForZoom(1, 1, 4), 4);
  assert.equal(distanceForZoom(3, 1, 4), 1);
  assert.equal(distanceForZoom(2, 1, 4), 2.5);
  assert.equal(distanceForZoom(0.2, 1, 4), 4);
  assert.equal(distanceForZoom(9, 1, 4), 1);
});

test('rebindToAvatar drives garment vertices with the avatar bones by name', () => {
  const avatar = rig(['root', 'hips', 'chest']);
  const garment = rig(['root', 'hips', 'chest']);
  const { meshes, bonesMatched } = rebindToAvatar(garment.root, avatar.root);
  assert.equal(meshes.length, 1);
  assert.equal(bonesMatched, 3);
  assert.equal(garment.mesh.parent, avatar.root);
  garment.mesh.skeleton.bones.forEach((b, i) => assert.equal(b, avatar.bones[i]));

  const before = garment.mesh.getVertexPosition(0, new Vector3());
  avatar.bones[0].position.x = 0.3; // move the avatar: the garment must follow
  avatar.root.updateMatrixWorld(true);
  garment.mesh.skeleton.update();
  const after = garment.mesh.getVertexPosition(0, new Vector3());
  assert.ok(Math.abs(after.x - before.x - 0.3) < 1e-6, `moved ${after.x - before.x}`);
});

test('rebindToAvatar throws and leaves the garment untouched when a bone is missing', () => {
  const avatar = rig(['root', 'hips']);
  const garment = rig(['root', 'hips', 'cape1']);
  assert.throws(() => rebindToAvatar(garment.root, avatar.root), /cape1/);
  assert.equal(garment.mesh.parent, garment.root);
});

// --- Runtime merging (correction A) -------------------------------------------------------

/** One armature + several skinned zone meshes, each with its own Skeleton over the same bones
 *  (as GLTFLoader builds them). Zone i has i+1 triangles, all weighted to bone `boneOf(i)`. */
function zonedRig(zoneNames, boneNames = ['root', 'hips', 'chest', 'head'], boneOf = (i) => i % boneNames.length) {
  const root = new Group();
  const bones = boneNames.map((n) => Object.assign(new Bone(), { name: n }));
  for (let i = 1; i < bones.length; i++) { bones[i].position.y = 0.4; bones[i - 1].add(bones[i]); }
  root.add(bones[0]);
  root.updateMatrixWorld(true);
  const inverses = bones.map((b) => b.matrixWorld.clone().invert());
  const material = new MeshBasicMaterial();
  const meshes = zoneNames.map((zone, z) => {
    const tris = z + 1;
    const pos = [];
    const idx = [];
    for (let t = 0; t < tris; t++) {
      const y = 0.4 * boneOf(z) + 0.01 * t;
      pos.push(z, y, 0, z + 0.1, y, 0, z, y + 0.1, 0);
      idx.push(3 * t, 3 * t + 1, 3 * t + 2);
    }
    const n = pos.length / 3;
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new Float32BufferAttribute(Array(n).fill([0, 0, 1]).flat(), 3));
    geo.setAttribute('skinIndex', new Uint16BufferAttribute(Array(n).fill([boneOf(z), 0, 0, 0]).flat(), 4));
    geo.setAttribute('skinWeight', new Float32BufferAttribute(Array(n).fill([1, 0, 0, 0]).flat(), 4));
    geo.setIndex(idx);
    const mesh = new SkinnedMesh(geo, material);
    mesh.name = `body_${zone}`;
    mesh.userData = { bodyZone: zone, name: mesh.name };
    root.add(mesh);
    mesh.bind(new Skeleton(bones, inverses.map((m) => m.clone())), new Matrix4());
    return mesh;
  });
  root.updateMatrixWorld(true);
  return { root, bones, meshes, material };
}

const ZONES = ['head', 'torso', 'legL', 'legR'];
const visibleTriangles = (mesh) => {
  const a = mesh.geometry.index.array;
  const set = new Set();
  for (let i = 0; i < mesh.geometry.drawRange.count && i < a.length; i += 3) set.add(`${a[i]},${a[i + 1]},${a[i + 2]}`);
  return set;
};

test('mergeAvatarZones keeps vertex and triangle totals, one skeleton with all bones, no groups', () => {
  const { root, bones, meshes } = zonedRig(ZONES);
  const verts = meshes.reduce((s, m) => s + m.geometry.attributes.position.count, 0);
  const tris = meshes.reduce((s, m) => s + m.geometry.index.count / 3, 0);
  const merged = mergeAvatarZones(root);
  assert.equal(merged.geometry.attributes.position.count, verts);
  assert.equal(merged.geometry.index.count / 3, tris);
  assert.equal(merged.geometry.groups.length, 0);
  assert.equal(merged.skeleton.bones.length, bones.length);
  merged.skeleton.bones.forEach((b, i) => assert.equal(b, bones[i]));
  assert.deepEqual(merged.userData.bodyZones, ZONES);
  assert.deepEqual(Object.values(merged.userData.zones).map((z) => z.triangles), [1, 2, 3, 4]);
  assert.deepEqual(skinnedMeshesOf(root), [merged]); // originals removed
  meshes.forEach((m) => assert.equal(m.parent, null));
});

test('merged avatar still deforms with the bones', () => {
  const { root, bones, meshes } = zonedRig(ZONES);
  const headVertex = 0; // first head vertex, weighted to root
  const torsoStart = meshes[0].geometry.attributes.position.count; // first torso vertex, bone hips
  const merged = mergeAvatarZones(root);
  const v = (i) => merged.getVertexPosition(i, new Vector3());
  const head0 = v(headVertex);
  const torso0 = v(torsoStart);
  bones[1].position.x += 0.25; // move hips only: torso follows, head (root-weighted) does not
  root.updateMatrixWorld(true);
  merged.skeleton.update();
  assert.ok(Math.abs(v(torsoStart).x - torso0.x - 0.25) < 1e-6);
  assert.ok(v(headVertex).distanceTo(head0) < 1e-6);
});

test('mergeSkinnedMeshes throws when the skins differ', () => {
  const { meshes } = zonedRig(['a', 'b']);
  meshes[1].skeleton.boneInverses[2].makeTranslation(1, 0, 0);
  assert.throws(() => mergeSkinnedMeshes(meshes), /inverse bind/);
});

test('setHiddenZones removes exactly that zone in one index buffer and restores it', () => {
  const { root } = zonedRig(ZONES);
  const merged = mergeAvatarZones(root);
  const all = visibleTriangles(merged);
  const fullCount = merged.geometry.index.count;
  const indexAttr = merged.geometry.index;

  assert.deepEqual(setHiddenZones(merged, ['torso']), []);
  assert.deepEqual(getHiddenZones(merged), ['torso']);
  assert.equal(merged.geometry.index, indexAttr); // same buffer, no new GPU allocation
  assert.equal(merged.geometry.drawRange.count, fullCount - merged.userData.zones.torso.count);
  const shown = visibleTriangles(merged);
  const { start, count } = merged.userData.zones.torso;
  const full = [...all];
  const torso = new Set(full.slice(start / 3, (start + count) / 3));
  assert.equal(shown.size, all.size - torso.size);
  for (const t of torso) assert.ok(!shown.has(t));

  setHiddenZones(merged, []);
  assert.deepEqual(visibleTriangles(merged), all);
  assert.deepEqual(getHiddenZones(merged), []);
});

test('setHiddenZones ignores unknown zones with a warning', () => {
  const { root } = zonedRig(ZONES);
  const merged = mergeAvatarZones(root);
  const warnings = setHiddenZones(merged, ['legL', 'tail']);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /tail/);
  assert.deepEqual(getHiddenZones(merged), ['legL']);
});

test('cape outer shell + rim merge after rebind keeps slot metadata and avatar bones', () => {
  const avatar = rig(['root', 'hips', 'chest']);
  const cape = zonedRig(['shell', 'rim'], ['root', 'hips', 'chest'], () => 2);
  const extras = { assetId: 'cape-black-floor', slots: { outer: 'primary', lining: 'lining' }, contactRegion: { minY: 1.4 } };
  cape.meshes.forEach((m, i) => { m.userData = structuredClone(extras); m.geometry.userData = { part: ['shell', 'rim'][i], slot: 'primary' }; });
  const verts = cape.meshes.reduce((s, m) => s + m.geometry.attributes.position.count, 0);
  const { meshes } = rebindToAvatar(cape.root, avatar.root);
  const { mesh } = mergeSkinnedMeshes(meshes, { name: 'cape_outer', userData: { ...meshes[0].userData, parts: ['shell', 'rim'] } });
  assert.equal(mesh.parent, avatar.root);
  assert.equal(mesh.geometry.attributes.position.count, verts);
  assert.deepEqual(mesh.userData, { ...extras, parts: ['shell', 'rim'] });
  mesh.skeleton.bones.forEach((b, i) => assert.equal(b, avatar.bones[i]));
  const before = mesh.getVertexPosition(verts - 1, new Vector3());
  avatar.bones[0].position.x = 0.3;
  avatar.root.updateMatrixWorld(true);
  mesh.skeleton.update();
  assert.ok(Math.abs(mesh.getVertexPosition(verts - 1, new Vector3()).x - before.x - 0.3) < 1e-6);
});
