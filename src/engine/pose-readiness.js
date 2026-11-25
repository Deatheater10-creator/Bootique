/**
 * KIROWEEN — Pose readiness gate
 *
 * Decides whether a pose set may be declared `ready`. Pure (no DOM) and never
 * throws: every failed condition becomes a reason string.
 *
 * A pose is ready only when all of these hold:
 *   1. its anchors are non-null and contain every standing-front anchor name
 *      with finite coordinates
 *   2. the base model has a drawing for the pose that shares fewer than half
 *      of its path strings with the standing-front drawing or its mirror
 *   3. at least one Reference_Costume has a drawing for every component in
 *      the pose, each component drawing meeting the same sharing rule, and
 *      its fitReport passes
 *   4. the pose canvas is defined and every rendered layer's viewBox equals it
 *
 * Standing-front is the reference pose: the sharing rule (2 and 3) is skipped
 * for it, because nothing is drawn against itself.
 *
 * Sharing rule exemption: a component whose pose variant carries its own
 * placement `transform` is a rigid drawing placed on that pose's anchor (see
 * data/manifest.js, e.g. the rook headpiece), so reusing its path strings is
 * allowed.
 *
 * Seams for evaluating a CANDIDATE pose before it is committed (internal/test
 * use; all optional, behaviour with none of them is the committed data):
 *   opts.pose      candidate pose record used instead of getPoseSet(poseId)
 *   opts.manifest  overlay { [assetId]: { poses: { [poseId]: variant } } }
 *                  merged over the asset's own `poses`
 *   opts.assetFor  (asset, poseId) => drawing | null, replaces the lookup
 *                  (takes precedence over opts.manifest)
 *   opts.outfits   outfits to consider (default: curated outfits)
 */

import { getPoseSet } from '../data/poses.js';
import { getAsset, assetForPose, DEFAULT_BASE_MODEL } from '../data/manifest.js';
import { getCuratedOutfits, getItem, outfitRefs } from '../data/catalogue.js';
import { buildTemplate } from './placeholders.js';
import { resolveOutfit, renderOutfitMarkup } from './renderer.js';
import { fitReport } from './fit-check.js';
import { mirrorPath } from './mannequin.js';

const FRONT = 'standing-front';
const isNum = n => typeof n === 'number' && Number.isFinite(n);

function makeAssetFor(opts) {
  if (typeof opts.assetFor === 'function') return opts.assetFor;
  const overlay = opts.manifest;
  if (!overlay) return assetForPose;
  return (asset, poseId) => {
    const extra = asset && overlay[asset.id]?.poses;
    return assetForPose(extra ? { ...asset, poses: { ...asset.poses, ...extra } } : asset, poseId);
  };
}

/** Path strings a drawing is made of (template shapes, or fallback template). */
function pathsOf(drawing) {
  const template = drawing?.template || drawing?.fallback?.template;
  const params = drawing?.template ? drawing.params : drawing?.fallback?.params;
  const parts = template ? buildTemplate(template, params || {}) : null;
  if (!Array.isArray(parts)) return null;
  return parts.flatMap(p => p.shapes || []).map(s => s?.d).filter(d => typeof d === 'string');
}

const safeMirror = d => { try { return mirrorPath(d); } catch { return null; } };

/** null when the drawing is separately drawn, else a reason fragment. */
function sharingProblem(drawing, front) {
  const paths = pathsOf(drawing);
  if (!paths || !paths.length) return 'has no measurable path strings';
  const frontPaths = pathsOf(front) || [];
  const known = new Set(frontPaths.flatMap(d => [d, safeMirror(d)]).filter(Boolean));
  const shared = paths.filter(d => known.has(d)).length;
  if (shared * 2 >= paths.length) return `shares ${shared} of ${paths.length} path strings with the front drawing or its mirror`;
  return null;
}

function checkAnchors(pose, reasons) {
  const standard = getPoseSet(FRONT)?.anchors || {};
  if (!pose.anchors) { reasons.push(`anchors: pose "${pose.id}" has no anchors (null)`); return; }
  const missing = [];
  const bad = [];
  for (const [name, ref] of Object.entries(standard)) {
    const a = pose.anchors[name];
    if (!a) { missing.push(name); continue; }
    // halfWidth only has to be finite where a pose supplies it (a side view has none)
    if (!isNum(a.x) || !isNum(a.y) || ('halfWidth' in a && !isNum(a.halfWidth))) bad.push(name);
  }
  if (missing.length) reasons.push(`anchors: missing ${missing.join(', ')}`);
  if (bad.length) reasons.push(`anchors: non-finite coordinates for ${bad.join(', ')}`);
}

