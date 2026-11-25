/**
 * KIROWEEN — Canvas hit testing (pure, no DOM)
 *
 * hitTest(resolved, x, y, opts) returns the item id of the topmost painted
 * component at a canvas point, or null for background or bare mannequin.
 *
 * What counts as painted
 *   - fill shapes (flat, fabric, and closure fills)
 *   - opacity >= MIN_OPACITY (a faint gap shadow still belongs to the garment)
 * What is ignored
 *   - strokes without fill, text labels, seam/fold/hem details
 *   - the base model, effects band, composite, missing and hidden layers
 * Image layers use the bounds of their procedural fallback template, since
 * the raster itself cannot be sampled without a DOM.
 */

import { flatten, matrixOf, invertMatrix, pointInContours } from './geometry.js';
import { buildTemplate } from './placeholders.js';

export const MIN_OPACITY = 0.2;
const DETAIL_KINDS = new Set(['seam', 'fold', 'hem']);

function isPainted(s) {
  if (!s || typeof s.d !== 'string' || s.text) return false;
  if (s.kind && (DETAIL_KINDS.has(s.kind) || s.kind !== 'closure')) return false;
  if (s.stroke && !s.fill) return false;
  if (s.fill === 'none') return false;
  if (typeof s.opacity === 'number' && s.opacity < MIN_OPACITY) return false;
  return true;
}

function fallbackShapes(layer) {
  const fb = layer.fallback;
  const parts = fb && buildTemplate(fb.template, fb.params);
  if (!parts || !parts.length) return [];
  const p = parts.find(x => x.band === fb.band) || parts[0];
  return p.shapes || [];
}

function layerHit(layer, x, y) {
  const inv = invertMatrix(matrixOf(layer.transform));
  if (!inv) return false;
  const lx = inv[0] * x + inv[2] * y + inv[4];
  const ly = inv[1] * x + inv[3] * y + inv[5];
  const shapes = layer.kind === 'image' ? fallbackShapes(layer) : layer.shapes || [];
  for (const s of shapes) {
    if (!isPainted(s)) continue;
    if (pointInContours(flatten(s.d), lx, ly)) return true;
  }
  return false;
}

/**
 * @param {object} resolved  result of resolveOutfit
 * @param {number} x canvas x
 * @param {number} y canvas y
 * @param {{ hidden?: Iterable<string> }} [opts]
 * @returns {string|null}
 */
export function hitTest(resolved, x, y, opts = {}) {
  try {
    if (!resolved || !Array.isArray(resolved.layers) || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    const hidden = new Set(opts?.hidden || []);
    const layers = [...resolved.layers].sort((a, b) => (b.z || 0) - (a.z || 0));
    for (const l of layers) {
      if (!l || l.itemId === 'base-model' || l.band === 'effects' || l.missing || l.composite || hidden.has(l.itemId)) continue;
      if (layerHit(l, x, y)) return l.itemId;
    }
    return null;
  } catch {
    return null;
  }
}
