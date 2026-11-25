import test from 'node:test';
import assert from 'node:assert/strict';

import { evaluateMarkers, MARKER_MARGIN, MARKER_RULES } from '../src/engine/silhouette.js';
import { getPoseSet } from '../src/data/poses.js';

const pose = getPoseSet('standing-front');
const rect = (x0, y0, x1, y1) => `M ${x0} ${y0} L ${x1} ${y0} L ${x1} ${y1} L ${x0} ${y1} Z`;
const layer = (itemId, d, extra = {}) => ({ itemId, shapes: [{ d, fill: 'c1' }], transform: null, ...extra });
const run = (marker, layers, ctx = { hidden: new Set() }) =>
  evaluateMarkers([{ id: 'm', label: 'M', item: 'it', ...marker }], layers, pose, ctx);

test('constants', () => {
  assert.equal(MARKER_MARGIN, 7);
  assert.equal(MARKER_RULES.length, 6);
});

test('top-above passes and fails around the margin', () => {
  const m = { rule: 'top-above', anchor: 'crown' }; // crown y = 44
  assert.equal(run(m, [layer('it', rect(150, 37, 250, 100))])[0].ok, true);
  assert.equal(run(m, [layer('it', rect(150, 38, 250, 100))])[0].ok, false);
});

test('bottom-below passes and fails', () => {
  const m = { rule: 'bottom-below', anchor: 'knee' }; // 432
  assert.equal(run(m, [layer('it', rect(150, 300, 250, 439))])[0].ok, true);
  assert.equal(run(m, [layer('it', rect(150, 300, 250, 438))])[0].ok, false);
});

test('wider-than shoulders needs 2 x margin extra width', () => {
  const m = { rule: 'wider-than', ref: 'shoulders' }; // 100 wide -> needs 114
  assert.equal(run(m, [layer('it', rect(143, 150, 257, 300))])[0].ok, true);
  assert.equal(run(m, [layer('it', rect(144, 150, 257, 300))])[0].ok, false);
});

test('beyond-torso-both-sides', () => {
  const m = { rule: 'beyond-torso-both-sides' };
  assert.equal(run(m, [layer('it', rect(100, 150, 300, 300))])[0].ok, true);
  assert.equal(run(m, [layer('it', rect(100, 150, 250, 300))])[0].ok, false);
});

test('inside torso shrunk by margin', () => {
  const m = { rule: 'inside', ref: 'torso' };
  assert.equal(run(m, [layer('it', rect(185, 180, 215, 210))])[0].ok, true);
  assert.equal(run(m, [layer('it', rect(140, 180, 215, 210))])[0].ok, false);
});

test('covers anchor within head tolerance', () => {
  const m = { rule: 'covers', anchor: 'eyes', within: 'head', tolerance: 12 };
  assert.equal(run(m, [layer('it', rect(170, 66, 230, 86))])[0].ok, true);
  assert.equal(run(m, [layer('it', rect(170, 90, 230, 100))])[0].ok, false); // misses eyes
  assert.equal(run(m, [layer('it', rect(100, 66, 300, 86))])[0].ok, false);  // too wide
});

test('layer transform moves the measured bounds', () => {
  const m = { rule: 'top-above', anchor: 'crown' };
  const l = layer('it', rect(150, 100, 250, 150), { transform: { x: 0, y: -70 } });
  assert.equal(run(m, [l])[0].ok, true);
});

test('strokes, details and faint shadows are ignored', () => {
  const m = { rule: 'top-above', anchor: 'crown' };
  const l = { itemId: 'it', transform: null, shapes: [
    { d: rect(150, 100, 250, 150), fill: 'c1' },
    { d: rect(150, 0, 250, 20), stroke: 'c2' },
    { d: rect(150, 0, 250, 20), kind: 'fold' },
    { d: rect(150, 0, 250, 20), fill: '#000', opacity: 0.3 },
  ] };
  assert.equal(run(m, [l])[0].ok, false);
});

test('skips hidden, absent, missing-outline and unmeasurable items', () => {
  const m = { rule: 'top-above', anchor: 'crown' };
  const good = layer('it', rect(150, 0, 250, 50));
  assert.ok(run(m, [good], { hidden: new Set(['it']) })[0].skipped);
  assert.ok(run(m, [layer('other', rect(0, 0, 1, 1))])[0].skipped);
  assert.ok(run(m, [{ ...good, missing: true }])[0].skipped);
  assert.ok(run(m, [layer('it', 'M 0 0 S 1 1 2 2')])[0].skipped);
  assert.ok(run({ rule: 'nope' }, [good])[0].skipped);
  assert.ok(run({ rule: 'top-above', anchor: 'nowhere' }, [good])[0].skipped);
});

test('markers for another pose are omitted; garbage input does not throw', () => {
  assert.deepEqual(run({ rule: 'top-above', anchor: 'crown', pose: 'lying-side' }, []), []);
  assert.doesNotThrow(() => evaluateMarkers(null, null, null, null));
  assert.doesNotThrow(() => evaluateMarkers([null, {}], [{}], pose, {}));
});
