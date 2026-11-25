// Rendering checks (pure parts; DOM behaviour is checked in the browser). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { resolveOutfit, renderOutfitMarkup, layerMarkup, describeOutfit, BANDS } from '../src/engine/renderer.js';
import { TEMPLATES, buildTemplate } from '../src/engine/placeholders.js';
import { mirrorPath, ANCHORS_NORMALIZED } from '../src/engine/mannequin.js';
import { validateManifest } from '../src/engine/asset-validation.js';
import { assetManifest, assetForPose, ORIGINAL_CREDIT } from '../src/data/manifest.js';
import { POSE_SETS, normalizedAnchors } from '../src/data/poses.js';
import { getCuratedOutfits, getCuratedOutfit } from '../src/data/catalogue.js';
import { getColour } from '../src/data/colours.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const fileExists = src => fs.existsSync(path.join(ROOT, 'public', src));
const witch = () => getCuratedOutfit('coven-witch');
const rook = () => getCuratedOutfit('sacrificed-rook');
const z = (r, id, band) => r.layers.find(l => l.itemId === id && (!band || l.band === band))?.z;

/** Run fn with temporary manifest entries, restoring the manifest after. */
function withAssets(entries, fn) {
  const saved = {};
  for (const k of Object.keys(entries)) saved[k] = assetManifest[k];
  Object.assign(assetManifest, entries);
  try { return fn(); } finally {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete assetManifest[k]; else assetManifest[k] = v; }
  }
}

test('every manifest entry and pose variant builds valid placeholder parts', () => {
  for (const [id, a] of Object.entries(assetManifest)) {
    const drawings = [[a.poseSet, a], ...Object.entries(a.poses || {})];
    for (const [poseId, d] of drawings) {
      assert.ok(TEMPLATES[d.template], `${id} ${poseId}: template "${d.template}" exists`);
      const parts = buildTemplate(d.template, d.params);
      assert.ok(parts.length > 0, id);
      for (const p of parts) {
        assert.ok(BANDS.includes(p.band), `${id}: band "${p.band}"`);
        assert.equal(typeof p.order, 'number', id);
        assert.ok(p.shapes.length > 0, `${id}: has shapes`);
        for (const s of p.shapes) assert.ok(typeof s.d === 'string' || typeof s.text === 'string', `${id}: shape has d or text`);
      }
    }
  }
  assert.equal(buildTemplate('no-such-template'), null);
});

test('the real manifest validates and every declared image file exists', () => {
  const r = validateManifest({ fileExists });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
});

test('invalid manifest entries are reported', () => {
  const good = assetManifest['garments/cape-black-floor'];
  const bad = {
    'garments/wrong-id':  { ...good, id: 'garments/other' },
    'garments/bad-src':   { ...good, id: 'garments/bad-src', source: 'svg' },
    'garments/bad-mode':  { ...good, id: 'garments/bad-mode', renderMode: 'stacked' },
    'garments/bad-pose':  { ...good, id: 'garments/bad-pose', poseSet: 'floating-front' },
    'garments/planned':   { ...good, id: 'garments/planned', poseSet: 'standing-side', pose: 'standing', view: 'side' },
    'garments/bad-tpl':   { ...good, id: 'garments/bad-tpl', template: 'nope' },
    'garments/no-credit': { ...good, id: 'garments/no-credit', credit: undefined },
    'garments/licensed':  { ...good, id: 'garments/licensed', credit: { ownership: 'licensed', licence: 'CC BY 4.0' } },
    'garments/bad-anchor':{ ...good, id: 'garments/bad-anchor', transform: { anchor: 'tail', dx: 0 } },
    'garments/img':       { ...good, id: 'garments/img', source: 'image', parts: [
      { id: 'a', band: 'outerwear', src: 'https://example.com/cape.webp', alt: '' },
      { id: 'a', band: 'nowhere', src: '/assets/garments/cape.gif' },
      { id: 'c', band: 'back', src: '/assets/garments/missing-file.webp', alt: '', opacity: 2 },
    ] },
    'looks/procedural':   { ...good, id: 'looks/procedural', category: 'looks', renderMode: 'composite' },
    'garments/no-parts':  { ...good, id: 'garments/no-parts', source: 'image', parts: [] },
  };
  const r = validateManifest({ manifest: bad, fileExists });
  const has = re => assert.ok(r.errors.some(e => re.test(e)), `expected an error matching ${re}`);
  has(/does not match its key/);
  has(/unknown source "svg"/);
  has(/unknown renderMode "stacked"/);
  has(/unknown pose set "floating-front"/);
  has(/"standing-side" is planned/);
  has(/unknown template "nope"/);
  has(/missing credit metadata/);
  has(/non-original assets need credit.author and credit.source/);
  has(/anchor "tail" is not an anchor/);
  has(/must be a local path/);
  has(/duplicate part id/);
  has(/unknown band "nowhere"/);
  has(/must be .webp or .png/);
  has(/alt text must be a string/);
  has(/opacity must be between 0 and 1/);
  has(/file "\/assets\/garments\/missing-file.webp" does not exist/);
  has(/composite assets must be images/);
  has(/composite assets need alt text/);
  has(/image source needs parts/);
  assert.equal(r.valid, false);
});

