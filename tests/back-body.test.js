import test from 'node:test';
import assert from 'node:assert/strict';

import { BODY, BACK_BODY, bodyOf, mirrorPath } from '../src/engine/mannequin.js';
import { POSE_SETS, STANDING_BACK_ANCHORS as A, STANDING_BACK_CONTACTS } from '../src/data/poses.js';
import { flatten, pathBounds, pointInContours, distanceToContours, scanExtent } from '../src/engine/geometry.js';

const c = key => flatten(BACK_BODY[key]);
const inside = (keys, p) => keys.some(k => pointInContours(c(k), p.x, p.y));
const near = (keys, p, tol) => keys.some(k => distanceToContours(c(k), p.x, p.y) <= tol);

const safeMirror = d => { try { return mirrorPath(d); } catch { return null; } };
const frontStrings = new Set(Object.values(BODY).flatMap(d => [d, safeMirror(d)]).filter(Boolean));

test('bodyOf returns BACK_BODY for standing-back, and the pose is ready with anchors', () => {
  assert.equal(bodyOf('standing-back'), BACK_BODY);
  assert.equal(POSE_SETS['standing-back'].status, 'ready');
  assert.equal(POSE_SETS['standing-back'].anchors, A);
});

test('BACK_BODY has the standard outline keys and back-only details', () => {
  for (const k of ['head', 'neck', 'torso', 'armL', 'armR', 'legL', 'legR', 'footL', 'footR']) {
    assert.ok(BACK_BODY[k], k);
    assert.ok(pathBounds(BACK_BODY[k]), `${k} parses`);
  }
  for (const k of ['blades', 'spine', 'hairline']) assert.ok(BACK_BODY[k], k);
  for (const k of ['face', 'eyes', 'nose', 'bust']) assert.equal(BACK_BODY[k], undefined, `no ${k}`);
});

test('no BACK_BODY path equals a BODY path or its mirror', () => {
  for (const [k, d] of Object.entries(BACK_BODY)) assert.ok(!frontStrings.has(d), k);
});

test('fewer than half of BACK_BODY paths coincide with BODY or its mirror', () => {
  const all = Object.values(BACK_BODY);
  const shared = all.filter(d => frontStrings.has(d)).length;
  assert.ok(shared < all.length / 2, `${shared}/${all.length}`);
});

test('back figure is 7.5 to 8 heads tall', () => {
  const hb = pathBounds(BACK_BODY.head);
  const ratio = (A.floor.y - A.crown.y) / (hb.maxY - hb.minY);
  assert.ok(ratio >= 7.5 && ratio <= 8, `ratio ${ratio}`);
});

test('head and neck anchors sit on the outline', () => {
  const hb = pathBounds(BACK_BODY.head);
  assert.ok(Math.abs(A.crown.y - hb.minY) <= 6);
  assert.ok(inside(['head'], A.eyes));
  assert.ok(inside(['neck'], A.neck));
});

test('shoulders, waist and hip match the torso extent', () => {
  const torso = c('torso');
  for (const s of [A.shoulderL, A.shoulderR]) {
    const e = scanExtent(torso, s.y);
    assert.ok(Math.min(Math.abs(s.x - e.min), Math.abs(s.x - e.max)) <= 6, `shoulder ${s.x}`);
  }
  for (const k of ['waist', 'hip']) {
    const { x, y, halfWidth } = A[k];
    const e = scanExtent(torso, y);
    assert.ok(Math.abs(x - halfWidth - e.min) <= 3, `${k} left`);
    assert.ok(Math.abs(x + halfWidth - e.max) <= 3, `${k} right`);
  }
});

test('contacts are derived from anchors and lie on the torso', () => {
  assert.equal(STANDING_BACK_CONTACTS.length, 6);
  const byId = Object.fromEntries(STANDING_BACK_CONTACTS.map(p => [p.id, p]));
  assert.deepEqual([byId.waistL.x, byId.waistR.x], [A.waist.x - A.waist.halfWidth, A.waist.x + A.waist.halfWidth]);
  assert.deepEqual([byId.hipL.x, byId.hipR.x], [A.hip.x - A.hip.halfWidth, A.hip.x + A.hip.halfWidth]);
  assert.equal(byId.shoulderL.y, A.shoulderL.y);
  for (const p of STANDING_BACK_CONTACTS) assert.ok(near(['torso'], p, 6), p.id);
});

test('limb and floor anchors sit on the outline', () => {
  for (const [name, p] of [['knee', A.knee], ['ankle', A.ankle]]) {
    const l = scanExtent(c('legL'), p.y), r = scanExtent(c('legR'), p.y);
    assert.ok(l && r, `${name} height spans both legs`);
    assert.ok(p.x >= l.min && p.x <= r.max, `${name} between outer leg edges`);
    assert.ok(distanceToContours(c('legL'), p.x, p.y) <= 13 && distanceToContours(c('legR'), p.x, p.y) <= 13, name);
  }
  const lowest = Math.max(...['footL', 'footR'].map(k => pathBounds(BACK_BODY[k]).maxY));
  assert.ok(Math.abs(A.floor.y - lowest) <= 6);
  assert.ok(near(['armL'], A.handL, 0), 'handL');
  assert.ok(near(['armR'], A.handR, 0), 'handR');
});
