import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createGesture, clampPan, touchActionFor, nextIndex, tabStops, announcementFor, zoomStep,
} from '../src/components/viewer-logic.js';

const vp = { w: 400, h: 600 };
const inBounds = s => {
  assert.ok(s.zoom >= 1 && s.zoom <= 3);
  const c = clampPan(s.panX, s.panY, s.zoom, vp);
  assert.equal(c.panX, s.panX);
  assert.equal(c.panY, s.panY);
};

test('quick small release is a tap', () => {
  const g = createGesture({ viewport: vp });
  g.down(1, 100, 100, 0);
  const s = g.up(1, 104, 103, 200);
  assert.deepEqual(s.tap, { x: 104, y: 103 });
});

test('no tap when moved >10px or held >300ms', () => {
  let g = createGesture({ viewport: vp });
  g.down(1, 100, 100, 0);
  assert.equal(g.up(1, 115, 100, 100).tap, undefined);
  g = createGesture({ viewport: vp });
  g.down(1, 100, 100, 0);
  assert.equal(g.up(1, 100, 100, 301).tap, undefined);
  g = createGesture({ viewport: vp });
  g.down(1, 100, 100, 0);
  g.move(1, 130, 100, 50);
  assert.equal(g.up(1, 100, 100, 100).tap, undefined);
});

test('two-pointer gesture emits no tap, even for the remaining pointer', () => {
  const g = createGesture({ viewport: vp });
  g.down(1, 100, 100, 0);
  g.down(2, 200, 100, 10);
  assert.equal(g.up(2, 200, 100, 50).tap, undefined);
  assert.equal(g.up(1, 100, 100, 100).tap, undefined);
});

test('pinch zoom is proportional and clamped to 1..3', () => {
  const g = createGesture({ viewport: vp });
  g.down(1, 150, 300, 0);
  g.down(2, 250, 300, 0);
  let s = g.move(2, 350, 300, 10); // d 100 -> 200
  assert.equal(s.mode, 'pinch');
  assert.ok(Math.abs(s.zoom - 2) < 1e-9);
  s = g.move(2, 1000, 300, 20);
  assert.equal(s.zoom, 3);
  s = g.move(2, 151, 300, 30);
  assert.equal(s.zoom, 1);
  assert.equal(s.panX, 0);
  assert.equal(s.panY, 0);
});

test('pan follows pointer at zoom>1 and is clamped', () => {
  const g = createGesture({ zoom: 2, viewport: vp });
  g.down(1, 200, 300, 0);
  let s = g.move(1, 150, 300, 20);
  assert.equal(s.mode, 'pan');
  assert.equal(s.panX, -50);
  s = g.move(1, -900, 5000, 40);
  assert.equal(s.panX, -200);
  assert.equal(s.panY, 300);
  inBounds(s);
});

test('no pan at zoom 1', () => {
  const g = createGesture({ viewport: vp });
  g.down(1, 200, 300, 0);
  const s = g.move(1, 100, 100, 20);
  assert.notEqual(s.mode, 'pan');
  assert.equal(s.panX, 0);
  assert.equal(s.panY, 0);
});

test('cancel ends gesture with state in bounds; remaining pointer restarts pending', () => {
  const g = createGesture({ viewport: vp });
  g.down(1, 150, 300, 0);
  g.down(2, 250, 300, 0);
  g.move(2, 400, 300, 10);
  let s = g.cancel(2);
  assert.equal(s.mode, 'pending');
  inBounds(s);
  s = g.cancel(1);
  assert.equal(s.mode, 'idle');
  inBounds(s);
});

test('clampPan limits and touchActionFor', () => {
  assert.deepEqual(clampPan(999, -999, 2, vp), { panX: 200, panY: -300 });
  assert.deepEqual(clampPan(50, 50, 1, vp), { panX: 0, panY: 0 });
  assert.equal(touchActionFor(1), 'pan-y');
  assert.equal(touchActionFor(1.5), 'none');
});

test('zoomStep clamps', () => {
  assert.equal(zoomStep(1, -1), 1);
  assert.equal(zoomStep(1, 1), 1.25);
  assert.equal(zoomStep(3, 1), 3);
});

test('nextIndex wraps and handles Home/End', () => {
  assert.equal(nextIndex('ArrowRight', 2, 3), 0);
  assert.equal(nextIndex('ArrowDown', 0, 3), 1);
  assert.equal(nextIndex('ArrowLeft', 0, 3), 2);
  assert.equal(nextIndex('ArrowUp', 2, 3), 1);
  assert.equal(nextIndex('Home', 2, 3), 0);
  assert.equal(nextIndex('End', 0, 3), 2);
  assert.equal(nextIndex('a', 1, 3), 1);
  assert.equal(nextIndex('ArrowRight', 0, 0), 0);
});

test('tabStops has exactly one true', () => {
  assert.deepEqual(tabStops(3, 1), [false, true, false]);
  assert.deepEqual(tabStops(3, 9), [false, false, true]);
  assert.deepEqual(tabStops(3, -4), [true, false, false]);
  assert.deepEqual(tabStops(0, 0), []);
});

test('announcementFor includes given values', () => {
  assert.match(announcementFor({ type: 'view', label: 'Back' }), /Back/);
  assert.match(announcementFor({ type: 'state', label: 'Walking' }), /Walking/);
  assert.match(announcementFor({ type: 'mode', composite: true }), /composite/);
  const sel = announcementFor({ type: 'select', name: 'Cape', className: 'Outerwear' });
  assert.match(sel, /Cape/);
  assert.match(sel, /Outerwear/);
  assert.ok(announcementFor({ type: 'clear' }).length > 0);
  assert.match(announcementFor({ type: 'visibility', name: 'Gloves', hidden: true }), /Gloves/);
  assert.match(announcementFor({ type: 'zoom', percent: 150 }), /150/);
  assert.match(announcementFor({ type: 'undrawn', names: ['Cape', 'Boots'] }), /Cape.*Boots/);
  assert.equal(announcementFor({ type: 'nope' }), '');
});
