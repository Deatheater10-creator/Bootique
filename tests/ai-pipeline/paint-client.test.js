import '../helpers/ai-env.mjs';
import '../helpers/no-network.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { paintFront, paintSides } from '../../src/ai/paint.js';

const JPG = (v) => `data:image/jpeg;base64,${v}`;
const concept = { name: 'Ghosted' };
const front = { view: 'front', dataUrl: JPG('front'), jpeg: true, bytes: 10 };
const ok = (view, extra = {}) => ({ view, dataUrl: JPG(view), jpeg: true, bytes: 10, ...extra });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// handler(body) -> { status, data, delay }
function fakeFetch(handler) {
  const calls = [];
  const fetch = async (path, init) => {
    const body = JSON.parse(init.body);
    calls.push(body);
    const { status = 200, data, delay = 0 } = await handler(body);
    if (delay) await wait(delay);
    return { ok: status < 300, status, text: async () => JSON.stringify(data) };
  };
  return { calls, fetch };
}

const base = { concept, paintToken: 'tok.sig' };

test('paintFront sends only the front view and calls onView', async () => {
  const { calls, fetch } = fakeFetch((b) => ({ data: ok(b.view) }));
  const seen = [];
  const img = await paintFront({ ...base, fetch, onView: (v, i) => seen.push([v, i]) });
  assert.deepEqual(calls, [{ concept, paintToken: 'tok.sig', view: 'front' }]);
  assert.equal(seen.length, 1);
  assert.equal(seen[0][0], 'front');
  assert.equal(seen[0][1], img);
});

test('paintFront edit sends frontImage and alteration', async () => {
  const { calls, fetch } = fakeFetch((b) => ({ data: ok(b.view) }));
  await paintFront({ ...base, frontImage: front, alteration: 'taller collar', fetch });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].view, 'front');
  assert.equal(calls[0].alteration, 'taller collar');
  assert.deepEqual(calls[0].frontImage, front.dataUrl);
});

test('paintFront failure throws, no onView, and no side requests are made', async () => {
  const { calls, fetch } = fakeFetch(() => ({ status: 500, data: { code: 'internal_error', message: 'No.' } }));
  let called = false;
  await assert.rejects(paintFront({ ...base, fetch, onView: () => { called = true; } }), { code: 'internal_error' });
  assert.equal(called, false);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].view, 'front');
});

test('paintFront converts jpeg:false before onView', async () => {
  const { fetch } = fakeFetch((b) => ({ data: { view: b.view, dataUrl: 'data:image/png;base64,X', jpeg: false, bytes: 5 } }));
  const converted = [];
  const convert = async (u) => { converted.push(u); return { dataUrl: JPG('c'), bytes: 4 }; };
  let got;
  await paintFront({ ...base, fetch, convert, onView: (v, i) => { got = i; } });
  assert.equal(converted.length, 1);
  assert.equal(got.dataUrl, JPG('c'));
  assert.equal(got.jpeg, true);
});

test('paintSides requests all three views in parallel with the front reference', async () => {
  const { calls, fetch } = fakeFetch((b) => ({ data: ok(b.view) }));
  const seen = [];
  const r = await paintSides({ ...base, frontImage: front, fetch, onView: (v) => seen.push(v) });
  assert.deepEqual(calls.map((c) => c.view).sort(), ['back', 'left', 'right']);
  for (const c of calls) {
    assert.equal(c.paintToken, 'tok.sig');
    assert.deepEqual(c.frontImage, front.dataUrl);
    assert.equal('alteration' in c, false);
  }
  assert.deepEqual(Object.keys(r.views).sort(), ['back', 'left', 'right']);
  assert.deepEqual(r.errors, {});
  assert.equal(seen.length, 3);
});

test('final views are the same whatever order the responses arrive in', async () => {
  const orders = [
    { right: 0, back: 10, left: 20 },
    { right: 20, back: 10, left: 0 },
    { right: 10, back: 0, left: 20 },
  ];
  const results = [];
  for (const delays of orders) {
    const { fetch } = fakeFetch((b) => ({ data: ok(b.view), delay: delays[b.view] }));
    const arrivals = [];
    const r = await paintSides({ ...base, frontImage: front, fetch, onView: (v) => arrivals.push(v) });
    assert.deepEqual(arrivals, Object.keys(delays).sort((a, b) => delays[a] - delays[b]));
    results.push(r.views);
  }
  assert.deepEqual(results[0], results[1]);
  assert.deepEqual(results[1], results[2]);
});

