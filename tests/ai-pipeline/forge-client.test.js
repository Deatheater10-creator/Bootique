import '../helpers/ai-env.mjs';
import '../helpers/no-network.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { forgeCostume } from '../../src/ai/forge.js';

const JPG = (v) => `data:image/jpeg;base64,${v}`;
const img = (view) => ({ view, dataUrl: JPG(view), jpeg: true, bytes: 10 });
const concept = { name: 'Ghosted' };
const fullViews = () => ({ front: img('front'), right: img('right'), back: img('back'), left: img('left') });
const flush = async () => { for (let i = 0; i < 20; i += 1) await new Promise((r) => setImmediate(r)); };

// Fake timer: a manually advanced queue.
function fakeTimer() {
  const queue = [];
  const delays = [];
  const cleared = [];
  let nextId = 1;
  return {
    delays, cleared, queue,
    setTimer: (fn, ms) => { const id = nextId++; delays.push(ms); queue.push({ id, fn }); return id; },
    clearTimer: (id) => { cleared.push(id); const i = queue.findIndex((t) => t.id === id); if (i >= 0) queue.splice(i, 1); },
    async fire() { const t = queue.shift(); t.fn(); await flush(); },
  };
}

// Fake fetch routing by URL/body. statuses: array of /api/forge-status bodies, used in order.
function fakeFetch({ statuses = [], failUpload, failStart, log = [] } = {}) {
  let polls = 0;
  const fetch = async (path, init) => {
    const body = init.body ? JSON.parse(init.body) : null;
    log.push({ path, body });
    let status = 200;
    let data;
    if (path === '/api/paint') data = img(body.view);
    else if (path === '/api/forge' && body.view) {
      if (failUpload === body.view) { status = 500; data = { code: 'internal_error', message: 'No.' }; } else data = { view: body.view, uploadRef: `ref-${body.view}` };
    } else if (path === '/api/forge') {
      if (failStart) { status = 429; data = { code: 'busy', message: 'Busy.' }; } else data = { taskId: 'task_1' };
    } else if (path.startsWith('/api/forge-status')) {
      data = statuses[Math.min(polls, statuses.length - 1)];
      polls += 1;
    }
    return { ok: status < 300, status, text: async () => JSON.stringify(data) };
  };
  return { fetch, log, polls: () => polls };
}

const paths = (log) => log.map((c) => c.path);
const running = (p) => ({ status: 'running', progress: p, balance: 100 });
const success = { status: 'success', progress: 100, balance: 90, modelUrl: 'https://x/m.glb', sizeBytes: 1000, tooLargeForFunction: false };

const base = { concept, paintToken: 'tok.sig' };

test('missing sides are painted before any upload', async () => {
  const f = fakeFetch({ statuses: [success] });
  const t = fakeTimer();
  const views = { front: img('front'), right: img('right') };
  const r = await forgeCostume({ ...base, views, fetch: f.fetch, ...t });
  const firstForge = f.log.findIndex((c) => c.path === '/api/forge');
  const paints = f.log.filter((c) => c.path === '/api/paint');
  assert.deepEqual(paints.map((c) => c.body.view).sort(), ['back', 'left']);
  assert.ok(f.log.slice(0, firstForge).every((c) => c.path === '/api/paint'));
  assert.equal(f.log.slice(firstForge).some((c) => c.path === '/api/paint'), false);
  assert.deepEqual(Object.keys(r.views).sort(), ['back', 'front', 'left', 'right']);
});

test('no paint request when all four views exist; uploads in order then start', async () => {
  const f = fakeFetch({ statuses: [success] });
  const t = fakeTimer();
  const r = await forgeCostume({ ...base, views: fullViews(), fetch: f.fetch, ...t });
  assert.equal(paths(f.log).includes('/api/paint'), false);
  const forge = f.log.filter((c) => c.path === '/api/forge');
  assert.deepEqual(forge.slice(0, 4).map((c) => c.body.view), ['front', 'right', 'back', 'left']);
  assert.equal(forge[0].body.image, JPG('front'));
  assert.deepEqual(forge[4].body, {
    uploads: { front: 'ref-front', right: 'ref-right', back: 'ref-back', left: 'ref-left' },
  });
  assert.equal(r.taskId, 'task_1');
  assert.equal(r.modelUrl, 'https://x/m.glb');
});

