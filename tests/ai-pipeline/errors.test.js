import '../helpers/ai-env.mjs';
import '../helpers/no-network.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FriendlyError,
  CODES,
  sendFriendlyError,
  busyError,
  missingEnvError,
} from '../../api/_lib/errors.js';

function vercelRes() {
  const r = { code: null, body: null };
  r.status = (n) => {
    r.code = n;
    return r;
  };
  r.json = (b) => {
    r.body = b;
    return r;
  };
  return r;
}

function nodeRes() {
  const r = { statusCode: 200, headers: {}, body: null };
  r.setHeader = (k, v) => {
    r.headers[k] = v;
  };
  r.end = (s) => {
    r.body = s;
  };
  return r;
}

test('FriendlyError is written with its code, message, extra and status', () => {
  const res = vercelRes();
  sendFriendlyError(res, new FriendlyError(CODES.LIMIT_REACHED, 'no more', 429, { scope: 'ip' }));
  assert.equal(res.code, 429);
  assert.deepEqual(res.body, { code: 'limit_reached', message: 'no more', scope: 'ip' });
});

test('unknown errors become internal_error without stack or raw message', () => {
  const orig = console.error;
  const logged = [];
  console.error = (...a) => logged.push(a.join(' '));
  try {
    const secret = 'sk-test-SECRET-VALUE';
    const res = vercelRes();
    sendFriendlyError(res, new Error(`boom ${secret}`));
    assert.equal(res.code, 500);
    assert.equal(res.body.code, 'internal_error');
    const json = JSON.stringify(res.body);
    assert.ok(!json.includes('boom'));
    assert.ok(!json.includes(secret));
    assert.ok(!json.includes('at '));
    assert.ok(!logged.join(' ').includes(secret));
  } finally {
    console.error = orig;
  }
});

test('plain Node response (no res.status) is supported', () => {
  const res = nodeRes();
  sendFriendlyError(res, busyError());
  assert.equal(res.statusCode, 429);
  assert.match(res.headers['Content-Type'], /application\/json/);
  assert.equal(JSON.parse(res.body).code, 'busy');
});

test('missingEnvError names the variables and uses HTTP 500', () => {
  const e = missingEnvError(['GEMINI_API_KEY', 'TEXT_MODEL']);
  assert.equal(e.code, 'missing_env');
  assert.equal(e.httpStatus, 500);
  assert.match(e.message, /GEMINI_API_KEY/);
  assert.match(e.message, /TEXT_MODEL/);
});
