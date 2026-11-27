import '../helpers/ai-env.mjs';
import '../helpers/no-network.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { setupDom } from '../helpers/dom.mjs';
import {
  AiError, GENERIC_MESSAGE, getVisitorId, getJSON, postJSON, isAbortError, resetVisitorIdForTests,
} from '../../src/ai/client.js';

const reply = (status, data) => async () => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => (typeof data === 'string' ? data : JSON.stringify(data)),
});

test('Visitor_Id is created once, stored, valid for the server, and reused', () => {
  const { window, teardown } = setupDom();
  try {
    const a = getVisitorId({ storage: window.localStorage });
    const b = getVisitorId({ storage: window.localStorage });
    assert.equal(a, b);
    assert.match(a, /^[A-Za-z0-9_-]{1,100}$/);
    assert.equal(window.localStorage.getItem('bootique.visitorId'), a);
  } finally { teardown(); }
});

test('falls back to an in-memory id when storage throws or is missing', () => {
  resetVisitorIdForTests();
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const a = getVisitorId({ storage: broken });
  assert.equal(getVisitorId({ storage: broken }), a);
  assert.equal(getVisitorId({ storage: null }), a);
  assert.match(a, /^[A-Za-z0-9_-]{1,100}$/);
});

test('postJSON sends JSON and the same x-visitor-id on every call', async () => {
  const { window, teardown } = setupDom();
  try {
    const seen = [];
    const fetch = async (path, init) => { seen.push({ path, init }); return reply(200, { ok: 1 })(); };
    const storage = window.localStorage;
    assert.deepEqual(await postJSON('/api/x', { a: 1 }, { fetch, storage }), { ok: 1 });
    await postJSON('/api/x', {}, { fetch, storage });
    assert.equal(seen[0].init.headers['x-visitor-id'], seen[1].init.headers['x-visitor-id']);
    assert.equal(seen[0].init.method, 'POST');
    assert.equal(seen[0].init.body, '{"a":1}');
  } finally { teardown(); }
});

test('paths outside /api/ are rejected without a request', async () => {
  let calls = 0;
  const fetch = async () => { calls += 1; return reply(200, {})(); };
  await assert.rejects(postJSON('https://evil.example/api/x', {}, { fetch }), { code: 'bad_request' });
  await assert.rejects(getJSON('/other', { fetch }), { code: 'bad_request' });
  assert.equal(calls, 0);
});

test('Friendly_Error body becomes an AiError with code, message and extra', async () => {
  const fetch = reply(429, { code: 'limit_reached', message: 'Closed tonight.', scope: 'global' });
  await assert.rejects(postJSON('/api/x', {}, { fetch }), (e) => {
    assert.ok(e instanceof AiError);
    assert.equal(e.code, 'limit_reached');
    assert.equal(e.message, 'Closed tonight.');
    assert.equal(e.status, 429);
    assert.equal(e.extra.scope, 'global');
    return true;
  });
});

test('network error, invalid JSON and non-Friendly_Error bodies give a generic friendly error', async () => {
  const cases = [
    async () => { throw new TypeError('fetch failed: secret detail'); },
    reply(200, '<html>oops</html>'),
    reply(500, 'Internal Server Error with stack trace'),
    reply(500, { error: 'raw' }),
    reply(200, 'null'),
  ];
  for (const fetch of cases) {
    await assert.rejects(postJSON('/api/x', {}, { fetch }), (e) => {
      assert.equal(e.code, 'network');
      assert.equal(e.message, GENERIC_MESSAGE);
      return true;
    });
  }
});

test('abort cancels: fetch gets the signal and the error is aborted', async () => {
  const ctrl = new AbortController();
  let given;
  const fetch = (path, init) => new Promise((_, reject) => {
    given = init.signal;
    init.signal.addEventListener('abort', () => reject(new DOMException('x', 'AbortError')));
  });
  const p = postJSON('/api/x', {}, { fetch, signal: ctrl.signal });
  ctrl.abort();
  await assert.rejects(p, (e) => { assert.equal(e.code, 'aborted'); assert.ok(isAbortError(e)); return true; });
  assert.equal(given, ctrl.signal);

  let calls = 0;
  await assert.rejects(postJSON('/api/x', {}, { signal: ctrl.signal, fetch: async () => { calls += 1; } }), { code: 'aborted' });
  assert.equal(calls, 0);
});

test('getJSON uses GET and times out', async () => {
  let method;
  await getJSON('/api/health', { fetch: async (p, init) => { method = init.method; return reply(200, { mockMode: true })(); } });
  assert.equal(method, 'GET');
  const slow = (p, init) => new Promise((_, reject) => {
    init.signal.addEventListener('abort', () => reject(new DOMException('x', 'AbortError')));
  });
  await assert.rejects(getJSON('/api/health', { fetch: slow, timeoutMs: 10 }), { code: 'timeout' });
});