test('one failed side does not block the others', async () => {
  const { fetch } = fakeFetch((b) => (b.view === 'back'
    ? { status: 500, data: { code: 'internal_error', message: 'No.' } }
    : { data: ok(b.view) }));
  const good = [];
  const bad = [];
  const r = await paintSides({ ...base, frontImage: front, fetch, onView: (v) => good.push(v), onViewError: (v, e) => bad.push([v, e.code]) });
  assert.deepEqual(good.sort(), ['left', 'right']);
  assert.deepEqual(bad, [['back', 'internal_error']]);
  assert.deepEqual(Object.keys(r.views).sort(), ['left', 'right']);
  assert.equal(r.errors.back.code, 'internal_error');
});

test('retry of one view sends a single request with the same token', async () => {
  const { calls, fetch } = fakeFetch((b) => ({ data: ok(b.view) }));
  const r = await paintSides({ ...base, frontImage: front, missing: ['back'], fetch });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].view, 'back');
  assert.equal(calls[0].paintToken, 'tok.sig');
  assert.deepEqual(Object.keys(r.views), ['back']);
});

test('invalid input makes no request', async () => {
  const { calls, fetch } = fakeFetch(() => ({ data: {} }));
  await assert.rejects(paintSides({ ...base, fetch }), { code: 'bad_request' });
  for (const missing of [[], ['front'], ['back', 'back'], 'back']) {
    await assert.rejects(paintSides({ ...base, frontImage: front, missing, fetch }), { code: 'bad_request' });
  }
  assert.equal(calls.length, 0);
});

test('failed or oversized conversion reports an error and delivers nothing', async () => {
  const png = (b) => ({ data: { view: b.view, dataUrl: 'data:image/png;base64,X', jpeg: false, bytes: 5 } });
  for (const convert of [async () => { throw new Error('x'); }, async () => ({ dataUrl: JPG('big'), bytes: 1048577 })]) {
    const { fetch } = fakeFetch(png);
    const good = [];
    const bad = [];
    const r = await paintSides({ ...base, frontImage: front, missing: ['right'], fetch, convert, onView: (v) => good.push(v), onViewError: (v, e) => bad.push(e.code) });
    assert.deepEqual(good, []);
    assert.deepEqual(bad, ['conversion_failed']);
    assert.deepEqual(r.views, {});
  }
  const { fetch } = fakeFetch(png);
  let delivered = false;
  await assert.rejects(
    paintFront({ ...base, fetch, convert: async () => { throw new Error('x'); }, onView: () => { delivered = true; } }),
    { code: 'conversion_failed' },
  );
  assert.equal(delivered, false);
});

test('a throwing callback does not break the other views', async () => {
  const { fetch } = fakeFetch((b) => ({ data: ok(b.view) }));
  const got = [];
  const r = await paintSides({ ...base, frontImage: front, fetch, onView: (v) => { got.push(v); throw new Error('ui'); } });
  assert.equal(got.length, 3);
  assert.equal(Object.keys(r.views).length, 3);
});

test('abort stops callbacks and rejects with aborted', async () => {
  const ctrl = new AbortController();
  const { fetch } = fakeFetch((b) => ({ data: ok(b.view), delay: b.view === 'right' ? 0 : 30 }));
  const seen = [];
  const p = paintSides({
    ...base, frontImage: front, fetch, signal: ctrl.signal,
    onView: (v) => { seen.push(v); ctrl.abort(); },
    onViewError: (v) => seen.push(`err-${v}`),
  });
  await assert.rejects(p, { code: 'aborted' });
  assert.deepEqual(seen, ['right']);
  await wait(50);
  assert.deepEqual(seen, ['right']);
  let front_called = false;
  await assert.rejects(paintFront({ ...base, fetch, signal: ctrl.signal, onView: () => { front_called = true; } }), { code: 'aborted' });
  assert.equal(front_called, false);
});
