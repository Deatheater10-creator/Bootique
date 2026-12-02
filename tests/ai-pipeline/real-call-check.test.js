import '../helpers/ai-env.mjs';
import '../helpers/no-network.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { readFileSync, mkdtempSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createOutputSaver, makeRunId } from '../../scripts/lib/output-dir.mjs';
import { runCheck, parseEnv, loadEnvCopy, NOT_REVEALED } from '../../scripts/lib/real-call-check.mjs';
import { imagesUnavailableError } from '../../api/_lib/errors.js';

// Everything here is a fake. No real service, key or network is used.
const CONCEPT_JSON = readFileSync(new URL('../../fixtures/concept.json', import.meta.url), 'utf8');

const SECRETS = {
  GEMINI_API_KEY: 'fake-gemini-key-AAAA1111',
  CLOUDFLARE_ACCOUNT_ID: 'fake-account-id-BBBB2222',
  CLOUDFLARE_API_TOKEN: 'fake-cf-token-CCCC3333',
  GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify({ private_key: 'fake-private-key-DDDD4444', client_email: 'fake-sa@example.test' }),
  TRIPO_API_KEY: 'fake-tripo-key-EEEE5555',
  TOKEN_SECRET: 'fake-token-secret-FFFF6666',
};
const SIG = 'fake-signed-query-GGGG7777';

function baseEnv(extra = {}) {
  return {
    ...SECRETS,
    TEXT_MODEL: 'text-model-x',
    IMAGE_PROVIDER: 'cloudflare',
    CF_IMAGE_MODEL: '@cf/black-forest-labs/flux-2-klein-4b',
    TRIPO_MODEL_VERSION: 'v-test',
    ...extra,
  };
}

function makeJpeg(width = 384, height = 512) {
  const sof = Buffer.from([0xff, 0xc0, 0x00, 0x0b, 0x08, height >> 8, height & 255, width >> 8, width & 255, 0x01, 0x01, 0x11, 0x00]);
  return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00]), sof, Buffer.from([0xff, 0xd9])]);
}
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 1)]);
const GLB = Buffer.concat([Buffer.from('glTF'), Buffer.alloc(2044, 7)]); // 2048 bytes = 2.0 KB

function setup({ env = baseEnv(), text, image, tripoStatuses, balances, fetchImpl, answers = [] } = {}) {
  const saved = new Map();
  const calls = { saved, text: 0, image: [], upload: 0, start: 0, status: 0, balance: 0, fetch: 0, asks: [], order: [] };
  const lines = [];
  let t = Date.now();
  const deps = {
    textModel: () => ({
      async generate() {
        calls.text += 1;
        calls.order.push('text');
        if (text) return text();
        return CONCEPT_JSON;
      },
    }),
    imageClient: (e, { onDebug } = {}) => ({
      async paint(args) {
        calls.image.push({ view: args.view, hasReference: !!args.referenceImage });
        calls.order.push(`image:${args.view}`);
        if (onDebug) onDebug({ wrapper: 'result.image' });
        if (image) return image(args);
        return { data: makeJpeg(), mimeType: 'image/jpeg' };
      },
    }),
    tripo: () => {
      const statuses = tripoStatuses || [{ status: 'running', progress: 10 }, { status: 'success', progress: 100, modelUrl: `https://cdn.example.test/m.glb?sig=${SIG}` }];
      const bal = balances || [{ balance: 100, frozen: 0 }, { balance: 60, frozen: 5 }];
      return {
        async upload() { calls.upload += 1; return { fileToken: `tok-${calls.upload}` }; },
        async startMultiviewTask() { calls.start += 1; return { taskId: 'task-123' }; },
        async status() {
          const s = statuses[Math.min(calls.status, statuses.length - 1)];
          calls.status += 1;
          return s;
        },
        async balance() { const b = bal[Math.min(calls.balance, bal.length - 1)]; calls.balance += 1; return b; },
      };
    },
    saveFile: (name, buf) => { saved.set(name, Buffer.from(buf)); return `real-check-output/2026-12-01T10-00-00Z/${name}`; },
    fetch: async (url, init) => {
      calls.fetch += 1;
      if (fetchImpl) return fetchImpl(url, init);
      return {
        ok: true,
        status: 200,
        headers: { get: (h) => (h === 'access-control-allow-origin' ? '*' : null) },
        arrayBuffer: async () => GLB.buffer.slice(GLB.byteOffset, GLB.byteOffset + GLB.length),
      };
    },
  };
  const queue = [...answers];
  const ask = async (q) => { calls.asks.push(q); return queue.length ? queue.shift() : null; };
  const run = (opts = {}) => runCheck({
    env, ask, print: (l) => lines.push(l), deps,
    now: () => t, sleep: async (ms) => { t += ms; }, ...opts,
  });
  const total = () => calls.text + calls.image.length + calls.upload + calls.start + calls.status + calls.balance + calls.fetch;
  return { calls, lines, run, total, text: () => lines.join('\n') };
}

