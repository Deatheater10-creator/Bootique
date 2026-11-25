/**
 * KIROWEEN — Silhouette markers
 *
 * Pure measurement of declared outfit markers against resolved layers.
 * No DOM access. Never throws: geometry problems become `skipped` results.
 */

import { flatten, unionBounds, matrixOf, applyMatrix } from './geometry.js';
import { bodyOf } from './mannequin.js';

/** Canvas units a feature must clear its reference by (about 2 px at thumbnail size). */
export const MARKER_MARGIN = 7;

export const MARKER_RULES = ['top-above', 'bottom-below', 'wider-than',
  'beyond-torso-both-sides', 'inside', 'covers'];

const DEFAULT_MARKER_POSE = 'standing-front';
const fmt = n => +n.toFixed(1);

/** Bounds of a path after the layer transform, or null when unsupported. */
function transformedBounds(d, m) {
  const contours = flatten(d);
  if (!contours.length) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of contours) for (const p of c) {
    const [x, y] = applyMatrix(m, p);
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  return minX === Infinity ? null : { minX, minY, maxX, maxY };
}

/** Fabric and flat-fill shapes of a layer, with bounds in pose space. */
function layerShapes(layer) {
  const m = matrixOf(layer.transform);
  const out = [];
  for (const s of layer.shapes || []) {
    if (!s || s.text || s.kind || s.stroke || typeof s.d !== 'string') continue;
    if (s.opacity != null && s.opacity < 0.5) continue; // shadows
    out.push({ shape: s, bounds: transformedBounds(s.d, m) });
  }
  return out;
}

function boundsOfPath(d) {
  return transformedBounds(d, [1, 0, 0, 1, 0, 0]);
}

/** Reference extents for a pose; null entries when not derivable. */
function referenceBounds(ref, pose) {
  const a = pose?.anchors || {};
  const body = bodyOf(pose?.id);
  switch (ref) {
    case 'head': return body?.head ? boundsOfPath(body.head) : null;
    case 'torso': return body?.torso ? boundsOfPath(body.torso) : null;
    case 'shoulders': {
      const l = a.shoulderL, r = a.shoulderR;
      if (!l || !r) return null;
      return { minX: Math.min(l.x, r.x), maxX: Math.max(l.x, r.x), minY: Math.min(l.y, r.y), maxY: Math.max(l.y, r.y) };
    }
    case 'hips': {
      const h = a.hip;
      if (!h || !Number.isFinite(h.halfWidth)) return null;
      return { minX: h.x - h.halfWidth, maxX: h.x + h.halfWidth, minY: h.y, maxY: h.y };
    }
    default: return null;
  }
}

class Skip extends Error {}

function measure(marker, layers, pose, hidden) {
  if (!MARKER_RULES.includes(marker.rule)) throw new Skip(`unknown rule "${marker.rule}"`);
  const own = layers.filter(l => l.itemId === marker.item);
  if (!own.length) throw new Skip('item is not in the outfit');
  if (hidden.has(marker.item)) throw new Skip('item is hidden');
  if (own.some(l => l.missing)) throw new Skip('item is drawn as a missing outline');
  const parts = own.flatMap(layerShapes);
  if (!parts.length) throw new Skip('item has no measurable shapes');
  if (parts.some(p => !p.bounds)) throw new Skip('item has a path that cannot be measured');
  const b = unionBounds(parts.map(p => p.bounds));
  if (!b) throw new Skip('item has no measurable shapes');

  const anchor = name => {
    const a = pose?.anchors?.[name];
    if (!a || !Number.isFinite(a.x) || !Number.isFinite(a.y)) throw new Skip(`unknown anchor "${name}"`);
    return a;
  };
  const ref = name => {
    const r = referenceBounds(name, pose);
    if (!r) throw new Skip(`reference "${name}" is not available for this pose`);
    return r;
  };
  const M = MARKER_MARGIN;

  switch (marker.rule) {
    case 'top-above': {
      const y = anchor(marker.anchor).y;
      return { ok: b.minY <= y - M, detail: `top ${fmt(b.minY)}, needs <= ${fmt(y - M)}` };
    }
    case 'bottom-below': {
      const y = anchor(marker.anchor).y;
      return { ok: b.maxY >= y + M, detail: `bottom ${fmt(b.maxY)}, needs >= ${fmt(y + M)}` };
    }
    case 'wider-than': {
      const r = ref(marker.ref);
      const w = b.maxX - b.minX, need = r.maxX - r.minX + 2 * M;
      return { ok: w >= need, detail: `width ${fmt(w)}, needs >= ${fmt(need)}` };
    }
    case 'beyond-torso-both-sides': {
      const t = ref('torso');
      return {
        ok: b.minX <= t.minX - M && b.maxX >= t.maxX + M,
        detail: `x ${fmt(b.minX)}..${fmt(b.maxX)}, needs <= ${fmt(t.minX - M)} and >= ${fmt(t.maxX + M)}`,
      };
    }
    case 'inside': {
      const r = ref(marker.ref);
      const ok = b.minX >= r.minX + M && b.maxX <= r.maxX - M && b.minY >= r.minY + M && b.maxY <= r.maxY - M;
      return { ok, detail: `bounds ${fmt(b.minX)},${fmt(b.minY)}..${fmt(b.maxX)},${fmt(b.maxY)} must sit ${M} inside ${marker.ref}` };
    }
    case 'covers': {
      const a = anchor(marker.anchor);
      const r = ref(marker.within);
      const tol = Number.isFinite(marker.tolerance) ? marker.tolerance : 0;
      const contains = a.x >= b.minX && a.x <= b.maxX && a.y >= b.minY && a.y <= b.maxY;
      const within = b.minX >= r.minX - tol && b.maxX <= r.maxX + tol && b.minY >= r.minY - tol && b.maxY <= r.maxY + tol;
      return {
        ok: contains && within,
        detail: contains
          ? (within ? `covers ${marker.anchor}` : `extends more than ${tol} beyond ${marker.within}`)
          : `does not cover ${marker.anchor}`,
      };
    }
  }
  throw new Skip(`unknown rule "${marker.rule}"`);
}

/**
 * @param {object[]} markers  outfit.silhouetteMarkers
 * @param {object[]} layers   resolved layers (after sort)
 * @param {object} pose       pose set record
 * @param {{hidden?:Set<string>}} [ctx]
 * @returns {{id:string,label:string,ok:boolean,skipped?:string,detail:string}[]}
 */
export function evaluateMarkers(markers, layers, pose, ctx = {}) {
  const hidden = ctx?.hidden instanceof Set ? ctx.hidden : new Set(ctx?.hidden || []);
  const out = [];
  for (const marker of Array.isArray(markers) ? markers : []) {
    if (!marker) continue;
    if ((marker.pose || DEFAULT_MARKER_POSE) !== pose?.id) continue; // other poses skip silently
    const id = String(marker.id ?? ''), label = String(marker.label ?? marker.id ?? '');
    try {
      const { ok, detail } = measure(marker, Array.isArray(layers) ? layers : [], pose, hidden);
      out.push({ id, label, ok, detail });
    } catch (e) {
      const reason = e instanceof Skip ? e.message : `could not be measured (${e?.message || e})`;
      out.push({ id, label, ok: true, skipped: reason, detail: reason });
    }
  }
  return out;
}
