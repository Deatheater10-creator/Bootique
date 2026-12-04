import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { copy, t, tList } from '../../src/content/copy.js';

const HERO_KEYS = [
  'hero.label', 'hero.headline.1', 'hero.headline.2', 'hero.headline.3',
  'hero.sub', 'hero.cta', 'hero.cta2',
];

test('t returns the hero strings character for character', () => {
  assert.equal(t('hero.label'), 'Halloween 2026 Collection');
  assert.equal(t('hero.headline.1'), 'Tonight, you');
  assert.equal(t('hero.headline.2'), 'become');
  assert.equal(t('hero.headline.3'), 'someone else.');
  assert.equal(t('hero.cta'), 'Conjure my outfit');
  assert.equal(t('hero.cta2'), 'Peek at the looks');
  assert.equal(
    t('hero.sub'),
    'Pick a mood, set your taste or leave it to the spirits, and we will conjure a full Halloween outfit you can actually wear.',
  );
});

test('t returns an empty string for missing keys, never the key or undefined', () => {
  assert.equal(t('no.such.key'), '');
  assert.equal(t(undefined), '');
  assert.equal(t(null), '');
  assert.equal(t(42), '');
});

test('t ignores inherited properties', () => {
  for (const k of ['__proto__', 'constructor', 'toString', 'hasOwnProperty']) {
    assert.equal(t(k), '');
  }
});

test('tList returns existing entries in numeric order and skips gaps', () => {
  const saved = { ...copy };
  try {
    copy['x.tip.10'] = 'ten';
    copy['x.tip.2'] = 'two';
    copy['x.tip.1'] = 'one';
    copy['x.tip.4'] = 'four'; // gap at 3
    copy['x.tip.a'] = 'not numeric';
    copy['x.tipx.1'] = 'other prefix';
    assert.deepEqual(tList('x.tip'), ['one', 'two', 'four', 'ten']);
    assert.deepEqual(tList('none.here'), []);
  } finally {
    for (const k of Object.keys(copy)) if (!(k in saved)) delete copy[k];
  }
});

// 'brand.name' is the owner's decision ("BOOtique"), not a placeholder, so it is exempt.
// 'how.step.5.*' was dictated by the owner (task 18.2), so it carries no TODO either.
const EXEMPT_KEYS = [...HERO_KEYS, 'brand.name', 'how.step.5.title', 'how.step.5.body'];

test('every key outside the hero list has TODO on its line or the line above', () => {
  const lines = readFileSync(new URL('../../src/content/copy.js', import.meta.url), 'utf8').split(/\r?\n/);
  const start = lines.findIndex((l) => l.startsWith('export const copy'));
  const end = lines.findIndex((l, i) => i > start && l.startsWith('};'));
  for (let i = start + 1; i < end; i++) {
    const m = lines[i].match(/^\s*'([^']+)'\s*:/);
    if (!m || EXEMPT_KEYS.includes(m[1])) continue;
    assert.ok(
      lines[i].includes('TODO') || lines[i - 1].includes('TODO'),
      `key ${m[1]} is missing a TODO marker`,
    );
  }
  for (const k of HERO_KEYS) assert.ok(k in copy, `${k} present`);
});
