import test from 'node:test';
import assert from 'node:assert/strict';

import { createPainter, hexToRgb, luminance } from '../src/engine/paint.js';
import { layerMarkup } from '../src/engine/renderer.js';
import { materials, getMaterial } from '../src/data/materials.js';

// ── helpers ─────────────────────────────────────────────────

const SHAPE = 'M 10 10 L 90 10 L 90 90 L 10 90 Z';
const COLOURS = ['#7a1230', '#1f3a6e', '#2d5a3d', '#d8c070', '#444444'];

const baseMat = { id: 't', label: 't', finish: 'matte', drape: 'soft', foldStyle: 'soft', thickness: 0 };

function layerOf(material, shapes) {
  return {
    kind: 'svg', itemId: 'x', slot: 'main', band: 'main', cls: 'garment', rigid: false, z: 1,
    colours: ['#7a1230', '#222222', '#dddddd'], material, shapes, canvas: { width: 100, height: 100 },
  };
}
const render = (material, shapes) => layerMarkup(layerOf(material, shapes), 'u');
const bodyOf = markup => markup.slice(markup.indexOf('</defs>'));
const fabricShape = (extra = {}) => ({ d: SHAPE, fill: 'c1', fabric: true, ...extra });

const tags = (markup, name) => [...markup.matchAll(new RegExp(`<${name}\\b[^>]*?/?>`, 'g'))].map(m => m[0]);
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];

function gradientStops(hex, material) {
  const p = createPainter('g');
  p.fabric(hex, material);
  return tags(p.defs(), 'stop').map(t => ({ offset: +attr(t, 'offset'), colour: attr(t, 'stop-color') }));
}
const saturation = hex => {
  const [r, g, b] = hexToRgb(hex);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
};