for (const [label, answers] of [['decline', ['no']], ['empty', ['']], ['end of input', []], ['yes with extra words', ['yes please']]]) {
  test(`approval: ${label} cancels the run with zero calls`, async () => {
    const s = setup({ answers });
    const r = await s.run();
    assert.equal(r.cancelled, true);
    assert.match(s.text(), /run cancelled/);
    assert.equal(s.total(), 0);
  });
}

test('dry run: prints plan, costs and env names, zero calls, no question, no values', async () => {
  const s = setup({ answers: ['yes'] });
  await s.run({ dryRun: true });
  const text = s.text();
  assert.equal(s.total(), 0);
  assert.equal(s.calls.asks.length, 0);
  assert.match(text, /1 Gemini text call \(free tier\)/);
  assert.match(text, /free daily allocation \(neurons\)/);
  assert.match(text, /Exact neurons: shown in your Cloudflare dashboard/);
  assert.match(text, /about 20–55 credits/);
  assert.match(text, /GEMINI_API_KEY: true/);
  assert.match(text, /Dry run: no real call was made/);
  for (const v of Object.values(SECRETS)) assert.ok(!text.includes(v));
});

test('vertex provider shows the Google Cloud credits cost line', async () => {
  const s = setup({ env: baseEnv({ IMAGE_PROVIDER: 'vertex', GOOGLE_CLOUD_PROJECT: 'proj-fake-1234', IMAGE_MODEL: 'img-model' }) });
  await s.run({ dryRun: true });
  assert.match(s.text(), /paid from your Google Cloud credits/);
  assert.match(s.text(), /GOOGLE_SERVICE_ACCOUNT_JSON: true/);
});

test('approve: exactly one text call then one front image call, through paint-service', async () => {
  const s = setup({ answers: ['YES ', 'no'] });
  const r = await s.run();
  assert.deepEqual(s.calls.order, ['text', 'image:front']);
  assert.equal(s.calls.image[0].hasReference, false);
  assert.equal(r.results.text, 'pass');
  assert.equal(r.results.image, 'pass');
  assert.equal(r.results.tripo, 'not run');
  assert.match(s.text(), /Provider: cloudflare, model: @cf\/black-forest-labs\/flux-2-klein-4b/);
  assert.match(s.text(), /Returned format: JPEG/);
  assert.match(s.text(), /Image dimensions: 384x512/);
  assert.match(s.text(), /Response wrapper seen: result\.image/);
  assert.match(r.answers.Q5, /^yes/);
  assert.equal(r.answers.Q4, NOT_REVEALED);
  assert.equal(r.answers.Q1, NOT_REVEALED);
});

test('3-view step declined: no extra image calls, Tripo not run', async () => {
  const s = setup({ answers: ['yes', 'no'] });
  const r = await s.run();
  assert.equal(s.calls.image.length, 1);
  assert.equal(s.calls.asks.length, 2);
  assert.equal(r.results.tripo, 'not run');
});

test('3-view step approved: 3 image calls with the front as reference', async () => {
  const s = setup({ answers: ['yes', 'yes', 'no'] });
  const r = await s.run();
  assert.deepEqual(s.calls.image.map((c) => c.view), ['front', 'right', 'back', 'left']);
  assert.deepEqual(s.calls.image.map((c) => c.hasReference), [false, true, true, true]);
  assert.match(r.answers.Q4, /^yes/);
  assert.match(s.text(), /384x512 front view was accepted as reference/);
  assert.equal(s.calls.upload, 0);
  assert.equal(r.results.tripo, 'not run');
});

