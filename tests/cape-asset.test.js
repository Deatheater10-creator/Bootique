// Checks on the generated PoC assets (task 1.3): public/assets/3d/garments/cape-black-floor.glb
// against public/assets/models/avatar.glb. Regenerate with `node scripts/gen-cape.mjs`.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { NodeIO } from '@gltf-transform/core';
import { analyseCape } from '../scripts/lib/cape-checks.mjs';
import { CAPE, LIMITS } from '../scripts/lib/cape-spec.mjs';

let r;
before(async () => {
  r = await analyseCape(CAPE.file, CAPE.avatarFile);
});

test('cape stays within the triangle and file size budgets', () => {
  assert.ok(r.triangles > 0 && r.triangles < LIMITS.maxTriangles, `triangles ${r.triangles}`);
  assert.ok(r.bytes < LIMITS.maxBytes, `bytes ${r.bytes}`);
  assert.equal(r.textures, 0);
});

test('cape has exactly the primary and lining materials, mapped by the slots extras', () => {
  assert.deepEqual([...r.materials].sort(), ['lining', 'primary']);
  for (const { extras } of r.nodeExtras) {
    assert.equal(extras.assetId, 'cape-black-floor');
    assert.equal(extras.attach, 'skinned');
    assert.equal(extras.layer, 4);
    assert.deepEqual(extras.slots, { [CAPE.outerMesh]: 'primary', [CAPE.liningMesh]: 'lining' });
  }
  for (const p of r.primitives) assert.equal(p.material, p.node === CAPE.liningMesh ? 'lining' : 'primary');
});

test('hem sits within 20 mm of the floor and never below it', () => {
  assert.ok(r.hemMinY >= LIMITS.hemMin && r.hemMinY <= LIMITS.hemMax, `hem ${r.hemMinY}`);
  assert.ok(r.hemMaxY <= LIMITS.hemMax, `hem line top ${r.hemMaxY}`);
});

test('edge thickness between lining and outer shell is at least 2 mm', () => {
  assert.ok(r.edgeThickness.min >= LIMITS.minEdgeThickness, `thickness ${r.edgeThickness.min}`);
});

test('cape clears the body by 3 mm outside the shoulder and neck region and never penetrates more than 3 mm', () => {
  const c = r.clearance;
  assert.ok(c.checkedVertices > 0);
  assert.ok(c.minOutsideContact >= LIMITS.minClearance, `clearance ${c.minOutsideContact} at ${c.worstOutsideAt}`);
  assert.ok(c.maxPenetration <= LIMITS.maxPenetration, `penetration ${c.maxPenetration}`);
});

test('cape skin uses only avatar joint names, with valid weights', () => {
  assert.equal(r.skins, 1);
  assert.ok(r.joints.cape.length > 0);
  assert.deepEqual(r.joints.missingFromAvatar, []);
  assert.ok(r.weightsValid, JSON.stringify(r.primitives.map((p) => p.skin)));
});

test('cape is floor length and every cape mesh has real extent on all axes', () => {
  assert.ok(r.size[1] > 1.4, `height ${r.size[1]}`);
  for (const m of r.meshExtents) for (const e of m.extent) assert.ok(e >= LIMITS.minExtent, `${m.node} extent ${e}`);
});

test('avatar has 12k to 20k triangles, its skeleton and the stand and lying clips', async () => {
  const doc = await new NodeIO().read(CAPE.avatarFile);
  const root = doc.getRoot();
  let tris = 0;
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) tris += p.getIndices().getCount() / 3;
  assert.ok(tris >= 12000 && tris <= 20000, `avatar triangles ${tris}`);
  const joints = root.listSkins()[0].listJoints().map((n) => n.getName());
  assert.equal(joints.length, 30);
  for (const name of ['head', 'spine', 'handL', 'handR']) assert.ok(joints.includes(name), name);
  assert.deepEqual(root.listAnimations().map((a) => a.getName()).sort(), ['lying', 'stand']);
});