test('mirrorPath reflects x across the centre line and refuses arcs', () => {
  assert.equal(mirrorPath('M 150 10 L 160 20 H 100 V 30 Z'), 'M 250 10 L 240 20 H 300 V 30 Z');
  assert.equal(mirrorPath('M 150 10 C 140 20 130 30 120 40'), 'M 250 10 C 260 20 270 30 280 40');
  assert.throws(() => mirrorPath('M 0 0 A 5 5 0 1 0 10 10'));
});

test('anchors are normalized to the 0â€“1 canvas for every ready pose set', () => {
  for (const [k, a] of Object.entries(ANCHORS_NORMALIZED)) assert.ok(a.x >= 0 && a.x <= 1 && a.y >= 0 && a.y <= 1, k);
  for (const p of Object.values(POSE_SETS).filter(p => p.status === 'ready')) {
    for (const [k, a] of Object.entries(normalizedAnchors(p.id))) assert.ok(a.x >= 0 && a.x <= 1 && a.y >= 0 && a.y <= 1, `${p.id} ${k}`);
  }
});

test('every curated outfit, in every state, resolves cleanly in band order', () => {
  for (const o of getCuratedOutfits()) {
    for (const state of [undefined, ...(o.states || []).map(s => s.id)]) {
      const r = resolveOutfit(o, { state });
      const tag = `${o.id}${state ? `:${state}` : ''}`;
      assert.deepEqual(r.warnings, [], tag);
      assert.ok(r.layers.some(l => l.itemId === 'base-model'), `${tag}: has base model`);
      const bandIdx = r.layers.map(l => BANDS.indexOf(l.band));
      assert.deepEqual(bandIdx, [...bandIdx].sort((a, b) => a - b), `${tag}: bands backâ†’front`);
      r.layers.forEach((l, i) => assert.equal(l.z, i + 1, `${tag}: z order`));
      for (const it of [...r.outfit.garments, ...r.outfit.structures, ...r.outfit.accessories]) {
        assert.ok(r.layers.some(l => l.itemId === it.id), `${tag}: renders ${it.id}`);
      }
      assert.ok(r.layers.every(l => l.missing || l.pose === r.pose), `${tag}: every layer from one pose set`);
    }
  }
});

test('wings and inner cape panels sit behind the body', () => {
  const crimson = resolveOutfit(getCuratedOutfit('crimson-monarch'));
  assert.ok(z(crimson, 'wings-bat') < z(crimson, 'base-model'));
  const countess = resolveOutfit(getCuratedOutfit('velvet-countess'));
  assert.ok(z(countess, 'cape-black-floor', 'back') < z(countess, 'base-model'));
  assert.ok(z(countess, 'cape-black-floor', 'outerwear') > z(countess, 'gown-velvet-ball'));
});