test('non-JPEG image: format and size reported, no conversion, no more steps', async () => {
  const s = setup({ answers: ['yes', 'yes', 'yes'], image: () => ({ data: PNG, mimeType: 'image/png' }) });
  const r = await s.run();
  assert.equal(s.calls.image.length, 1);
  assert.match(s.text(), /Returned format: PNG \(not a complete JPEG\), size: 48 bytes/);
  assert.equal(s.calls.asks.length, 1);
  assert.equal(r.results.tripo, 'not run');
  assert.match(r.answers.Q5, /^no, the image model returned PNG/);
  assert.equal(s.calls.upload, 0);
});

test('images_unavailable: stops with a clear message and marks the rest not run', async () => {
  const s = setup({ answers: ['yes', 'yes'], image: () => { throw imagesUnavailableError(); } });
  const r = await s.run();
  assert.equal(r.results.text, 'pass');
  assert.equal(r.results.image, 'fail');
  assert.equal(r.results.tripo, 'not run');
  assert.equal(s.calls.image.length, 1);
  assert.match(s.text(), /images are unavailable/i);
  assert.equal(s.calls.asks.length, 1);
});

test('limit_reached from the image caps: stops, no model call, rest not run', async () => {
  const s = setup({ env: baseEnv({ LIMIT_IMAGES_PER_DAY: '0' }), answers: ['yes', 'yes'] });
  const r = await s.run();
  assert.equal(s.calls.image.length, 0);
  assert.equal(r.results.image, 'fail');
  assert.equal(r.results.tripo, 'not run');
  assert.match(s.text(), /limit_reached/);
});

test('a side view failing in the 3-view step stops without Tripo', async () => {
  let n = 0;
  const s = setup({ answers: ['yes', 'yes', 'yes'], image: () => { n += 1; if (n === 3) throw new Error('boom'); return { data: makeJpeg(), mimeType: 'image/jpeg' }; } });
  const r = await s.run();
  assert.equal(r.results.image, 'fail');
  assert.equal(r.results.tripo, 'not run');
  assert.equal(s.calls.image.length, 3);
  assert.match(r.answers.Q4, /not revealed/);
});

test('text failure: invalid output gets one retry (2 calls), no image call, rest not run', async () => {
  const s = setup({ answers: ['yes', 'yes'], text: () => '{ not json' });
  const r = await s.run();
  assert.equal(s.calls.text, 2);
  assert.equal(s.calls.image.length, 0);
  assert.equal(r.results.text, 'fail');
  assert.equal(r.results.image, 'not run');
  assert.equal(r.results.tripo, 'not run');
});

test('text model throwing: one call only, rest not run', async () => {
  const s = setup({ answers: ['yes'], text: () => { throw new Error(`failed with ${SECRETS.GEMINI_API_KEY}`); } });
  const r = await s.run();
  assert.equal(s.calls.text, 1);
  assert.equal(r.results.text, 'fail');
  assert.equal(s.calls.image.length, 0);
  assert.ok(!s.text().includes(SECRETS.GEMINI_API_KEY));
});

test('Tripo approved: 4 uploads, 1 start, polling, credits incl. frozen, GLB KB, Q1', async () => {
  const s = setup({ answers: ['yes', 'yes', 'yes'] });
  const r = await s.run();
  const text = s.text();
  assert.equal(s.calls.upload, 4);
  assert.equal(s.calls.start, 1);
  assert.equal(s.calls.status, 2);
  assert.equal(s.calls.balance, 2);
  assert.equal(s.calls.fetch, 1);
  assert.equal(r.results.tripo, 'pass');
  assert.equal(r.creditsUsed, 35); // (100 + 0) - (60 + 5)
  assert.equal(r.glbKb, 2);
  assert.match(text, /exact credits used: 35/);
  assert.match(text, /GLB size: 2\.0 KB/);
  assert.match(text, /glTF header: yes/);
  assert.match(text, /access-control-allow-origin: \*/);
  assert.match(r.answers.Q1, /downloadable without authentication/);
  assert.match(r.answers.Q1, /5 minutes/);
  assert.match(text, /Task id|task id: task-123/);
});

test('Tripo balance is not read before the Tripo step is approved', async () => {
  const s = setup({ answers: ['yes', 'yes', 'no'] });
  await s.run();
  assert.equal(s.calls.balance, 0);
  assert.equal(s.calls.upload, 0);
});

test('Tripo link that needs authentication is reported for Q1', async () => {
  const s = setup({
    answers: ['yes', 'yes', 'yes'],
    fetchImpl: async () => ({ ok: false, status: 403, headers: { get: () => null }, arrayBuffer: async () => new ArrayBuffer(0) }),
  });
  const r = await s.run();
  assert.match(r.answers.Q1, /needs authentication/);
});

