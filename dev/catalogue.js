/**
 * KIROWEEN — Catalogue check page (development only)
 * Validation report, the two reference costumes in the full viewer, every
 * curated outfit, one combination per category, an alignment sheet per pose
 * set, composite vs layered, colour overrides, and missing-asset fallbacks.
 */

import '../src/styles/fonts.css';
import '../src/styles/global.css';
import { createGarmentPreview } from '../src/components/garment-preview.js';
import { renderOutfit } from '../src/engine/renderer.js';
import { validateManifest } from '../src/engine/asset-validation.js';
import { assetManifest, assetForPose } from '../src/data/manifest.js';
import { POSE_SETS } from '../src/data/poses.js';
import {
  validateCatalogue, getCuratedOutfits, getCuratedOutfit, getThemes, getAllItems,
  getItemsForTheme, getCompatibleItems, getAsset, listOf, slotOf,
} from './catalogue-helpers.js';

const root = document.getElementById('check');

const style = document.createElement('style');
style.textContent = `
  body { background: #0b0614; color: #ecdff5; }
  .check { max-width: 1400px; margin: 0 auto; padding: 32px 24px 80px; font-family: var(--font-body); }
  .check h1 { font-family: var(--font-display); font-size: 2.4rem; margin-bottom: 8px; }
  .check h2 { font-family: var(--font-editorial); font-size: 1.6rem; margin: 40px 0 6px; }
  .check p.note { color: var(--color-text-muted); font-size: .9rem; margin-bottom: 16px; }
  .report { padding: 14px 16px; border-radius: 10px; font-size: .9rem; line-height: 1.6; margin-bottom: 8px; }
  .report.ok { background: rgba(61,186,122,.12); border: 1px solid rgba(61,186,122,.5); }
  .report.bad { background: rgba(224,64,64,.12); border: 1px solid rgba(224,64,64,.6); }
  .grid { display: grid; gap: 18px; grid-template-columns: repeat(auto-fill, minmax(var(--min, 180px), 1fr)); }
  .refs { display: grid; gap: 32px; }
  .cell small { display: block; margin-top: 6px; color: var(--color-text-secondary); font-size: .75rem; line-height: 1.35; }
  .anchors { position: absolute; inset: 0; pointer-events: none; z-index: 999; width: 100%; height: 100%; }
`;
document.head.appendChild(style);

const h = (tag, attrs = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), attrs);
  el.append(...kids);
  return el;
};

