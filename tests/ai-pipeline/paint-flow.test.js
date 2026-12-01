import '../helpers/ai-env.mjs';
import '../helpers/no-network.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paintFront, paintSides } from '../../src/ai/paint.js';
import { forgeCostume } from '../../src/ai/forge.js';
import { paintView } from '../../api/_lib/paint-service.js';
import { uploadView, startForge } from '../../api/_lib/forge-service.js';
import { getForgeStatus } from '../../api/_lib/forge-status-service.js';
import { createTestStore } from '../../api/_lib/store.js';
import { createLimiter } from '../../api/_lib/limiter.js';
import { loadConceptFixture } from '../../api/_lib/mock.js';
import { issueToken, DEV_SECRET } from '../../api/_lib/token.js';
import { FriendlyError } from '../../api/_lib/errors.js';

// The real browser client, wired through a fake fetch into the REAL server services
// (mock mode). The JSON body is round-tripped like a real request.

const NOW = Date.UTC(2025, 9, 31, 12);
const ENV = { MOCK_AI: '1', MOCK_DELAY_VIEW_MS: '0', MOCK_DELAY_FORGE_MS: '0' };

function setup() {
  const store = createTestStore({ now: () => NOW });
  const limiter = createLimiter({ store, env: ENV, now: () => NOW });
  const deps = { limiter, store, env: ENV, now: () => NOW };
  const concept = loadConceptFixture();
  const paintToken = issueToken(concept, { secret: DEV_SECRET, now: NOW, env: ENV });
  const sent = [];
  const reply = (status, data) => ({ ok: status < 300, status, text: async () => JSON.stringify(data) });
  const fetch = async (path, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : null;
    sent.push({ path, body });
    try {
      if (path === '/api/paint') return reply(200, await paintView({ body, deps }));
      if (path === '/api/forge') {
        const r = body.view
          ? await uploadView({ body, visitorId: 'v1', ip: '203.0.113.9', deps })
          : await startForge({ body, visitorId: 'v1', ip: '203.0.113.9', deps });
        return reply(200, r);
      }
      if (path.startsWith('/api/forge-status')) {
        const taskId = new URL(path, 'http://x').searchParams.get('taskId');
        return reply(200, await getForgeStatus({ query: { taskId }, deps }));
      }
    } catch (e) {
      if (e instanceof FriendlyError) return reply(e.httpStatus, e.toJSON());
      throw e;
    }
    return reply(404, { code: 'bad_request', message: 'Unknown path.' });
  };
  return { concept, paintToken, fetch, sent };
}

test('paintFront result goes unchanged into paintSides: right, back and left all arrive', async () => {
  const { concept, paintToken, fetch, sent } = setup();
  const front = await paintFront({ concept, paintToken, fetch });
  assert.equal(front.view, 'front');
  const r = await paintSides({ concept, paintToken, frontImage: front, fetch });
  assert.deepEqual(r.errors, {});
  assert.deepEqual(Object.keys(r.views).sort(), ['back', 'left', 'right']);
  const sides = sent.filter((s) => s.body.view !== 'front');
  assert.equal(sides.length, 3);
  for (const s of sides) {
    assert.equal(typeof s.body.frontImage, 'string');
    assert.ok(s.body.frontImage.startsWith('data:image/jpeg;base64,'));
  }
});

test('an alteration edit accepts the front image object too', async () => {
  const { concept, paintToken, fetch, sent } = setup();
  const front = await paintFront({ concept, paintToken, fetch });
  await paintFront({ concept, paintToken, frontImage: front, alteration: 'taller collar', fetch });
  const edit = sent[sent.length - 1].body;
  assert.equal(typeof edit.frontImage, 'string');
  assert.ok(edit.frontImage.startsWith('data:image/jpeg;base64,'));
});

test('forgeCostume with only the front view paints the sides and the forge accepts all four', async () => {
  const { concept, paintToken, fetch, sent } = setup();
  const front = await paintFront({ concept, paintToken, fetch });
  const r = await forgeCostume({ concept, paintToken, views: { front }, fetch, pollMs: 0 });
  assert.ok(r.taskId);
  assert.deepEqual(Object.keys(r.views).sort(), ['back', 'front', 'left', 'right']);
  const uploads = sent.filter((s) => s.path === '/api/forge' && s.body.view);
  assert.deepEqual(uploads.map((u) => u.body.view), ['front', 'right', 'back', 'left']);
  assert.ok(typeof r.modelUrl === 'string' && r.modelUrl.length > 0);
});
