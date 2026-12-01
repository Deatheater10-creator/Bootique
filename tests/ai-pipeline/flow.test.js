import '../helpers/ai-env.mjs';
import '../helpers/no-network.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createConcept, alterConcept } from '../../src/ai/concept.js';
import { paintFront, paintSides } from '../../src/ai/paint.js';
import { forgeCostume } from '../../src/ai/forge.js';
import conceptHandler from '../../api/concept.js';
import paintHandler from '../../api/paint.js';
import forgeHandler from '../../api/forge.js';
import forgeStatusHandler from '../../api/forge-status.js';
import mockModelHandler from '../../api/mock-model.js';

// Task 14.1: one whole mock-mode run, from the wish to the GLB bytes.
// The real browser helpers (src/ai) call a fake fetch that routes into the REAL api/*.js default
// handlers (fake req/res, JSON round-trip), so header and body parsing are covered too.
// Choice: handlers, not services. The handlers use the runtime in-memory store/limiter, so the run
// uses a unique x-forwarded-for IP and a random visitor id (node --test also runs each file in
// its own process), so no other test's counters can interfere.

const MAX_BYTES = 4.5 * 1024 * 1024;
const IP = '198.51.100.77';
const SIDES = ['right', 'back', 'left'];

function setup() {
  const sent = [];
  const sizes = [];
  const handlers = {
    '/api/concept': conceptHandler,
    '/api/paint': paintHandler,
    '/api/forge': forgeHandler,
    '/api/forge-status': forgeStatusHandler,
    '/api/mock-model': mockModelHandler,
  };

  async function callHandler(path, init) {
    const url = new URL(path, 'http://localhost');
    const handler = handlers[url.pathname];
    if (!handler) return { status: 404, bytes: Buffer.from('{"code":"bad_request","message":"x"}') };
    const headers = { 'x-forwarded-for': IP };
    for (const [k, v] of Object.entries(init.headers || {})) headers[k.toLowerCase()] = v;
    const req = { method: init.method, url: path, headers, body: init.body };
    if (typeof init.body === 'string') headers['content-length'] = String(Buffer.byteLength(init.body));
    const out = { statusCode: 200, headers: {}, chunks: [] };
    const res = {
      setHeader(k, v) { out.headers[k.toLowerCase()] = v; },
      end(data) { if (data !== undefined) out.chunks.push(Buffer.from(data)); },
      get statusCode() { return out.statusCode; },
      set statusCode(v) { out.statusCode = v; },
    };
    await handler(req, res);
    return { status: out.statusCode, bytes: Buffer.concat(out.chunks) };
  }

  const fetch = async (path, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : null;
    sent.push({ path, body });
    if (typeof init.body === 'string') sizes.push(Buffer.byteLength(init.body));
    // random arrival order for the side views
    if (path === '/api/paint' && body.view !== 'front') {
      await new Promise((r) => setTimeout(r, Math.floor(Math.random() * 15)));
    }
    const { status, bytes } = await callHandler(path, init);
    if (path !== '/api/mock-model') sizes.push(bytes.length);
    return {
      ok: status < 300,
      status,
      text: async () => bytes.toString('utf8'),
      arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      bytes,
    };
  };
  return { fetch, sent, sizes };
}

test('whole mock run: concept, front, sides, alteration, forge, GLB, no network', async () => {
  // Count any call that reaches the real global fetch; the injected fake fetch must carry everything.
  const realFetch = globalThis.fetch;
  let globalCalls = 0;
  globalThis.fetch = (...a) => { globalCalls += 1; return realFetch(...a); };
  try {
    const { fetch, sent, sizes } = setup();
    const wish = 'I run on coffee and never sleep';

    // 1. concept
    const first = await createConcept(wish, { fetch });
    assert.ok(first.concept && typeof first.concept.name === 'string');
    assert.ok(first.paintToken);

    // 2. front view only: exactly one paint call
    const front = await paintFront({ concept: first.concept, paintToken: first.paintToken, fetch });
    assert.equal(front.view, 'front');
    assert.equal(sent.filter((s) => s.path === '/api/paint').length, 1);

    // 3. "Paint 360° views": three parallel calls, final state only
    const sides = await paintSides({ concept: first.concept, paintToken: first.paintToken, frontImage: front, fetch });
    assert.deepEqual(sides.errors, {});
    assert.deepEqual(Object.keys(sides.views).sort(), [...SIDES].sort());
    for (const v of SIDES) assert.equal(sides.views[v].view, v);
    assert.equal(sent.filter((s) => s.path === '/api/paint').length, 4);

    // 4. alteration: new concept, summary, new token; version 2 has a front view only
    const altered = await alterConcept({ wish, current: first.concept, alteration: 'taller collar', fetch });
    assert.ok(altered.concept.change_summary);
    assert.ok(altered.paintToken && altered.paintToken !== first.paintToken);
    const front2 = await paintFront({
      concept: altered.concept, paintToken: altered.paintToken, frontImage: front, alteration: 'taller collar', fetch,
    });
    assert.equal(front2.view, 'front');
    const v2 = { front: front2 };
    assert.deepEqual(Object.keys(v2), ['front']);

    // 5. forge with the front only: paints the 3 missing sides first
    const before = sent.length;
    const forged = await forgeCostume({
      concept: altered.concept, paintToken: altered.paintToken, views: v2, fetch, pollMs: 0,
    });
    const forgeSteps = sent.slice(before);
    const paints = forgeSteps.filter((s) => s.path === '/api/paint');
    assert.equal(paints.length, 3);
    assert.deepEqual(paints.map((p) => p.body.view).sort(), [...SIDES].sort());
    const firstForge = forgeSteps.findIndex((s) => s.path === '/api/forge');
    const lastPaint = forgeSteps.map((s) => s.path).lastIndexOf('/api/paint');
    assert.ok(firstForge > lastPaint, 'every paint call comes before the first forge call');
    const uploads = forgeSteps.filter((s) => s.path === '/api/forge' && s.body.view);
    assert.deepEqual(uploads.map((u) => u.body.view), ['front', 'right', 'back', 'left']);
    assert.equal(forgeSteps.filter((s) => s.path === '/api/forge' && s.body.uploads).length, 1);
    assert.ok(forgeSteps.some((s) => s.path.startsWith('/api/forge-status')));
    assert.deepEqual(Object.keys(forged.views).sort(), ['back', 'front', 'left', 'right']);
    assert.ok(forged.taskId);

    // 6. the GLB starts with the glTF magic 0x46546C67
    assert.equal(typeof forged.modelUrl, 'string');
    const glb = await fetch(forged.modelUrl, { method: 'GET', headers: {} });
    assert.equal(glb.status, 200);
    assert.equal(glb.bytes.readUInt32LE(0), 0x46546c67);
    assert.equal(glb.bytes.subarray(0, 4).toString('latin1'), 'glTF');

    // 7. size limit and no network
    const largest = Math.max(...sizes);
    console.log(`largest paint/forge request or response: ${largest} bytes`);
    assert.ok(sizes.length > 0);
    assert.ok(largest < MAX_BYTES, `largest body ${largest} must stay under ${MAX_BYTES}`);
    assert.equal(globalCalls, 0, 'no call reached the global fetch');
  } finally {
    globalThis.fetch = realFetch;
  }
});
