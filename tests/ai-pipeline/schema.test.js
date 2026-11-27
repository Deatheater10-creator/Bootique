import '../helpers/ai-env.mjs';
import '../helpers/no-network.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateConcept,
  serializeConcept,
  parseConcept,
} from '../../api/_lib/schema.js';

const brief = Array.from({ length: 70 }, (_, i) => `word${i}`).join(' ');

function good(extra = {}) {
  return {
    refused: null,
    name: 'Fangs a Latte',
    tagline: 'Runs on espresso and old grudges.',
    wish_quote: 'I run on coffee and never sleep',
    why_this_is_you: 'You never sleep. This vampire agrees.',
    palette: [
      { name: 'Espresso', hex: '#3b2314' },
      { name: 'Cream', hex: '#f5e6d0' },
      { name: 'Blood orange', hex: '#d2461e' },
    ],
    pieces: [
      { name: 'Cape', material: 'velvet', colour: 'espresso' },
      { name: 'Waistcoat', material: 'wool', colour: 'cream' },
      { name: 'Cravat', material: 'silk', colour: 'blood orange' },
    ],
    visual_brief: brief,
    safety_notes: ['Keep the cape short enough to avoid tripping.'],
    change_summary: null,
    ...extra,
  };
}

const refusedConcept = () => ({
  refused: { reason: 'That would mock a real person.', alternative_wish: 'A spooky ghost chef' },
  name: '', tagline: '', wish_quote: '', why_this_is_you: '',
  palette: [], pieces: [], visual_brief: '', safety_notes: [], change_summary: null,
});

// Valid examples
test('valid: complete new costume', () => {
  const r = validateConcept(good());
  assert.equal(r.valid, true);
  assert.deepEqual(r.concept, good());
});

test('valid: alteration with change_summary', () => {
  const c = good({ change_summary: 'Added a taller collar.' });
  assert.equal(validateConcept(c, { alteration: true }).valid, true);
});

test('valid: refused concept with empty content fields', () => {
  assert.equal(validateConcept(refusedConcept()).valid, true);
});

test('valid: round trip through serialize and parse', () => {
  const c = good({ change_summary: 'Darker lining.' });
  const r = parseConcept(serializeConcept(c));
  assert.equal(r.valid, true);
  assert.deepEqual(r.concept, c);
});

// Invalid examples
const bad = {
  'missing field': () => { const c = good(); delete c.palette; return c; },
  'wrong type': () => good({ tagline: 42 }),
  'over-length text': () => good({ name: 'x'.repeat(81) }),
  'empty string': () => good({ name: '   ' }),
  'unknown extra top-level key': () => good({ mood: 'gloomy' }),
  'unknown extra nested key': () => good({ palette: good().palette.map((p) => ({ ...p, alpha: 1 })) }),
  'bad hex': () => good({ palette: [{ name: 'a', hex: 'red' }, ...good().palette.slice(1)] }),
  'too few pieces': () => good({ pieces: good().pieces.slice(0, 2) }),
  'tagline over 20 words': () => good({ tagline: Array(21).fill('boo').join(' ') }),
  'visual_brief too short': () => good({ visual_brief: 'too short' }),
  'refused with empty reason': () => ({ ...refusedConcept(), refused: { reason: '', alternative_wish: 'x' } }),
  'not an object': () => 'nope',
};
for (const [label, make] of Object.entries(bad)) {
  test(`invalid: ${label}`, () => {
    const r = validateConcept(make());
    assert.equal(r.valid, false);
    assert.ok(r.errors.length > 0);
  });
}

test('alteration option requires change_summary', () => {
  assert.equal(validateConcept(good(), { alteration: true }).valid, false);
  assert.equal(validateConcept(good({ change_summary: 'x'.repeat(301) }), { alteration: true }).valid, false);
});

test('parseConcept rejects invalid JSON', () => {
  assert.equal(parseConcept('{nope').valid, false);
});

test('parseConcept accepts a fenced reply (```json, plain, whitespace, uppercase tag)', () => {
  const j = serializeConcept(good());
  for (const input of [
    '```json\n' + j + '\n```',
    '```\n' + j + '\n```',
    '  \n\n```json\n' + j + '\n```\n\n  ',
    '```JSON\n' + j + '\n```',
    '```json\r\n' + j + '\r\n```',
  ]) {
    const r = parseConcept(input);
    assert.equal(r.valid, true);
    assert.deepEqual(r.concept, good());
  }
});

test('parseConcept: invalid JSON inside a fence, or prose around a fence, is still invalid', () => {
  assert.equal(parseConcept('```json\n{nope\n```').valid, false);
  assert.equal(parseConcept('Here you go:\n```json\n' + serializeConcept(good()) + '\n```').valid, false);
});
