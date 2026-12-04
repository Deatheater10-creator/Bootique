import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  IMAGE_CONFIG, isConvertible, webpPathFor, selectSources, resizeOptions, webpOptions, isUpToDate,
} from '../../scripts/convert-images-lib.mjs';

test('config: folders, max side 2400, quality 82', () => {
  assert.deepEqual(IMAGE_CONFIG.folders, ['public/assets/wardrobe', 'public/assets/create', 'public/assets/how']);
  assert.equal(IMAGE_CONFIG.maxSide, 2400);
  assert.equal(IMAGE_CONFIG.quality, 82);
  assert.deepEqual(resizeOptions(), { width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true });
  assert.deepEqual(webpOptions(), { quality: 82 });
});

test('selection is case-insensitive and ignores webp and other files', () => {
  const list = ['a/B.PNG', 'a/c.Jpg', 'a/d.jpeg', 'a/e.webp', 'a/f.txt', 'a/g.png.webp'];
  assert.deepEqual(selectSources(list), ['a/B.PNG', 'a/c.Jpg', 'a/d.jpeg']);
  assert.equal(isConvertible('x.gif'), false);
});

test('output path keeps folder and base name', () => {
  assert.equal(webpPathFor('public/assets/how/step1.jpg'), 'public/assets/how/step1.webp');
  assert.equal(webpPathFor('p/a.b/X.JPEG'), 'p/a.b/X.webp');
});

test('up-to-date check', () => {
  assert.equal(isUpToDate(100, 100), true);
  assert.equal(isUpToDate(100, 50), false);
  assert.equal(isUpToDate(100, NaN), false);
});

test('package.json has the images script and sharp as devDependency', () => {
  const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.scripts.images, 'node scripts/convert-images.mjs');
  assert.ok(pkg.devDependencies.sharp);
});

test('DEVLOG has no 2026-12-07 entry', () => {
  const log = readFileSync(new URL('../../DEVLOG.md', import.meta.url), 'utf8');
  assert.equal(log.includes('2026-12-07'), false);
});