function checkBase(poseId, assetFor, reasons) {
  const model = getAsset(DEFAULT_BASE_MODEL);
  const drawing = assetFor(model, poseId);
  if (!drawing) { reasons.push(`mannequin: no drawing for pose "${poseId}"`); return; }
  if (poseId === FRONT) return;
  const problem = sharingProblem(drawing, assetFor(model, FRONT));
  if (problem) reasons.push(`mannequin: drawing ${problem}`);
}

function checkCanvas(pose, reasons) {
  const c = pose.canvas;
  if (!c || !isNum(c.width) || !isNum(c.height) || c.width <= 0 || c.height <= 0) {
    reasons.push('canvas: pose canvas is not defined');
    return false;
  }
  return true;
}

/** Reasons an outfit cannot qualify, [] when it does. */
function outfitProblems(outfit, poseId, pose, assetFor) {
  const out = [];
  const missing = [];
  for (const { ref } of outfitRefs(outfit)) {
    const item = getItem(ref.id);
    const asset = item && getAsset(item.asset);
    const drawing = asset && assetFor(asset, poseId);
    if (!drawing) { missing.push(ref.id); continue; }
    if (poseId === FRONT || drawing.transform) continue;
    const problem = sharingProblem(drawing, assetFor(asset, FRONT));
    if (problem) out.push(`${ref.id}: drawing ${problem}`);
  }
  if (missing.length) out.push(`no drawing for pose "${poseId}": ${missing.join(', ')}`);
  if (out.length) return out;

  const resolved = resolveOutfit(outfit, { pose: poseId, poseSet: pose, assetFor });
  const undrawn = resolved.layers.filter(l => l.missing).map(l => l.itemId);
  if (resolved.pose !== poseId || undrawn.length) {
    return [`resolved with missing layers: ${[...new Set(undrawn)].join(', ') || 'pose not resolved'}`];
  }
  const report = fitReport(resolved, { poseSet: pose });
  const failed = report.checks.filter(c => !c.ok).map(c => `${c.id} (delta ${c.delta})`);
  if (failed.length) out.push(`fit check failed: ${failed.join(', ')}`);

  const { width, height } = pose.canvas;
  const want = `viewBox="0 0 ${width} ${height}"`;
  const boxes = renderOutfitMarkup(resolved, 'pr').match(/viewBox="[^"]*"/g) || [];
  if (!boxes.length || boxes.some(b => b !== want)) out.push(`renderer viewBox differs from the pose canvas (${want})`);
  return out;
}

/**
 * @param {string} poseId
 * @param {{ outfits?: object[], pose?: object, manifest?: object, assetFor?: Function }} [opts]
 * @returns {{ ready: boolean, reasons: string[], outfitId?: string }}
 */
export function poseReadiness(poseId, opts = {}) {
  const reasons = [];
  try {
    const o = opts || {};
    const pose = o.pose && o.pose.id === poseId ? o.pose : getPoseSet(poseId);
    if (!pose) return { ready: false, reasons: [`unknown pose set "${poseId}"`] };
    const assetFor = makeAssetFor(o);

    checkAnchors(pose, reasons);
    checkBase(poseId, assetFor, reasons);
    const canvasOk = checkCanvas(pose, reasons);

    const outfits = (o.outfits || getCuratedOutfits()).filter(x => x && x.reference === true);
    let outfitId;
    if (!outfits.length) reasons.push('no Reference_Costume exists');
    else if (canvasOk && pose.anchors) {
      const perOutfit = [];
      for (const outfit of outfits) {
        let problems;
        try { problems = outfitProblems(outfit, poseId, pose, assetFor); }
        catch (e) { problems = [`error: ${e?.message || e}`]; }
        if (!problems.length) { outfitId = outfit.id; break; }
        perOutfit.push(`${outfit.id}: ${problems.join('; ')}`);
      }
      if (!outfitId) reasons.push(`no Reference_Costume qualifies: ${perOutfit.join(' | ')}`);
    } else {
      reasons.push('no Reference_Costume could be checked without anchors and a canvas');
    }
    return reasons.length ? { ready: false, reasons } : { ready: true, reasons: [], outfitId };
  } catch (e) {
    return { ready: false, reasons: [...reasons, `error: ${e?.message || e}`] };
  }
}
