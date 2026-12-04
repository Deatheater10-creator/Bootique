import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  hasPageOverflow, findOverflowX, findCovered, findFitProblems, findInnerScroll, judgeState,
} from '../../scripts/layout-check-lib.mjs';

const item = (o) => ({ d: 'p', tag: 'P', l: 10, t: 100, r: 200, b: 140, ig: '', text: true, inFit: false, inScope: true, hit: 'self', hitD: '', ...o });

test('page overflow compares scrollWidth with innerWidth', () => {
  assert.equal(hasPageOverflow({ scrollWidth: 1366, innerWidth: 1366 }), false);
  assert.equal(hasPageOverflow({ scrollWidth: 1400, innerWidth: 1366 }), true);
});

test('overflowX: 1 px tolerance, ignored items are listed apart', () => {
  const r = findOverflowX([
    item({ r: 1367 }), item({ r: 1368 }), item({ l: -2 }), item({ l: -1 }), item({ r: 2000, ig: 'aria-hidden decoration' }),
  ], 1366);
  assert.equal(r.offenders.length, 2);
  assert.equal(r.ignored.length, 1);
});

test('covered: only items in scope whose centre hits another element', () => {
  const r = findCovered([item({ hit: 'other' }), item({ hit: 'ancestor' }), item({ hit: 'offscreen' }), item({ hit: 'other', inScope: false })]);
  assert.equal(r.length, 1);
});

test('fit: text must sit between the navbar and the window bottom', () => {
  const o = { navBottom: 76, vw: 1366, vh: 768 };
  const r = findFitProblems([
    item({ inFit: true, t: 80, b: 700 }), item({ inFit: true, t: 58 }), item({ inFit: true, b: 770 }),
    item({ inFit: false, t: 0 }), item({ inFit: true, t: 0, text: false }),
  ], o);
  assert.equal(r.length, 2);
});

test('inner scroll: only auto/scroll elements that really scroll', () => {
  const r = findInnerScroll([
    { d: 'a', oy: 'auto', sh: 500, ch: 400 }, { d: 'b', oy: 'auto', sh: 401, ch: 400 }, { d: 'c', oy: 'hidden', sh: 900, ch: 400 },
  ]);
  assert.deepEqual(r.map((s) => s.d), ['a']);
});

test('judgeState reports a pass and a fail', () => {
  const base = { vw: 1366, vh: 768, navBottom: 76, scrollWidth: 1366, items: [item()], scrollers: [] };
  assert.deepEqual([judgeState(base).a, judgeState(base).b, judgeState(base).c], [true, true, true]);
  const bad = judgeState({ ...base, scrollWidth: 1500, items: [item({ hit: 'other', hitD: 'nav' })] });
  assert.equal(bad.a, false);
  assert.equal(bad.b, false);
  assert.equal(bad.details.length, 2);
});