test('layer ordering for the witch and the structural rook', () => {
  const w = resolveOutfit(witch());
  assert.ok(z(w, 'cape-black-floor', 'back') < z(w, 'base-model'), 'cape back behind body');
  assert.ok(z(w, 'dress-violet-lace') < z(w, 'corset-lace'), 'corset over dress');
  assert.ok(z(w, 'corset-lace') < z(w, 'cape-black-floor', 'outerwear'), 'cape front over corset');
  assert.ok(z(w, 'cape-black-floor', 'outerwear') < z(w, 'hat-witch-classic'), 'hat over cape');
  assert.ok(z(w, 'effect-ground-mist') === w.layers.length, 'effects last');
  const r = resolveOutfit(rook());
  assert.ok(z(r, 'bodysuit-phantom') < z(r, 'tower-rook'), 'tower over base layer');
  assert.ok(z(r, 'tower-rook') < z(r, 'headpiece-rook'), 'headpiece over tower');
  assert.equal(r.layers.find(l => l.itemId === 'tower-rook').band, 'structure');
  const s = resolveOutfit(rook(), { state: 'sacrificed' });
  assert.equal(s.layers.at(-1).itemId, 'effect-rook-debris', 'debris in front');
});

test('footwear goes under a gown hem but over tucked-in legwear', () => {
  const gown = resolveOutfit({ id: 'a', name: 'A', themeId: 'vampire', version: 1, garments: ['gown-velvet-ball', 'heels-satin'], accessories: [] });
  assert.ok(z(gown, 'heels-satin') < z(gown, 'gown-velvet-ball'));
  const suit = resolveOutfit({ id: 'b', name: 'B', themeId: 'ghost', version: 1, garments: ['bodysuit-phantom', 'boots-ghost'], accessories: [] });
  assert.ok(z(suit, 'boots-ghost') > z(suit, 'bodysuit-phantom'));
});

test('colour overrides replace catalogue colours for one piece', () => {
  const heir = resolveOutfit(getCuratedOutfit('last-heir'));
  assert.equal(heir.layers.find(l => l.itemId === 'vest-brocade').colours[0], getColour('plum').hex);
  const w = resolveOutfit(witch());
  assert.equal(w.layers.find(l => l.itemId === 'dress-violet-lace').colours[0], getColour('plum').hex);
});

test('pose compatibility: one pose set per render, separate drawings per pose', () => {
  const s = resolveOutfit(rook(), { state: 'sacrificed' });
  assert.equal(s.pose, 'lying-side');
  assert.deepEqual(s.canvas, { width: 600, height: 400 });
  assert.ok(s.layers.every(l => l.pose === 'lying-side'));
  const mannequin = assetForPose(assetManifest['models/mannequin-standard'], 'lying-side');
  assert.equal(mannequin.template, 'mannequin-lying', 'lying uses its own model, not a rotated standing one');
  assert.match(renderOutfitMarkup(s, 'p'), /viewBox="0 0 600 400"/);

  // Witch has no lying drawings: outlines plus warnings, never misaligned art
  const wl = resolveOutfit(witch(), { pose: 'lying-side' });
  assert.ok(wl.warnings.some(w => /dress-violet-lace: no drawing for pose "lying-side"/.test(w)));
  assert.ok(wl.layers.filter(l => l.missing).length >= 5);
  assert.ok(wl.components.some(c => c.id === 'cape-black-floor' && c.available === false));

  // Planned pose: a single labelled outline
  const back = resolveOutfit(witch(), { pose: 'standing-side' });
  assert.ok(back.warnings.some(w => /planned but has no model/.test(w)));
  assert.equal(back.layers.length, 1);
  assert.equal(back.layers[0].missing, true);

  // Unknown pose falls back to the default with a warning
  const bad = resolveOutfit(witch(), { pose: 'upside-down' });
  assert.equal(bad.pose, 'standing-front');
  assert.ok(bad.warnings.some(w => /Unknown pose set "upside-down"/.test(w)));
});

