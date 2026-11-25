import test from 'node:test';
import assert from 'node:assert/strict';

import { BODY, LYING_BODY, bodyOf } from '../src/engine/mannequin.js';
import { POSE_SETS } from '../src/data/poses.js';
import { flatten, pathBounds, pointInContours, distanceToContours, scanExtent } from '../src/engine/geometry.js';

const A = POSE_SETS['standing-front'].anchors;
const c = key => flatten(BODY[key]);
const inside = (keys, p) => keys.some(k => pointInContours(c(k), p.x, p.y));
const near = (keys, p, tol) => keys.some(k => distanceToContours(c(k), p.x, p.y) <= tol);

test('bodyOf maps pose sets to their own drawings', () => {
  assert.equal(bodyOf('standing-front'), BODY);
  assert.equal(bodyOf('lying-side'), LYING_BODY);
  assert.equal(bodyOf('sitting-front'), null);
  assert.notEqual(BODY.torso, LYING_BODY.torso);
  assert.notEqual(BODY.head, LYING_BODY.head);
});

test('figure is 7.5 to 8 heads tall', () => {
  const hb = pathBounds(BODY.head);
  const ratio = (A.floor.y - A.crown.y) / (hb.maxY - hb.minY);
  assert.ok(ratio >= 7.5 && ratio <= 8, `ratio ${ratio}`);
});

test('head and neck anchors sit on the outline', () => {
  const hb = pathBounds(BODY.head);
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
  const contacts = POSE_SETS['standing-front'].contacts;
  assert.equal(contacts.length, 6);
  for (const p of contacts) assert.ok(near(['torso'], p, 6), p.id);
});

test('limb and floor anchors sit on the outline', () => {
  // Knee and ankle are centre-line anchors: they lie between the legs,
  // at a height the legs span, within the outer leg extent.
  for (const [name, p] of [['knee', A.knee], ['ankle', A.ankle]]) {
    const l = scanExtent(c('legL'), p.y), r = scanExtent(c('legR'), p.y);
    assert.ok(l && r, `${name} height spans both legs`);
    assert.ok(p.x >= l.min && p.x <= r.max, `${name} between outer leg edges`);
    assert.ok(distanceToContours(c('legL'), p.x, p.y) <= 13 && distanceToContours(c('legR'), p.x, p.y) <= 13, name);
  }
  const lowest = Math.max(...['footL', 'footR'].map(k => pathBounds(BODY[k]).maxY));
  assert.ok(Math.abs(A.floor.y - lowest) <= 6);
  assert.ok(near(['armL'], A.handL, 0), 'handL');
  assert.ok(near(['armR'], A.handR, 0), 'handR');
});