function anchorOverlay(poseId) {
  const pose = POSE_SETS[poseId];
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${pose.canvas.width} ${pose.canvas.height}`);
  svg.setAttribute('class', 'anchors');
  for (const a of Object.values(pose.anchors)) {
    const c = document.createElementNS(ns, 'circle');
    Object.entries({ cx: a.x, cy: a.y, r: 3.5, fill: '#ff3b6b', stroke: '#fff', 'stroke-width': 1 }).forEach(([k, v]) => c.setAttribute(k, v));
    svg.appendChild(c);
  }
  return svg;
}

function cell(outfit, label, opts = {}) {
  const host = h('div', { className: 'cell' });
  const { element, warnings } = renderOutfit(outfit, null, opts);
  host.dataset.warnings = String(warnings.length);
  if (opts.anchors) element.appendChild(anchorOverlay(opts.pose || 'standing-front'));
  host.append(element, h('small', { textContent: label }));
  return host;
}

const section = (title, note, min) => {
  const grid = h('div', { className: 'grid' });
  if (min) grid.style.setProperty('--min', min);
  root.append(h('h2', { textContent: title }), h('p', { className: 'note', textContent: note }), grid);
  return grid;
};

const report = (title, r, extra = '') => {
  const box = h('div', { className: `report ${r.valid ? 'ok' : 'bad'}` });
  box.innerHTML = `<strong>${title}: ${r.valid ? 'valid' : 'has errors'}</strong>${extra}`
    + `<br>errors: ${r.errors.length} · warnings: ${r.warnings.length}`
    + [...r.errors, ...r.warnings].map(e => `<br>• ${e.replace(/</g, '&lt;')}`).join('');
  return box;
};

// ── 1. Validation ──────────────────────────────────────────
const v = validateCatalogue();
const m = validateManifest();
root.append(
  h('h1', { textContent: 'Catalogue check' }),
  h('p', { className: 'note', textContent: 'Development only. Costume data, pose sets, asset manifest and procedural rendering. Procedural art is illustration, not photography.' }),
  report('Catalogue', v, '<br>' + Object.entries(v.counts).map(([k, n]) => `${k}: ${n}`).join(' · ')),
  report('Asset manifest', m),
);

// ── 2. Reference costumes in the full viewer ───────────────
const refs = h('div', { className: 'refs' });
root.append(h('h2', { textContent: 'Reference costumes' }),
  h('p', { className: 'note', textContent: 'The Coven Witch (layered garments) and The Sacrificed Rook (rigid structure with an alternate lying state), with every viewer control enabled.' }),
  refs);
const previews = [];
for (const id of ['coven-witch', 'sacrificed-rook', 'nocturne-count', 'midnight-vanguard']) {
  const p = createGarmentPreview(getCuratedOutfit(id), { caption: true, controls: true });
  p.element.dataset.reference = id;
  previews.push(p);
  refs.append(p.element);
}
window.__previews = previews;

// ── 3. Curated outfits ─────────────────────────────────────
const featured = section('Featured outfits', 'Every curated look through the minimal preview (no controls).', '200px');
for (const o of getCuratedOutfits()) {
  const p = createGarmentPreview(o, { caption: true });
  p.element.dataset.outfit = o.id;
  p.element.dataset.warnings = String(p.warnings.length);
  featured.append(p.element);
}

// ── 4. One combination per category ────────────────────────
const sampleGrid = section('One combination per category', 'First main garment plus the first compatible footwear, outerwear, headwear and effect for each category. A coverage check, not the Stage 3 generator; see each category\'s visualGaps for what is still missing.', '170px');
for (const t of getThemes()) {
  const main = getItemsForTheme(t.id, { slot: 'main' })[0];
  if (!main) { sampleGrid.append(h('p', { className: 'note', textContent: `${t.name}: no main garment` })); continue; }
  const opts = getCompatibleItems(main.id, { themeId: t.id });
  const pick = s => (opts[s] || [])[0];
  const garments = [main, pick('footwear'), pick('outerwear')].filter(Boolean).map(i => ({ id: i.id }));
  const accessories = [pick('head'), pick('effect')].filter(Boolean).map(i => ({ id: i.id }));
  sampleGrid.append(cell({ id: `sample-${t.id}`, name: t.name, themeId: t.id, version: 1, garments, accessories },
    `${t.name}: ${[...garments, ...accessories].map(x => x.id).join(', ')}. Gaps: ${t.visualGaps.join('; ')}`));
}

// ── 5. Alignment sheets, one per ready pose set ────────────
for (const poseId of Object.keys(POSE_SETS).filter(id => POSE_SETS[id].status === 'ready')) {
  const grid = section(`Alignment sheet: ${POSE_SETS[poseId].label}`,
    'Every asset with a drawing for this pose set, alone on the base model. Red dots are the pose anchors all art is drawn against.',
    poseId === 'standing-front' ? '150px' : '240px');
  grid.append(cell({ id: `base-${poseId}`, name: 'Base model', version: 1, concept: 'check', garments: [], accessories: [] }, 'models/mannequin-standard', { anchors: true, pose: poseId }));
  for (const item of getAllItems()) {
    if (!assetForPose(getAsset(item.asset), poseId)) continue;
    const o = { id: `solo-${item.id}`, name: item.name, version: 1, concept: 'check', garments: [], structures: [], accessories: [] };
    o[listOf(item)] = [{ id: item.id }];
    grid.append(cell(o, `${item.asset} (${slotOf(item)})`, { anchors: true, pose: poseId }));
  }
}

// ── 6. Complete look vs components ─────────────────────────
const modes = section('Complete look vs components', 'Same data, two render modes. Composite flattens every layer into one element; layered keeps each component separate.', '200px');
const witch = getCuratedOutfit('coven-witch');
modes.append(
  cell(witch, 'Composite (one element)', { mode: 'composite' }),
  cell(witch, 'Layered (one element per component)', { mode: 'layered' }),
  cell(witch, 'Layered, cape and broom hidden', { mode: 'layered', hidden: ['cape-black-floor', 'broom-twig'] }),
);

// ── 7. Colour overrides ────────────────────────────────────
const colourGrid = section('Colour overrides', 'The same Velvet Countess with per-piece colour overrides: the customisation hook for Stage 3.', '180px');
const countess = getCuratedOutfit('velvet-countess');
const variants = [
  ['Catalogue colours', {}],
  ['Emerald and gold', { 'gown-velvet-ball': ['emerald', 'gold'], 'cape-black-floor': ['black', 'emerald'] }],
  ['Midnight and silver', { 'gown-velvet-ball': ['midnight', 'silver'], 'cape-black-floor': ['charcoal', 'lavender'] }],
  ['Pumpkin and black', { 'gown-velvet-ball': ['orange', 'black'], 'cape-black-floor': ['black', 'orange'] }],
];
for (const [label, over] of variants) {
  const o = { ...countess, garments: countess.garments.map(g => (over[g.id] ? { ...g, colours: over[g.id] } : g)) };
  colourGrid.append(cell(o, label));
}

// ── 8. Missing assets and unavailable poses ────────────────
const missingGrid = section('Missing asset handling', 'Each case should show an outline or placeholder, never a broken image, and log a console warning.', '180px');
missingGrid.append(cell({ id: 'm1', name: 'Unknown item', themeId: 'vampire', version: 1,
  garments: [{ id: 'gown-velvet-ball' }, { id: 'no-such-cape' }], accessories: [] }, 'Unknown catalogue item → dashed outline'));
missingGrid.append(cell(witch, 'Planned pose (standing-back) → labelled outline', { pose: 'standing-back' }));
missingGrid.append(cell(witch, 'Lying pose without witch drawings → outlines', { pose: 'lying-side' }));

// Simulate a raster asset whose files are missing (dev page only; restored right after).
const key = 'garments/cape-crimson-royal';
const original = assetManifest[key];
assetManifest[key] = { ...original, source: 'image', parts: [
  { id: 'back', band: 'back', src: '/assets/garments/does-not-exist.back.webp', alt: '' },
  { id: 'front', band: 'outerwear', src: '/assets/garments/does-not-exist.front.webp', alt: '' },
] };
const broken = cell({ id: 'm2', name: 'Broken image', themeId: 'vampire', version: 1,
  garments: [{ id: 'gown-brocade-court' }, { id: 'cape-crimson-royal' }], accessories: [] }, 'Image fails to load → procedural fallback');
broken.id = 'broken-image-case';
missingGrid.append(broken);
assetManifest[key] = original;

window.__catalogueCheck = { valid: v.valid && m.valid, errors: v.errors.length + m.errors.length,
  warnings: v.warnings.length + m.warnings.length, stages: document.querySelectorAll('.costume-stage').length };