test('polls immediately then every 3000 ms, with integer progress ending at 100', async () => {
  const f = fakeFetch({ statuses: [running(10.4), running(55), success] });
  const t = fakeTimer();
  const seen = [];
  const p = forgeCostume({ ...base, views: fullViews(), fetch: f.fetch, ...t, onProgress: (n) => seen.push(n) });
  await flush();
  assert.equal(f.polls(), 1);
  assert.deepEqual(t.delays, [3000]);
  await t.fire();
  assert.equal(f.polls(), 2);
  assert.deepEqual(t.delays, [3000, 3000]);
  await t.fire();
  const r = await p;
  assert.equal(f.polls(), 3);
  assert.deepEqual(seen, [10, 55, 100]);
  assert.ok(seen.every(Number.isInteger));
  assert.equal(r.balance, 90);
  assert.equal(t.queue.length, 0);
});

test('failed status throws the server code and stops polling', async () => {
  const f = fakeFetch({ statuses: [running(20), { status: 'failed', progress: 20, balance: 5, error: { code: 'internal_error', message: 'Fizzled.' } }] });
  const t = fakeTimer();
  const p = forgeCostume({ ...base, views: fullViews(), fetch: f.fetch, ...t });
  p.catch(() => {});
  await flush();
  await t.fire();
  await assert.rejects(p, { code: 'internal_error', message: 'Fizzled.' });
  assert.equal(f.polls(), 2);
  assert.equal(t.queue.length, 0);
});

test('upload failure throws and the task is never started', async () => {
  const f = fakeFetch({ failUpload: 'back', statuses: [success] });
  const t = fakeTimer();
  await assert.rejects(forgeCostume({ ...base, views: fullViews(), fetch: f.fetch, ...t }), { code: 'internal_error' });
  const forge = f.log.filter((c) => c.path === '/api/forge');
  assert.deepEqual(forge.map((c) => c.body.view), ['front', 'right', 'back']);
  assert.equal(f.polls(), 0);
});

test('abort while waiting clears the timer, makes no more requests or callbacks', async () => {
  const f = fakeFetch({ statuses: [running(30)] });
  const t = fakeTimer();
  const ctrl = new AbortController();
  const seen = [];
  const p = forgeCostume({ ...base, views: fullViews(), fetch: f.fetch, ...t, signal: ctrl.signal, onProgress: (n) => seen.push(n) });
  p.catch(() => {});
  await flush();
  const before = f.log.length;
  assert.equal(t.queue.length, 1);
  ctrl.abort();
  await assert.rejects(p, { code: 'aborted' });
  assert.equal(t.cleared.length, 1);
  assert.equal(t.queue.length, 0);
  await flush();
  assert.equal(f.log.length, before);
  assert.deepEqual(seen, [30]);
});

test('maxWaitMs gives a timeout and stops polling', async () => {
  const f = fakeFetch({ statuses: [running(10)] });
  const t = fakeTimer();
  let clock = 0;
  const p = forgeCostume({ ...base, views: fullViews(), fetch: f.fetch, ...t, maxWaitMs: 5000, now: () => clock });
  p.catch(() => {});
  await flush();
  clock = 3000;
  await t.fire();
  clock = 6000;
  await t.fire();
  await assert.rejects(p, { code: 'timeout' });
  assert.equal(f.polls(), 3);
  assert.equal(t.queue.length, 0);
});

test('a missing front view is a bad_request with no requests', async () => {
  const f = fakeFetch();
  const t = fakeTimer();
  await assert.rejects(forgeCostume({ ...base, views: { right: img('right') }, fetch: f.fetch, ...t }), { code: 'bad_request' });
  assert.equal(f.log.length, 0);
});