test('Tripo poll timeout at 300 s: task id printed, fail', async () => {
  const s = setup({ answers: ['yes', 'yes', 'yes'], tripoStatuses: [{ status: 'running', progress: 5 }] });
  const r = await s.run();
  assert.equal(r.results.tripo, 'fail');
  assert.equal(r.taskId, 'task-123');
  assert.match(s.text(), /timeout.*Task id: task-123/);
  assert.equal(s.calls.status, 61); // 0 s, 5 s, ... 300 s
  assert.equal(s.calls.fetch, 0);
});

test('missing env: names only, zero calls, no values', async () => {
  const env = baseEnv();
  delete env.GEMINI_API_KEY;
  delete env.CF_IMAGE_MODEL;
  const s = setup({ env, answers: ['yes'] });
  const r = await s.run();
  assert.match(s.text(), /Missing for the text step: GEMINI_API_KEY\./);
  assert.match(s.text(), /Missing for the image step: CF_IMAGE_MODEL\./);
  assert.equal(s.total(), 0);
  assert.equal(r.results.text, 'not run');
  assert.equal(s.calls.asks.length, 0);
});

test('missing Tripo env: Tripo step not offered, names printed', async () => {
  const env = baseEnv();
  delete env.TRIPO_API_KEY;
  const s = setup({ env, answers: ['yes', 'yes', 'yes'] });
  const r = await s.run();
  assert.match(s.text(), /Tripo step: not run\. Missing values: TRIPO_API_KEY/);
  assert.equal(s.calls.upload, 0);
  assert.equal(r.results.tripo, 'not run');
});

test('IMAGES_ENABLED=0: text runs, image not run with a message', async () => {
  const s = setup({ env: baseEnv({ IMAGES_ENABLED: '0' }), answers: ['yes'] });
  const r = await s.run();
  assert.equal(s.calls.text, 1);
  assert.equal(s.calls.image.length, 0);
  assert.equal(r.results.image, 'not run');
  assert.match(s.text(), /IMAGES_ENABLED/);
});

test('empty TOKEN_SECRET: a one-off secret is used, the run still works', async () => {
  const env = baseEnv({ TOKEN_SECRET: '' });
  const s = setup({ env, answers: ['yes', 'no'] });
  const r = await s.run();
  assert.equal(r.results.image, 'pass');
  assert.equal(env.TOKEN_SECRET, '');
});

test('redaction: no secret value, signed query or service-account content is ever printed', async () => {
  const env = baseEnv();
  const s = setup({ env, answers: ['yes', 'yes', 'yes'] });
  await s.run();
  const dry = setup({ env });
  await dry.run({ dryRun: true });
  const all = `${s.text()}\n${dry.text()}`;
  for (const v of [...Object.values(SECRETS), SIG, 'fake-private-key-DDDD4444', 'fake-sa@example.test']) {
    assert.ok(!all.includes(v), `leaked ${v.slice(0, 12)}`);
  }
});

test('MOCK_AI is forced off only in the run copy; process.env and the given env are unchanged', async () => {
  const env = baseEnv({ MOCK_AI: '1' });
  const before = { ...env };
  const s = setup({ env, answers: ['yes', 'no'] });
  const r = await s.run();
  assert.equal(r.results.image, 'pass'); // real mode path was taken (mock mode would skip env checks)
  assert.equal(process.env.MOCK_AI, '1');
  assert.deepEqual(env, before);
});

test('the logic file never touches fs', () => {
  const src = readFileSync(new URL('../../scripts/lib/real-call-check.mjs', import.meta.url), 'utf8');
  assert.ok(!/node:fs|from 'fs'|require\('fs'\)|writeFile|appendFile|createWriteStream|mkdir|renameSync|unlinkSync/.test(src));
});

test('saved outputs: full approved run saves 4 views and model.glb with the right bytes, then prints the folder', async () => {
  const s = setup({ answers: ['yes', 'yes', 'yes'] });
  await s.run();
  assert.deepEqual([...s.calls.saved.keys()], ['front.jpg', 'right.jpg', 'back.jpg', 'left.jpg', 'model.glb']);
  assert.deepEqual(s.calls.saved.get('front.jpg'), makeJpeg());
  assert.deepEqual(s.calls.saved.get('model.glb'), GLB);
  const text = s.text();
  assert.match(text, /Saved to real-check-output\/2026-12-01T10-00-00Z\/\n/);
  assert.match(text, /  model\.glb: 2048 bytes \(2\.0 KB\)/);
  assert.ok(!text.includes(SIG));
});

