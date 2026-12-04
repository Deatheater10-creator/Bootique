import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SHOWCASE_IDS, entryFor, loadShowcase } from '../../src/lib/showcase.js';

const good = { costumes: { doomscroller: { name: 'Doom', tagline: 'Scroll', poster: '/showcase/doomscroller.jpg' } } };

test('valid entry', () => {
  assert.deepEqual(entryFor('doomscroller', good), {
    id: 'doomscroller', name: 'Doom', tagline: 'Scroll',
    video: '/showcase/doomscroller.mp4', poster: '/showcase/doomscroller.jpg',
  });
});

test('null, malformed and non-object json fall back to the id', () => {
  for (const j of [null, undefined, 'x', 5, [], { costumes: 'x' }, { costumes: null }]) {
    const e = entryFor('stress-ball', j);
    assert.equal(e.name, 'stress-ball');
    assert.equal(e.tagline, '');
    assert.equal(e.poster, null);
    assert.equal(e.video, '/showcase/stress-ball.mp4');
  }
});

test('missing id and non-string fields fall back', () => {
  assert.equal(entryFor('out-of-office', good).name, 'out-of-office');
  const bad = { costumes: { x: { name: 3, tagline: null, poster: 7 } } };
  assert.deepEqual(entryFor('x', bad), { id: 'x', name: 'x', tagline: '', video: '/showcase/x.mp4', poster: null });
  assert.equal(entryFor('y.mp4', null).name, 'y');
});

test('loadShowcase: success, missing file, bad JSON, throwing fetch', async () => {
  const ok = await loadShowcase(async () => ({ ok: true, json: async () => good }));
  assert.equal(ok.length, 4);
  assert.equal(ok[0].name, 'Doom');
  assert.equal(ok[1].name, 'howliday-spirit');
  const cases = [
    async () => ({ ok: false, status: 404, json: async () => ({}) }),
    async () => ({ ok: true, json: async () => { throw new SyntaxError('bad'); } }),
    async () => { throw new Error('offline'); },
  ];
  for (const f of cases) {
    const r = await loadShowcase(f);
    assert.deepEqual(r.map((e) => e.id), SHOWCASE_IDS);
    assert.ok(r.every((e) => e.name === e.id && e.tagline === ''));
  }
});

test('committed showcase.json has the four ids with TODO text', () => {
  const j = JSON.parse(readFileSync(new URL('../../public/showcase/showcase.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(j.costumes).sort(), [...SHOWCASE_IDS].sort());
  for (const id of SHOWCASE_IDS) {
    const c = j.costumes[id];
    assert.ok(c.name.startsWith('TODO'));
    assert.ok(c.tagline.startsWith('TODO'));
    assert.equal(c.poster, `/showcase/${id}.jpg`);
  }
});
