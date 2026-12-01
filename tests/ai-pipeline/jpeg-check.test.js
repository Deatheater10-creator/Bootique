import '../helpers/ai-env.mjs';
import '../helpers/no-network.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidJpeg, decodeJpeg } from '../../api/_lib/jpeg.js';
import { uploadView } from '../../api/_lib/forge-service.js';
import { loadFixture } from '../../api/_lib/mock.js';
import { createTestStore } from '../../api/_lib/store.js';
import { createLimiter } from '../../api/_lib/limiter.js';
import { FriendlyError } from '../../api/_lib/errors.js';

const jpeg = (n = 16) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(n, 1), Buffer.from([0xff, 0xd9])]);
const opts = { maxBytes: 1024, label: 'reference image' };
const bad400 = (v, o = opts) => assert.throws(() => decodeJpeg(v, o), (e) => e instanceof FriendlyError && e.httpStatus === 400 && e.code === 'bad_request');

test('isValidJpeg: fixtures pass; wrong start, missing EOI and tiny buffers fail', () => {
  for (const v of ['front', 'right', 'back', 'left']) assert.equal(isValidJpeg(loadFixture(`view-${v}.jpg`)), true);
  assert.equal(isValidJpeg(jpeg()), true);
  assert.equal(isValidJpeg(Buffer.from([0x00, 0xd8, 0xff, 0xe0, 0xff, 0xd9])), false);
  assert.equal(isValidJpeg(jpeg().subarray(0, -2)), false);
  assert.equal(isValidJpeg(Buffer.from([0xff, 0xd8])), false);
});

test('decodeJpeg accepts data URL, image/jpg, bare base64 and base64 with newlines', () => {
  const b = jpeg();
  const b64 = b.toString('base64');
  assert.ok(decodeJpeg(`data:image/jpeg;base64,${b64}`, opts).equals(b));
  assert.ok(decodeJpeg(`DATA:IMAGE/JPG;base64,${b64}`, opts).equals(b));
  assert.ok(decodeJpeg(b64, opts).equals(b));
  assert.ok(decodeJpeg(b64.replace(/(.{8})/g, '$1\r\n'), opts).equals(b));
});

test('decodeJpeg rejects PNG, wrong start, missing EOI, too large and non-strings', () => {
  const b64 = jpeg().toString('base64');
  bad400(`data:image/png;base64,${b64}`);
  bad400(jpeg().subarray(0, -2).toString('base64'));
  bad400(Buffer.concat([Buffer.from([0x89, 0x50]), jpeg()]).toString('base64'));
  bad400(jpeg(2000).toString('base64'));
  bad400('not base64 !!');
  for (const v of [{ dataUrl: `data:image/jpeg;base64,${b64}` }, null, undefined, 5, '', ['x']]) bad400(v);
});

test('error wording keeps the label', () => {
  assert.throws(() => decodeJpeg('x', { maxBytes: 10, label: 'image' }), /The image must be a JPEG\./);
  assert.throws(() => decodeJpeg(jpeg(2000).toString('base64'), opts), /The reference image is too large\./);
});

test('forge upload uses the same check: bare base64 ok, object and truncated JPEG give 400', async () => {
  const store = createTestStore();
  const env = { MOCK_AI: '1' };
  const deps = { limiter: createLimiter({ store, env }), env };
  const up = (image) => uploadView({ body: { view: 'front', image }, visitorId: 'v', ip: '203.0.113.9', deps });
  const front = loadFixture('view-front.jpg');
  assert.equal((await up(front.toString('base64'))).view, 'front');
  for (const image of [{ dataUrl: `data:image/jpeg;base64,${front.toString('base64')}` }, front.subarray(0, -2).toString('base64')]) {
    await assert.rejects(up(image), (e) => e instanceof FriendlyError && e.httpStatus === 400);
  }
});
