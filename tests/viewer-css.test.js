import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/styles/garment-preview.css', import.meta.url), 'utf8');
const has = (re) => assert.match(css, re);

test('44px minimum targets for buttons and toggles', () => {
  has(/\.gp-btn\s*\{[^}]*min-width:\s*44px[^}]*min-height:\s*44px/);
  has(/\.gp-toggle\s*\{[^}]*min-width:\s*44px[^}]*min-height:\s*44px/);
});
test(':focus-visible ring on buttons, viewport, checkbox', () => {
  has(/\.gp-btn:focus-visible[^{]*\{[^}]*outline:\s*3px solid/);
  assert.ok(css.includes('.gp-viewport:focus-visible'));
  assert.ok(css.includes('.gp-toggle input:focus-visible'));
});
test('[aria-disabled="true"] styling', () => {
  has(/\[aria-disabled="true"\][^{]*\{[^}]*cursor:\s*not-allowed/);
});
test('.gp-sr-only visually hidden', () => {
  has(/\.gp-sr-only\s*\{[^}]*clip/);
});
test('touch-action rules', () => {
  has(/touch-action:\s*pan-y/);
  has(/\.is-zoomed\s*\{[^}]*touch-action:\s*none/);
});
test('dragging and reduced motion', () => {
  has(/\.is-dragging\s*\{[^}]*user-select:\s*none/);
  has(/\.gp-reduced \.gp-pan\s*\{\s*transition:\s*none/);
  has(/@media \(prefers-reduced-motion: reduce\)/);
});