/** Render one fold shape and return its stroke paths as comparable numbers. */
function foldStrokes(material, strength) {
  const out = render(material, [{ d: 'M 20 20 L 20 80', kind: 'fold', on: 'c1', ...(strength != null && { strength }) }]);
  return tags(out, 'path').map(t => ({
    width: +attr(t, 'stroke-width'),
    opacity: +attr(t, 'opacity'),
    dx: +(attr(t, 'transform')?.match(/translate\(([-\d.]+)/)?.[1] ?? 0),
    stroke: attr(t, 'stroke'),
  }));
}

// ── velvet gradient (3.1) ───────────────────────────────────

const velvet = getMaterial('velvet');
const satin = getMaterial('satin');
const vinyl = getMaterial('vinyl');

test('velvet gradient: edges are lighter and greyer than the deep interior', () => {
  for (const hex of COLOURS) {
    const stops = gradientStops(hex, velvet);
    const edge = [stops.find(s => s.offset === 0), stops.find(s => s.offset === 1)];
    const interior = stops.filter(s => s.offset >= 0.3 && s.offset <= 0.6);
    assert.ok(interior.length >= 2, 'has interior stops');
    for (const e of edge) {
      for (const i of interior) {
        assert.ok(luminance(e.colour) > luminance(i.colour), `${hex}: edge ${e.colour} lighter than interior ${i.colour}`);
      }
      if (saturation(hex) > 0.05) assert.ok(saturation(e.colour) < saturation(hex), `${hex}: edge ${e.colour} is greyer than the base colour`);
    }
  }
});

test('velvet gradient: no narrow specular band', () => {
  for (const hex of COLOURS) {
    const profile = g => g.map(s => luminance(s.colour));
    const v = gradientStops(hex, velvet);
    // no interior stop is brighter than both neighbours (that would be a highlight band)
    const lum = profile(v);
    for (let i = 1; i < lum.length - 1; i++) {
      assert.ok(!(lum[i] > lum[i - 1] && lum[i] > lum[i + 1]), `${hex}: stop ${v[i].offset} forms a highlight peak`);
    }
    // steepest lightness change per unit offset is gentler than satin and vinyl
    const slope = g => {
      const l = profile(g);
      return Math.max(...l.slice(1).map((x, i) => Math.abs(x - l[i]) / (g[i + 1].offset - g[i].offset)));
    };
    assert.ok(slope(v) < slope(gradientStops(hex, satin)), `${hex}: velvet slope below satin`);
    assert.ok(slope(v) < slope(gradientStops(hex, vinyl)), `${hex}: velvet slope below vinyl`);
  }
});

test('velvet material has no texture pattern, its look comes from the gradient', () => {
  assert.equal(velvet.texture, undefined);
  assert.equal(createPainter('t').texture('#7a1230', velvet), null);
});

// ── velvet rim (3.2) ────────────────────────────────────────

const clipped = markup => tags(markup, 'path').filter(t => attr(t, 'clip-path'));

test('rim: true draws one extra edge stroke clipped to the shape, rim: false does not', () => {
  const withRim = render({ ...baseMat, finish: 'velvet', rim: true }, [fabricShape()]);
  const noRim = render({ ...baseMat, finish: 'velvet', rim: false }, [fabricShape()]);

  assert.equal(clipped(noRim).length, 0);
  const [rim] = clipped(withRim);
  assert.equal(clipped(withRim).length, 1);

  assert.equal(attr(rim, 'fill'), 'none');
  assert.ok(+attr(rim, 'stroke-width') > 0);
  assert.equal(attr(rim, 'd'), SHAPE);

  // the referenced clipPath exists and has the same outline as the shape
  const id = attr(rim, 'clip-path').match(/url\(#([^)]+)\)/)[1];
  const clip = withRim.match(new RegExp(`<clipPath id="${id}"><path d="([^"]*)"/></clipPath>`));
  assert.ok(clip, 'clipPath defined in <defs>');
  assert.equal(clip[1], SHAPE);

  // rim colour is lighter than the base colour
  assert.ok(luminance(attr(rim, 'stroke')) > luminance('#7a1230'));
});

test('catalogue: only velvet has a rim', () => {
  assert.deepEqual(materials.filter(m => m.rim).map(m => m.id), ['velvet']);
});

// ── fold styles (3.3, 3.4) ──────────────────────────────────

const STYLES = ['velvet', 'specular', 'hard', 'soft', 'creased'];
const foldMat = style => ({ ...baseMat, drape: 'soft', foldStyle: style });

test('each foldStyle emits two stroked paths with its own widths, opacities and offsets', () => {
  const signatures = new Map();
  for (const style of STYLES) {
    const strokes = foldStrokes(foldMat(style));
    assert.equal(strokes.length, 2, `${style} has a shadow and a highlight stroke`);
    signatures.set(style, JSON.stringify(strokes.map(s => [s.width, s.opacity, s.dx])));
  }
  assert.equal(new Set(signatures.values()).size, STYLES.length, 'style signatures are pairwise distinct');
});

test('foldStyle character: widths and highlights match the material family', () => {
  const [vShadow, vGlow] = foldStrokes(foldMat('velvet'));
  assert.ok(vShadow.width >= 6, 'velvet trough is wide');
  assert.ok(vGlow.width > foldStrokes(foldMat('specular'))[1].width, 'velvet glow is broader than a satin streak');
  assert.ok(vGlow.dx > 0);

  const [, sHi] = foldStrokes(foldMat('specular'));
  assert.ok(sHi.width <= 1.2, 'satin streak is narrow');
  assert.ok(sHi.opacity > vGlow.opacity * 0.9 || sHi.opacity >= 0.5, 'satin streak is bright');

  const [, hHi] = foldStrokes(foldMat('hard'));
  assert.equal(hHi.stroke, '#ffffff', 'vinyl streak is pure white');

  const [cShadow, cHi] = foldStrokes(foldMat('creased'));
  assert.ok(cShadow.width < 2 && cHi.width < 2, 'leather creases are thin');

  const [soShadow, soHi] = foldStrokes(foldMat('soft'));
  assert.ok(soHi.opacity < soShadow.opacity, 'soft folds are shadow-led');
  assert.notEqual(soHi.stroke, '#ffffff');
});

test('foldStyle none emits no fold markup', () => {
  assert.equal(foldStrokes({ ...baseMat, foldStyle: 'none' }).length, 0);
});

test('drape rigid emits no fold markup whatever the foldStyle', () => {
  for (const style of [...STYLES, 'none']) {
    assert.equal(foldStrokes({ ...baseMat, drape: 'rigid', foldStyle: style }).length, 0, style);
  }
  for (const m of materials.filter(m => m.drape === 'rigid')) {
    assert.equal(foldStrokes(m).length, 0, m.id);
  }
});

test('fold strength and drape scale the opacity, structured drape folds less than fluid', () => {
  const strong = foldStrokes(foldMat('specular'), 1)[0].opacity;
  const weak = foldStrokes(foldMat('specular'), 0.5)[0].opacity;
  assert.ok(weak < strong);
  const fluid = foldStrokes({ ...foldMat('specular'), drape: 'fluid' })[0].opacity;
  const structured = foldStrokes({ ...foldMat('specular'), drape: 'structured' })[0].opacity;
  assert.ok(structured < fluid);
});

test('catalogue materials map to their declared fold style', () => {
  for (const m of materials) {
    const strokes = foldStrokes(m);
    if (m.drape === 'rigid' || m.foldStyle === 'none') assert.equal(strokes.length, 0, m.id);
    else assert.equal(strokes.length, 2, m.id);
  }
});

// ── lace cut-work (3.7) ─────────────────────────────────────

const lace = getMaterial('lace');

test('lace: opaque backing, then cut-work pattern over it', () => {
  const out = render(lace, [fabricShape()]);
  const [base, over] = tags(bodyOf(out), 'path');

  // backing: gradient fill, fully opaque, drawn first
  assert.match(attr(base, 'fill'), /^url\(#/);
  assert.equal(attr(base, 'fill-opacity'), '1');

  // pattern overlay references a <pattern> in defs and comes after the backing
  const patId = attr(over, 'fill').match(/url\(#([^)]+)\)/)[1];
  assert.ok(out.indexOf(`id="${patId}"`) < out.indexOf(over), 'pattern defined in defs');
  assert.match(out, new RegExp(`<pattern id="${patId}" width="16" height="16"`));
  assert.ok(+attr(over, 'opacity') < 1, 'pattern is a partial overlay');
});

test('lace pattern: dark openings and lighter raised cord outlines', () => {
  const hex = '#7a1230';
  const p = createPainter('l');
  p.laceCutwork(hex);
  const defs = p.defs();
  const paths = tags(defs, 'path');
  const circles = tags(defs, 'circle');

  const filled = paths.filter(t => attr(t, 'fill') !== 'none');
  const cords = paths.filter(t => attr(t, 'fill') === 'none');
  assert.ok(filled.length >= 1 && circles.length >= 2, 'cut-out openings exist');
  assert.ok(cords.length >= 2, 'cord outlines exist');

  for (const t of [...filled, ...circles]) {
    assert.ok(luminance(attr(t, 'fill')) < luminance(hex), 'openings are darker than the cloth');
  }
  for (const t of cords) {
    assert.ok(luminance(attr(t, 'stroke')) > luminance(hex), 'cord is lighter than the cloth');
    assert.ok(+attr(t, 'stroke-width') < 1, 'cord is thin');
  }
});

test('lace backing stays opaque for every colour, and other textures get no cut-work', () => {
  for (const hex of COLOURS) {
    const out = render(lace, [fabricShape({ fill: hex })]);
    assert.equal(attr(tags(bodyOf(out), 'path')[0], 'fill-opacity'), '1', hex);
  }
  const wool = render(getMaterial('wool'), [fabricShape()]);
  assert.doesNotMatch(wool, /width="16" height="16"/);
  assert.match(wool, /<pattern/);
});
