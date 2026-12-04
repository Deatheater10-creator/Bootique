import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const world = 'src/styles/world.css';
const a11y = 'src/styles/a11y.css';

test('world.css and a11y.css exist', () => {
  assert.ok(existsSync(world));
  assert.ok(existsSync(a11y));
});

test('main.js imports each file exactly once', () => {
  const main = readFileSync('src/main.js', 'utf8');
  for (const f of ['world.css', 'a11y.css']) {
    const n = main.split(`./styles/${f}`).length - 1;
    assert.equal(n, 1, f);
  }
});

test('world.css defines the palette variables and no bitmap', () => {
  const css = readFileSync(world, 'utf8');
  const palette = {
    '--bt-ink': '#0d0a10', '--bt-paper': '#d9c9a3', '--bt-cardboard': '#8a6b4a',
    '--bt-amber': '#f0b44c', '--bt-ectoplasm': '#7dffb2', '--bt-cherry': '#7a1226',
  };
  for (const [name, value] of Object.entries(palette)) {
    assert.ok(new RegExp(`${name}\\s*:\\s*${value}`, 'i').test(css), name);
  }
  assert.match(css, /feTurbulence/);
  assert.match(css, /\.paper\b/);
  assert.match(css, /\.vignette\b/);
  assert.doesNotMatch(css, /\.(png|jpe?g|gif|webp)/i);
});

test('a11y.css has .visually-hidden, focus ring and reduced-motion block', () => {
  const css = readFileSync(a11y, 'utf8');
  assert.match(css, /\.visually-hidden\s*\{/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});