test('rigid parts are flagged and anchored props are placed on their pose anchor', () => {
  const w = resolveOutfit(witch());
  const broom = w.layers.find(l => l.itemId === 'broom-twig');
  assert.equal(broom.rigid, true);
  assert.equal(broom.animation, null);
  assert.deepEqual([broom.transform.x, broom.transform.y], [POSE_SETS['standing-front'].anchors.handR.x, POSE_SETS['standing-front'].anchors.handR.y]);
  assert.equal(w.layers.find(l => l.itemId === 'cape-black-floor').animation, 'flow');
  const html = renderOutfitMarkup(w, 'r');
  assert.match(html, /data-item="broom-twig"[^>]*data-rigid="true"/);
  assert.match(html, /<g transform="translate\(274 345\) rotate\(6\)/);
  const s = resolveOutfit(rook(), { state: 'sacrificed' });
  const head = s.layers.find(l => l.itemId === 'headpiece-rook');
  assert.equal(head.transform.rotate, -90);
  assert.equal(head.transform.x, POSE_SETS['lying-side'].anchors.crown.x);
  assert.equal(s.layers.find(l => l.itemId === 'tower-rook').rigid, true);
});

test('composite versus layered rendering share the same data', () => {
  const layered = resolveOutfit(witch());
  const composite = resolveOutfit(witch(), { mode: 'composite' });
  assert.equal(composite.mode, 'composite');
  assert.equal(composite.layers.length, layered.layers.length, 'same resolved layers');
  const lHtml = renderOutfitMarkup(layered, 'l');
  const cHtml = renderOutfitMarkup(composite, 'c');
  assert.equal((lHtml.match(/<svg /g) || []).length, layered.layers.length, 'one element per layer');
  assert.equal((cHtml.match(/<svg /g) || []).length, 1, 'one element for the complete look');
  assert.match(cHtml, /data-composite="true"/);
  // Composites are never exposed as removable layers
  const hiddenComposite = resolveOutfit(witch(), { mode: 'composite', hidden: ['cape-black-floor'] });
  assert.ok(hiddenComposite.layers.some(l => l.itemId === 'cape-black-floor'));
  // An unknown mode falls back to layered
  assert.equal(resolveOutfit(witch(), { mode: 'sideways' }).mode, 'layered');
});

test('a complete-look image is used in composite mode when the outfit has one', () => {
  const entry = { id: 'looks/coven-witch', category: 'looks', source: 'image', renderMode: 'composite',
    baseModel: 'mannequin-standard', poseSet: 'standing-front', pose: 'standing', view: 'front',
    alt: 'The Coven Witch, complete look', fallback: { template: 'mannequin', params: {} }, credit: ORIGINAL_CREDIT,
    parts: [{ id: 'full', band: 'base', src: '/assets/looks/coven-witch.webp', alt: 'The Coven Witch, complete look' }] };
  withAssets({ 'looks/coven-witch': entry }, () => {
    const o = { ...witch(), compositeAsset: 'looks/coven-witch' };
    const r = resolveOutfit(o, { mode: 'composite' });
    assert.equal(r.layers.length, 1);
    assert.equal(r.layers[0].kind, 'image');
    const html = renderOutfitMarkup(r, 'i');
    assert.match(html, /<img [^>]*src="\/assets\/looks\/coven-witch.webp"/);
    assert.match(html, /alt="The Coven Witch, complete look"/);
    assert.equal(resolveOutfit(o).layers.length > 1, true, 'layered mode still shows components');
    const flat = resolveOutfit(o, { mode: 'composite', ignoreCompositeAsset: true });
    assert.equal((renderOutfitMarkup(flat, 'f').match(/<svg /g) || []).length, 1, 'fallback flattens layers');
    // The real file doesn't exist, so the validator must flag it
    assert.ok(validateManifest({ manifest: { 'looks/coven-witch': entry }, fileExists }).errors.some(e => /does not exist/.test(e)));
  });
});

test('component visibility removes only that component', () => {
  const all = resolveOutfit(witch());
  const r = resolveOutfit(witch(), { hidden: ['cape-black-floor', 'broom-twig'] });
  assert.ok(!r.layers.some(l => l.itemId === 'cape-black-floor' || l.itemId === 'broom-twig'));
  assert.ok(r.layers.some(l => l.itemId === 'base-model'));
  assert.equal(r.layers.length, all.layers.length - 3, 'cape (two parts) and broom removed');
  assert.ok(r.components.find(c => c.id === 'cape-black-floor').hidden);
  assert.ok(!r.components.find(c => c.id === 'dress-violet-lace').hidden);
  assert.ok(!describeOutfit(r).includes('Floor-Length Black Cape'));
});

test('missing items and assets become visible outlines, not errors', () => {
  const r = resolveOutfit({ id: 'm', name: 'M', themeId: 'vampire', version: 1,
    garments: ['gown-velvet-ball', 'definitely-missing<script>'], accessories: [] });
  assert.ok(r.warnings.some(w => /Unknown catalogue item/.test(w)));
  assert.ok(r.layers.find(l => l.missing));
  const html = renderOutfitMarkup(r, 't');
  assert.match(html, /data-missing="true"/);
  assert.ok(!html.includes('<script>'), 'labels are escaped');
  assert.ok(html.includes('&lt;script&gt;'));
  // An item whose manifest entry has gone missing
  const saved = assetManifest['garments/heels-satin'];
  delete assetManifest['garments/heels-satin'];
  try {
    const m = resolveOutfit({ id: 'n', name: 'N', themeId: 'vampire', version: 1, garments: ['gown-velvet-ball', 'heels-satin'], accessories: [] });
    assert.ok(m.warnings.some(w => /heels-satin: asset "garments\/heels-satin" is not in the manifest/.test(w)));
    assert.ok(m.layers.some(l => l.itemId === 'heels-satin' && l.missing));
  } finally { assetManifest['garments/heels-satin'] = saved; }
});

test('image layers render as lazy <img> with a procedural fallback', () => {
  const html = layerMarkup({ kind: 'image', itemId: 'x', slot: 'main', band: 'main', z: 3, key: 'x:0', src: '/assets/garments/x.webp', animation: 'sway', origin: '50% 44%' }, 'u');
  assert.match(html, /^<img class="costume-layer"/);
  assert.match(html, /data-layer-key="x:0"/);
  assert.match(html, /data-animation="sway"/);
  assert.match(html, /alt=""/);
  assert.match(html, /loading="lazy"/);
  const cape = assetManifest['garments/cape-black-floor'];
  withAssets({ 'garments/cape-black-floor': { ...cape, source: 'image', parts: [
    { id: 'back', band: 'back', src: '/assets/garments/cape-black-floor.back.webp', alt: '' },
    { id: 'front', band: 'outerwear', src: '/assets/garments/cape-black-floor.front.webp', alt: '', opacity: 0.9 },
  ] } }, () => {
    const r = resolveOutfit(getCuratedOutfit('velvet-countess'));
    const parts = r.layers.filter(l => l.itemId === 'cape-black-floor');
    assert.deepEqual(parts.map(p => p.band), ['back', 'outerwear']);
    assert.ok(parts.every(p => p.kind === 'image' && p.fallback.template === 'cape'));
    assert.ok(z(r, 'cape-black-floor', 'back') < z(r, 'base-model'), 'raster back part still behind the body');
    assert.match(renderOutfitMarkup(r, 'img'), /opacity:0.9/);
  });
});

test('construction details render, and rigid builds get no fabric folds', () => {
  const html = renderOutfitMarkup(resolveOutfit(witch()), 'd');
  assert.match(html, /stroke-dasharray="2.6 2"/, 'stitched seams');
  assert.match(html, /clip-path="url\(#/, 'edge thickness');
  assert.match(html, /<pattern id="[^"]+"/, 'material textures');
  const tower = renderOutfitMarkup(resolveOutfit({ id: 't', name: 'T', concept: 'check', version: 1,
    garments: ['bodysuit-phantom'], structures: ['tower-rook'], accessories: [] }), 't');
  const towerSvg = tower.slice(tower.indexOf('data-item="tower-rook"'));
  assert.ok(!/stroke-width="4.5"[^>]*translate/.test(towerSvg.slice(0, towerSvg.indexOf('</svg>'))), 'no folds on the rigid tower');
});

test('markup is well formed for every curated outfit', () => {
  for (const o of getCuratedOutfits()) {
    const r = resolveOutfit(o);
    const html = renderOutfitMarkup(r, `p-${o.id}`);
    assert.ok(!/undefined|NaN/.test(html), `${o.id}: no undefined/NaN`);
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length, `${o.id}: def ids unique`);
    assert.equal((html.match(/<svg /g) || []).length, r.layers.length, `${o.id}: one svg per layer`);
    assert.match(describeOutfit(r), new RegExp(`^${o.name}`));
  }
  assert.match(describeOutfit(resolveOutfit(rook(), { state: 'sacrificed' })), /Chess concept, Sacrificed state/);
});
