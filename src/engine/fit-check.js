/**
 * KIROWEEN — Fit check
 *
 * Measures the garments of a resolved outfit against the mannequin anchors
 * and the pose canvas. Pure: no DOM, never throws. A garment that cannot be
 * measured becomes a failed check with id `<item>:error`; a garment with no
 * measurable fabric shapes (image layers, missing outlines) is skipped.
 *
 * Profiles are authored from the current template geometry (standing-front)
 * and are keyed by catalogue item id. They record design intent, so the check
 * detects drift when templates, anchors or outlines change. Items without a
 * profile get the bounds check only. Standing-front uses FIT_PROFILES; other
 * poses use FIT_PROFILES_BY_POSE.
 *
 * Profile fields
 *   neckline  { anchor, dy }  top edge (minY) should sit at anchor.y + dy
 *   hem       { anchor, dy }  lowest edge (maxY) should sit at anchor.y + dy
 *   waist     boolean         narrowest span between bust and hip anchors
 *                             must fall within tolerance of waist.y
 *   contacts  string[]        pose contact ids the garment must touch
 */

import { flatten, matrixOf, applyMatrix, distanceToContours, scanExtent } from './geometry.js';
import { getPoseSet } from '../data/poses.js';

/** Canvas units. */
export const FIT_TOLERANCE = 6;

const SHOULDERS = ['shoulderL', 'shoulderR'];
const WAIST = ['waistL', 'waistR'];
const ALL = [...SHOULDERS, ...WAIST, 'hipL', 'hipR'];

export const FIT_PROFILES = Object.freeze({
  'cape-black-floor':  { neckline: { anchor: 'neck', dy: 0 },       hem: { anchor: 'floor', dy: 11 }, waist: false, contacts: SHOULDERS },
  'dress-violet-lace': { neckline: { anchor: 'shoulderL', dy: 1 },  hem: { anchor: 'knee', dy: 55 },  waist: false, contacts: ALL },
  'corset-lace':       { neckline: { anchor: 'bust', dy: 0 },       hem: { anchor: 'hip', dy: -1 },    waist: true,  contacts: WAIST },
  'boots-heeled-black':{ hem: { anchor: 'floor', dy: 10 },         waist: false, contacts: [] },
  'bodysuit-phantom':  { neckline: { anchor: 'neck', dy: -20 },    hem: { anchor: 'ankle', dy: 0 },  waist: false, contacts: ALL },
  'tower-rook':        { neckline: { anchor: 'neck', dy: -34 },     hem: { anchor: 'knee', dy: 38 },   waist: false, contacts: ALL },
});

/**
 * Profiles for poses other than standing-front, keyed by pose id then item id.
 * Authored from the standing-back template geometry (cape-back with a standing
 * collar, gown-column-back, heels-back). Same tolerance as standing-front.
 */
export const FIT_PROFILES_BY_POSE = Object.freeze({
  'standing-back': Object.freeze({
    'cape-high-collar':    { neckline: { anchor: 'neck', dy: -58 }, hem: { anchor: 'floor', dy: -2 }, waist: false, contacts: SHOULDERS },
    // From behind the gown has straps (strokes, not measured), so only waist and hip touch it
    'gown-satin-buttoned': { neckline: { anchor: 'bust', dy: -20 }, hem: { anchor: 'floor', dy: 3 },  waist: false, contacts: [...WAIST, 'hipL', 'hipR'] },
    'heels-satin':         { hem: { anchor: 'floor', dy: 12 },                                        waist: false, contacts: [] },
  }),
});

function profileFor(poseId, item) {
  return poseId === 'standing-front' ? FIT_PROFILES[item] : FIT_PROFILES_BY_POSE[poseId]?.[item] || null;
}

/** Fabric and flat-fill contours of a layer in pose space (no strokes, details or shadows). */
function layerContours(layer) {
  const m = matrixOf(layer.transform);
  const out = [];
  for (const s of layer.shapes || []) {
    if (!s || s.text || s.kind || s.stroke || typeof s.d !== 'string') continue;
    if (s.opacity != null && s.opacity < 0.5) continue;
    for (const c of flatten(s.d)) out.push(c.map(p => applyMatrix(m, p)));
  }
  return out;
}