test('saved outputs: a PNG front view is saved as front.png and the run still stops before Tripo', async () => {
  const s = setup({ answers: ['yes', 'yes', 'yes'], image: () => ({ data: PNG, mimeType: 'image/png' }) });
  const r = await s.run();
  assert.deepEqual([...s.calls.saved.keys()], ['front.png']);
  assert.deepEqual(s.calls.saved.get('front.png'), PNG);
  assert.equal(r.results.tripo, 'not run');
  assert.equal(s.calls.upload, 0);
});

test('saved outputs: dry run, cancelled run and text failure save nothing and print no folder line', async () => {
  const dry = setup({});
  await dry.run({ dryRun: true });
  const cancelled = setup({ answers: ['no'] });
  await cancelled.run();
  const failed = setup({ answers: ['yes'], text: () => '{ not json' });
  await failed.run();
  for (const s of [dry, cancelled, failed]) {
    assert.equal(s.calls.saved.size, 0);
    assert.ok(!/Saved to|real-check-output/.test(s.text()));
  }
});

test('saved outputs: a failed GLB download saves no model.glb', async () => {
  const s = setup({
    answers: ['yes', 'yes', 'yes'],
    fetchImpl: async () => ({ ok: false, status: 500, headers: { get: () => null }, arrayBuffer: async () => new ArrayBuffer(0) }),
  });
  await s.run();
  assert.deepEqual([...s.calls.saved.keys()], ['front.jpg', 'right.jpg', 'back.jpg', 'left.jpg']);
});

