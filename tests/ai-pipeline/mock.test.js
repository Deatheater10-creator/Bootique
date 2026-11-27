import '../helpers/ai-env.mjs';
import '../helpers/no-network.mjs';
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  getMockDelayMs,
  mockDelay,
  mockProgress,
  loadFixture,
  loadConceptFixture,
  viewFixtureName,
} from '../../api/_lib/mock.js';

const NAMES = ['MOCK_DELAY_CONCEPT_MS', 'MOCK_DELAY_VIEW_MS', 'MOCK_DELAY_FORGE_MS'];
const saved = Object.fromEntries(NAMES.map((n) => [n, process.env[n]]));
afterEach(() => {
  for (const n of NAMES) {
    if (saved[n] === undefined) delete process.env[n];
    else process.env[n] = saved[n];
  }
});

const DEFAULTS = { concept: 1000, view: 2000, forge: 10000 };
const ENV_OF = { concept: NAMES[0], view: NAMES[1], forge: NAMES[2] };

test('delay 0 resolves without waiting', async () => {
  for (const n of NAMES) process.env[n] = '0';
  const t = Date.now();
  let slept = false;
  await mockDelay('forge', { sleep: () => { slept = true; } });
  await mockDelay('view');
  assert.equal(slept, false);
  assert.ok(Date.now() - t < 50);
});

test('positive delay calls sleep with that many ms', async () => {
  process.env.MOCK_DELAY_VIEW_MS = '25';
  let got;
  await mockDelay('view', { sleep: async (ms) => { got = ms; } });
  assert.equal(got, 25);
});

test('missing, empty, negative, fractional and non-numeric values fall back to defaults', () => {
  for (const stage of Object.keys(DEFAULTS)) {
    for (const bad of [undefined, '', '  ', '-5', '1.5', 'abc', '10ms']) {
      const env = bad === undefined ? {} : { [ENV_OF[stage]]: bad };
      assert.equal(getMockDelayMs(stage, env), DEFAULTS[stage], `${stage} ${bad}`);
    }
  }
});

test('valid values are used', () => {
  assert.equal(getMockDelayMs('concept', { MOCK_DELAY_CONCEPT_MS: '0' }), 0);
  assert.equal(getMockDelayMs('forge', { MOCK_DELAY_FORGE_MS: ' 1234 ' }), 1234);
});

test('unknown stage throws', async () => {
  assert.throws(() => getMockDelayMs('nope'));
  await assert.rejects(() => mockDelay('toString'));
});

test('mockProgress boundaries', () => {
  assert.equal(mockProgress(1000, 1000, 10000), 0);
  assert.equal(mockProgress(1000, 500, 10000), 0);
  assert.equal(mockProgress(1000, 6000, 10000), 50);
  assert.equal(mockProgress(1000, 10999, 10000), 99);
  assert.equal(mockProgress(1000, 11000, 10000), 100);
  assert.equal(mockProgress(1000, 99999, 10000), 100);
  assert.equal(mockProgress(1000, 1000, 0), 100);
  assert.equal(mockProgress(1000, 500, 0), 0);
});

test('mockProgress is a non-decreasing integer over a sequence', () => {
  let prev = 0;
  for (let now = 900; now <= 12000; now += 137) {
    const p = mockProgress(1000, now, 10000);
    assert.ok(Number.isInteger(p) && p >= 0 && p <= 100);
    assert.ok(p >= prev);
    prev = p;
  }
  assert.equal(prev, 100);
});

test('loadFixture caches the same buffer', () => {
  assert.ok(Buffer.isBuffer(loadFixture('model.glb')));
  assert.equal(loadFixture('model.glb'), loadFixture('model.glb'));
});

test('loadConceptFixture returns a fresh copy', () => {
  const a = loadConceptFixture();
  a.name = 'changed';
  assert.notEqual(loadConceptFixture().name, 'changed');
});

for (const view of ['front', 'right', 'back', 'left']) {
  test(`${view} view fixture is a JPEG of at most 1 MB`, () => {
    const buf = loadFixture(viewFixtureName(view));
    assert.deepEqual([...buf.subarray(0, 3)], [0xff, 0xd8, 0xff]);
    assert.ok(buf.length <= 1024 * 1024);
  });
}

test('model.glb starts with glTF magic', () => {
  assert.equal(loadFixture('model.glb').subarray(0, 4).toString('latin1'), 'glTF');
});

test('unknown and traversal fixture names are rejected', () => {
  for (const bad of ['nope.json', '../package.json', '..\\package.json', 'fixtures/model.glb', '', undefined, null, 5]) {
    assert.throws(() => loadFixture(bad));
  }
  assert.throws(() => viewFixtureName('top'));
});