const round = n => Math.round(n * 10) / 10;

function check(id, item, kind, value, target, delta, ok) {
  return { id, item, kind, value: round(value), target: round(target), delta: round(delta), ok };
}

function itemChecks(item, contours, pose, profile) {
  const out = [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of contours) for (const [x, y] of c) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  const { width, height } = pose.canvas;
  const over = Math.max(0, -minX, -minY, maxX - width, maxY - height);
  out.push(check(`${item}:bounds`, item, 'bounds', over, 0, over, over <= 0));

  const A = pose.anchors;
  if (!profile || !A) return out;
  const at = ({ anchor, dy }) => {
    const a = A[anchor];
    if (!a) throw new Error(`unknown anchor "${anchor}"`);
    return a.y + dy;
  };
  for (const kind of ['neckline', 'hem']) {
    if (!profile[kind]) continue;
    const value = kind === 'neckline' ? minY : maxY, target = at(profile[kind]);
    const delta = Math.abs(value - target);
    out.push(check(`${item}:${kind}`, item, kind, value, target, delta, delta <= FIT_TOLERANCE));
  }
  if (profile.waist) {
    // Scan stops one tolerance above the hip so flared tabs at the lower edge do not count.
    let best = null;
    for (let y = A.bust.y; y <= A.hip.y - FIT_TOLERANCE; y += 2) {
      const e = scanExtent(contours, y);
      if (e && (!best || e.max - e.min < best.w)) best = { y, w: e.max - e.min };
    }
    if (best) {
      const delta = Math.abs(best.y - A.waist.y);
      out.push(check(`${item}:waist`, item, 'waist', best.y, A.waist.y, delta, delta <= FIT_TOLERANCE));
    } else {
      out.push(check(`${item}:waist`, item, 'waist', NaN, A.waist.y, Infinity, false));
    }
  }
  for (const id of profile.contacts || []) {
    const p = (pose.contacts || []).find(c => c.id === id);
    if (!p) throw new Error(`unknown contact "${id}"`);
    const d = distanceToContours(contours, p.x, p.y);
    out.push(check(`${item}:contact:${id}`, item, 'contact', d, 0, d, d <= FIT_TOLERANCE));
  }
  return out;
}

/**
 * @param {object} resolved  result of resolveOutfit
 * @param {{ poseSet?: object }} [opts]  internal/test seam: a candidate pose record
 *   (with anchors and contacts) used instead of getPoseSet(resolved.pose)
 * @returns {{ ok:boolean, checks:{id:string,item:string,kind:'neckline'|'waist'|'hem'|'contact'|'bounds',
 *            value:number,target:number,delta:number,ok:boolean}[] }}
 */
export function fitReport(resolved, opts = {}) {
  const checks = [];
  try {
    const pose = opts?.poseSet && opts.poseSet.id === resolved?.pose ? opts.poseSet : getPoseSet(resolved?.pose);
    if (!pose) throw new Error(`unknown pose "${resolved?.pose}"`);
    const byItem = new Map();
    for (const l of resolved.layers || []) {
      if (!l || l.band === 'base' || l.band === 'effects' || l.missing || l.composite || l.kind === 'image') continue;
      if (!byItem.has(l.itemId)) byItem.set(l.itemId, []);
      byItem.get(l.itemId).push(l);
    }
    for (const [item, layers] of byItem) {
      try {
        const contours = layers.flatMap(layerContours);
        if (!contours.length) continue; // nothing measurable
        const profile = profileFor(pose.id, item);
        checks.push(...itemChecks(item, contours, pose, profile));
      } catch (e) {
        checks.push(check(`${item}:error`, item, 'bounds', NaN, 0, Infinity, false));
      }
    }
  } catch (e) {
    checks.push(check('fit:error', 'outfit', 'bounds', NaN, 0, Infinity, false));
  }
  return { ok: checks.every(c => c.ok), checks };
}