test('saver: writes only allow-listed names inside real-check-output/<run id>/, creates the folder lazily', () => {
  const root = mkdtempSync(join(tmpdir(), 'real-check-test-'));
  try {
    const runId = makeRunId(new Date('2026-12-01T10:00:00.456Z'));
    assert.equal(runId, '2026-12-01T10-00-00Z');
    const save = createOutputSaver({ root, runId, fs });
    assert.ok(!existsSync(join(root, 'real-check-output')));
    for (const bad of ['../x.jpg', 'a/front.jpg', 'a\\front.jpg', '..', 'front.gif', 'front.jpg.exe', 'notes.txt', 'model.glb2', '', 'FRONT.jpg', 'front.jpg\n']) {
      assert.throws(() => save(bad, Buffer.from('x')), /not allowed/, JSON.stringify(bad));
    }
    assert.ok(!existsSync(join(root, 'real-check-output')));
    assert.equal(save('front.webp', Buffer.from('abc')), 'real-check-output/2026-12-01T10-00-00Z/front.webp');
    assert.equal(save('model.glb', Buffer.from('glTF')), 'real-check-output/2026-12-01T10-00-00Z/model.glb');
    assert.deepEqual(readdirSync(join(root, 'real-check-output', runId)).sort(), ['front.webp', 'model.glb']);
    assert.deepEqual(readdirSync(root), ['real-check-output']);
    assert.throws(() => createOutputSaver({ root, runId: '../evil', fs }), /invalid run id/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
test('parseEnv and loadEnvCopy: .env.local overrides .env, empty values keep existing, base untouched', () => {
  const files = {
    '.env': 'A=1\nB="two words"\n# comment\nexport C=3 # tail\nD=\nGOOGLE_SERVICE_ACCOUNT_JSON=\'{"a":"b"}\'\n',
    '.env.local': 'A=override\nB=\n',
  };
  const base = { Z: 'z' };
  const env = loadEnvCopy({ base, readText: (n) => files[n] ?? null });
  assert.equal(env.A, 'override');
  assert.equal(env.B, 'two words');
  assert.equal(env.C, '3');
  assert.equal(env.D, '');
  assert.equal(env.GOOGLE_SERVICE_ACCOUNT_JSON, '{"a":"b"}');
  assert.equal(env.Z, 'z');
  assert.deepEqual(base, { Z: 'z' });
  assert.deepEqual(parseEnv('X = 5\r\n'), { X: '5' });
  assert.equal(loadEnvCopy({ base: {}, readText: () => null }).A, undefined);
});

test('Cloudflare client onDebug hook receives non-secret metadata (wrapper shape) and is optional', async () => {
  const { createCloudflareImageClient } = await import('../../api/_lib/image-cloudflare.js');
  const jpegB64 = makeJpeg().toString('base64');
  const events = [];
  for (const body of [{ success: true, result: { image: jpegB64 } }, { image: jpegB64 }]) {
    const fakeFetch = async () => ({ ok: true, status: 200, text: async () => JSON.stringify(body) });
    const withHook = createCloudflareImageClient({ env: baseEnv(), fetch: fakeFetch, onDebug: (i) => events.push(i) });
    const without = createCloudflareImageClient({ env: baseEnv(), fetch: fakeFetch });
    const a = await withHook.paint({ prompt: 'p' });
    const b = await without.paint({ prompt: 'p' });
    assert.deepEqual(a.data, b.data);
  }
  assert.deepEqual(events.map((e) => e.wrapper), ['result.image', 'image']);
  assert.equal(events[0].mimeType, 'image/jpeg');
  assert.ok(!JSON.stringify(events).includes(SECRETS.CLOUDFLARE_API_TOKEN));
  assert.ok(!JSON.stringify(events).includes(SECRETS.CLOUDFLARE_ACCOUNT_ID));
});

// ---------- --text-only, --use-fixture-concept, diagnostics, redaction, env precedence ----------
import { redactPatterns, describeAttempts } from '../../scripts/lib/real-call-check.mjs';

function flagSetup({ env = baseEnv(), replies = [], answers = ['yes', 'yes', 'yes'], fixture = JSON.parse(CONCEPT_JSON) } = {}) {
  const made = { textClient: 0, imageClient: 0, tripoClient: 0, textCalls: [], image: 0, asks: [], sleeps: [] };
  const lines = [];
  const queue = [...replies];
  const deps = {
    textModel: () => {
      made.textClient += 1;
      return {
        async generate(args) {
          made.textCalls.push(args.model);
          const r = queue.length ? queue.shift() : CONCEPT_JSON;
          if (r instanceof Error) throw r;
          return r;
        },
      };
    },
    imageClient: () => {
      made.imageClient += 1;
      return { async paint() { made.image += 1; return { data: makeJpeg(), mimeType: 'image/jpeg' }; } };
    },
    tripo: () => { made.tripoClient += 1; throw new Error('no tripo in tests'); },
    fetch: async () => { throw new Error('no fetch in tests'); },
    fixtureConcept: () => fixture,
  };
  const q = [...answers];
  const run = (opts = {}) => runCheck({
    env, deps, print: (l) => lines.push(l),
    ask: async (question) => { made.asks.push(question); return q.length ? q.shift() : null; },
    sleep: async (ms) => { made.sleeps.push(ms); }, ...opts,
  });
  return { run, made, text: () => lines.join('\n') };
}

test('--text-only: only text calls, one question, no image or Tripo client, only text env needed', async () => {
  const env = { GEMINI_API_KEY: SECRETS.GEMINI_API_KEY, TEXT_MODEL: 'text-model-x' };
  const s = flagSetup({ env });
  const r = await s.run({ textOnly: true });
  assert.equal(r.results.text, 'pass');
  assert.equal(r.results.image, 'not run (--text-only)');
  assert.equal(r.results.tripo, 'not run (--text-only)');
  assert.equal(s.made.textCalls.length, 1);
  assert.equal(s.made.asks.length, 1);
  assert.equal(s.made.imageClient + s.made.tripoClient + s.made.image, 0);
  assert.match(s.text(), /answered by: text-model-x/);
  assert.match(s.text(), /Image: not run \(--text-only\)/);
});

test('--use-fixture-concept: zero text calls, a real token, then the image step with its approvals', async () => {
  const s = flagSetup({ answers: ['yes', 'no'] });
  const r = await s.run({ useFixtureConcept: true });
  assert.equal(s.made.textClient, 0);
  assert.equal(s.made.textCalls.length, 0);
  assert.equal(r.results.text, 'skipped (--use-fixture-concept)');
  assert.equal(r.results.image, 'pass', 'paint-service accepted the issued Paint_Token');
  assert.equal(s.made.image, 1);
  assert.equal(s.made.asks.length, 2);
  assert.equal(s.made.tripoClient, 0);
  assert.match(s.text(), /Text \(Gemini\): skipped \(--use-fixture-concept\)/);
});

test('--use-fixture-concept with an invalid fixture stops before any image call', async () => {
  const s = flagSetup({ fixture: { name: 'x' } });
  const r = await s.run({ useFixtureConcept: true });
  assert.equal(r.results.text, 'fail');
  assert.equal(s.made.imageClient + s.made.image, 0);
});

test('both flags: clear error, zero calls, no question', async () => {
  const s = flagSetup();
  await s.run({ textOnly: true, useFixtureConcept: true });
  assert.match(s.text(), /cannot be used together/);
  assert.equal(s.made.textClient + s.made.imageClient + s.made.tripoClient, 0);
  assert.equal(s.made.asks.length, 0);
});

for (const status of [503, 429]) {
  test(`check: ${status} retry, then fallback, then busy; each retry printed`, async () => {
    const err = () => Object.assign(new Error('busy'), { status });
    const env = baseEnv({ TEXT_MODEL_FALLBACK: 'lite-model' });
    const s = flagSetup({ env, replies: [err(), err(), err()] });
    const r = await s.run({ textOnly: true });
    assert.equal(r.results.text, 'fail');
    assert.deepEqual(s.made.textCalls, ['text-model-x', 'text-model-x', 'lite-model']);
    assert.equal(s.made.sleeps.length, 1);
    const t = s.text();
    assert.match(t, /retry \(the model is busy \(429 or 503\)\)\. Next: same model text-model-x/);
    assert.match(t, /Next: fallback model lite-model/);
    assert.match(t, /busy:/);
    assert.match(t, /Real text calls made: 3/);
  });
}

test('check: invalid output prints both attempts with schema fields and a redacted 80-char preview', async () => {
  const bad = JSON.stringify({ refused: false, costume_name: `Dead ${SECRETS.GEMINI_API_KEY}` });
  const s = flagSetup({ replies: [bad, bad] });
  await s.run({ textOnly: true });
  const t = s.text();
  assert.match(t, /Attempt 1 \(model text-model-x\): invalid_output/);
  assert.match(t, /Attempt 2 \(model text-model-x\): invalid_output/);
  assert.match(t, /unknown key "costume_name"/);
  assert.match(t, /refused: must be null or an object/);
  assert.match(t, new RegExp(`response length: ${bad.length} characters`));
  assert.match(t, /first 80 characters: /);
  assert.ok(!t.includes(SECRETS.GEMINI_API_KEY));
  assert.ok(!t.includes(bad), 'never the full response');
});

test('describeAttempts covers parse error, empty text, finishReason and blockReason', () => {
  const t = describeAttempts([
    { attempt: 1, model: 'm', result: 'invalid_output', parseError: 'Unexpected end of JSON input', length: 3, preview: '{ "' },
    { attempt: 2, model: 'm', result: 'error', errorName: 'Error', errorMessage: 'text model returned no text', finishReason: 'MAX_TOKENS', blockReason: null, textEmpty: true },
  ]).join('\n');
  assert.match(t, /JSON parse error: Unexpected end of JSON input/);
  assert.match(t, /finishReason: MAX_TOKENS/);
  assert.match(t, /promptFeedback\.blockReason: none/);
  assert.match(t, /response\.text empty: yes/);
  assert.match(t, /error: Error: text model returned no text/);
});

test('redactPatterns hides URL queries, key/token/sig params, Bearer tokens, AIza keys and long tokens', () => {
  const aiza = `AIza${'Sy0123456789abcdefghijklmnop'}`;
  const long = 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7';
  const s = redactPatterns(`https://h.example.test/p/m.glb?Signature=abc&x=1 key=abc token=def sig=ghi Bearer abc.def ${aiza} ${long} plain-words`);
  assert.ok(s.includes('https://h.example.test/p/m.glb?[hidden]'));
  for (const v of ['Signature=abc', 'key=abc', 'token=def', 'sig=ghi', 'Bearer abc.def', aiza, long]) assert.ok(!s.includes(v), v);
  assert.ok(s.includes('plain-words'));
});

test('loadEnvCopy: variables set in the real process environment win over .env and .env.local', () => {
  const files = { '.env': 'TEXT_MODEL=from-env\nA=1\n', '.env.local': 'TEXT_MODEL=from-local\nB=2\n' };
  const env = loadEnvCopy({ base: { TEXT_MODEL: 'from-shell', B: '' }, readText: (n) => files[n] ?? null });
  assert.equal(env.TEXT_MODEL, 'from-shell');
  assert.equal(env.A, '1');
  assert.equal(env.B, '2', 'an empty shell value does not win');
});
