import '../helpers/ai-env.mjs';
import '../helpers/no-network.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureJpeg, MAX_JPEG_BYTES } from '../../src/ai/jpeg.js';

const JPG = 'data:image/jpeg;base64,AAAA';
const PNG = 'data:image/png;base64,BBBB';

function stub(result) {
  const calls = [];
  const convert = async (dataUrl) => {
    calls.push(dataUrl);
    if (result instanceof Error) throw result;
    return result;
  };
  return { calls, convert };
}

test('jpeg:true is returned unchanged and convert is not called', async () => {
  const { calls, convert } = stub({ dataUrl: JPG, bytes: 1 });
  const image = { view: 'front', dataUrl: JPG, jpeg: true, bytes: 100 };
  assert.equal(await ensureJpeg(image, convert), image);
  assert.equal(calls.length, 0);
});

test('jpeg:false is converted exactly once', async () => {
  const { calls, convert } = stub({ dataUrl: JPG, bytes: 3 });
  const out = await ensureJpeg({ view: 'back', dataUrl: PNG, jpeg: false, bytes: 9 }, convert);
  assert.deepEqual(calls, [PNG]);
  assert.deepEqual(out, { view: 'back', dataUrl: JPG, jpeg: true, bytes: 3 });
});

test('a throwing converter gives conversion_failed', async () => {
  const { convert } = stub(new Error('boom'));
  await assert.rejects(ensureJpeg({ view: 'front', dataUrl: PNG, jpeg: false, bytes: 9 }, convert), { code: 'conversion_failed' });
});

test('converted result over 1 MB or not a JPEG is rejected', async () => {
  const big = stub({ dataUrl: JPG, bytes: MAX_JPEG_BYTES + 1 });
  await assert.rejects(ensureJpeg({ view: 'front', dataUrl: PNG, jpeg: false, bytes: 9 }, big.convert), { code: 'conversion_failed' });
  const notJpeg = stub({ dataUrl: PNG, bytes: 10 });
  await assert.rejects(ensureJpeg({ view: 'front', dataUrl: PNG, jpeg: false, bytes: 9 }, notJpeg.convert), { code: 'conversion_failed' });
});

test('a jpeg:true image over 1 MB is rejected; exactly 1 MB is accepted', async () => {
  const ok = { view: 'front', dataUrl: JPG, jpeg: true, bytes: MAX_JPEG_BYTES };
  assert.equal(await ensureJpeg(ok, async () => null), ok);
  await assert.rejects(ensureJpeg({ ...ok, bytes: MAX_JPEG_BYTES + 1 }, async () => null), { code: 'conversion_failed' });
});
