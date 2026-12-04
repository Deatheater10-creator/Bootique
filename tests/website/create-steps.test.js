import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../../src/styles/create-steps.css', import.meta.url), 'utf8');

test('chooser panels use both photos', () => {
  assert.match(css, /path-choice-tailor[^}]*sketchbook\.webp/s);
  assert.match(css, /path-choice-scientist[^}]*bench\.webp/s);
});

test('hovered or focused panel brightens and the other dims', () => {
  assert.match(css, /\.path-choice:hover/);
  assert.match(css, /:has\(\.path-choice:hover\)/);
  assert.match(css, /:has\(\.path-choice:focus-visible\)/);
});

test('large panels use backdrop-filter and the heavy overlay is gone', () => {
  assert.match(css, /backdrop-filter:\s*blur/);
  assert.match(css, /\.concept-result/);
  assert.match(css, /\.turntable-page/);
  assert.doesNotMatch(css, /rgba\(13,\s*10,\s*16,\s*0\.82\)/);
});

test('reduced-motion block exists for the chooser transition', () => {
  assert.match(css, /prefers-reduced-motion:\s*reduce\)\s*\{[^}]*path-choice[^}]*transition:\s*none/s);
});
