import '../helpers/ai-env.mjs';
import { guardFetch, guardRequest } from '../helpers/no-network.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

test('ai-env forces mock mode, zero delays, dev secret and no Upstash', () => {
  assert.equal(process.env.MOCK_AI, '1');
  for (const k of ['MOCK_DELAY_CONCEPT_MS', 'MOCK_DELAY_VIEW_MS', 'MOCK_DELAY_FORGE_MS']) {
    assert.equal(process.env[k], '0');
  }
  assert.equal(process.env.TOKEN_SECRET, '');
  for (const k of [
    'UPSTASH_REDIS_REST_URL',
    'UPSTASH_REDIS_REST_TOKEN',
    'KV_REST_API_URL',
    'KV_REST_API_TOKEN',
  ]) {
    assert.equal(process.env[k], undefined);
  }
});

test('global fetch to a real service rejects with the host name', async () => {
  await assert.rejects(
    () => fetch('https://openapi.tripo3d.ai/v3/openapi/task'),
    /openapi\.tripo3d\.ai/,
  );
});

test('http.request to a real host throws with the host name', () => {
  assert.throws(() => http.request('http://example.com/x'), /example\.com/);
});

test('localhost, 127.0.0.1 and ::1 pass through to the original fetch', async () => {
  const calls = [];
  const guarded = guardFetch(async (url) => {
    calls.push(String(url));
    return 'ok';
  });
  for (const url of ['http://localhost:3000/a', 'http://127.0.0.1/b', 'http://[::1]:8080/c']) {
    assert.equal(await guarded(url), 'ok');
  }
  assert.equal(calls.length, 3);
});

test('localhost passes through to the original request function', () => {
  const guarded = guardRequest((...args) => ({ passed: args[0] }));
  assert.deepEqual(guarded('http://localhost:3000/x'), { passed: 'http://localhost:3000/x' });
  assert.throws(() => guarded('https://api.example.org/x'), /api\.example\.org/);
});
