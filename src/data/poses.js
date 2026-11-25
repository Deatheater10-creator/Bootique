/**
 * KIROWEEN — Pose sets
 *
 * A pose set is one base-model pose seen from one view, with its own canvas,
 * model and anchors. Every layer in a rendered costume must belong to the
 * same pose set: assets are authored per pose set, so a lying costume is a
 * separately drawn lying model, never a rotated standing one.
 *
 * Fields
 *   id        `${pose}-${view}`
 *   pose      standing · sitting · crouching · lying
 *   view      front · side · back
 *   status    'ready'   model and anchors exist; assets can target it
 *             'planned' declared so data and UI can refer to it, but no
 *                       model exists yet; renderers report it as unavailable
 *   canvas    logical drawing space in units (raster art uses 2×)
 *   anchors   canvas-unit points every asset is drawn against
 *
 * normalizedAnchors(poseSet) gives the same points as 0–1 fractions of the
 * canvas, for positioning raster parts independently of resolution.
 */

export const DEFAULT_POSE_SET = 'standing-front';

const STANDING_FRONT_ANCHORS = Object.freeze({
  crown:     { x: 200, y: 44 },   // top of head
  eyes:      { x: 200, y: 76 },
  neck:      { x: 200, y: 136 },
  shoulderL: { x: 150, y: 155 },
  shoulderR: { x: 250, y: 155 },
  bust:      { x: 200, y: 196 },
  waist:     { x: 200, y: 262, halfWidth: 32 },
  hip:       { x: 200, y: 308, halfWidth: 52 },
  knee:      { x: 200, y: 432 },
  ankle:     { x: 200, y: 548 },
  floor:     { x: 200, y: 576 },
  handL:     { x: 126, y: 345 },
  handR:     { x: 274, y: 345 },
});

/** Points where garments touch the body, derived from the anchors. */
const STANDING_FRONT_CONTACTS = Object.freeze((a => [
  { id: 'shoulderL', x: a.shoulderL.x, y: a.shoulderL.y },
  { id: 'shoulderR', x: a.shoulderR.x, y: a.shoulderR.y },
  { id: 'waistL', x: a.waist.x - a.waist.halfWidth, y: a.waist.y },
  { id: 'waistR', x: a.waist.x + a.waist.halfWidth, y: a.waist.y },
  { id: 'hipL', x: a.hip.x - a.hip.halfWidth, y: a.hip.y },
  { id: 'hipR', x: a.hip.x + a.hip.halfWidth, y: a.hip.y },
].map(Object.freeze))(STANDING_FRONT_ANCHORS));

/**
 * Standing-back anchors, authored against BACK_BODY (data only: the
 * `standing-back` pose set stays `planned` with `anchors: null` until
 * poseReadiness passes in task 16.4).
 *
 * Naming convention: `L` and `R` name the CANVAS side (L = smaller x), the
 * same as standing-front, where handL is at x 126. Seen from behind the
 * figure's anatomical right hand is therefore `handR`, whereas from the front
 * it is `handL`. Keeping canvas-side names means shoulderL/R, handL/R and
 * waistL/R sit at the same x in every standing view, so one set of fit checks
 * and garment placement code works unchanged. Template authors must apply the
 * anatomical swap themselves when a prop belongs to one specific hand.
 *
 * `eyes` is the back-of-head point at eye height (no face is drawn) and
 * `bust` is the upper-back point at bust height, so garments that key on those
 * names keep the same vertical positions.
 */
export const STANDING_BACK_ANCHORS = Object.freeze({
  crown:     { x: 200, y: 44 },   // top of head
  eyes:      { x: 200, y: 76 },   // back of head at eye height
  neck:      { x: 200, y: 136 },  // nape
  shoulderL: { x: 150, y: 155 },
  shoulderR: { x: 250, y: 155 },
  bust:      { x: 200, y: 196 },  // upper back, between the shoulder blades
  waist:     { x: 200, y: 262, halfWidth: 32 },
  hip:       { x: 200, y: 308, halfWidth: 52 },
  knee:      { x: 200, y: 432 },
  ankle:     { x: 200, y: 548 },
  floor:     { x: 200, y: 576 },
  handL:     { x: 126, y: 345 },
  handR:     { x: 274, y: 345 },
});

/** Standing-back contacts, derived from STANDING_BACK_ANCHORS. */
export const STANDING_BACK_CONTACTS = Object.freeze((a => [
  { id: 'shoulderL', x: a.shoulderL.x, y: a.shoulderL.y },
  { id: 'shoulderR', x: a.shoulderR.x, y: a.shoulderR.y },
  { id: 'waistL', x: a.waist.x - a.waist.halfWidth, y: a.waist.y },
  { id: 'waistR', x: a.waist.x + a.waist.halfWidth, y: a.waist.y },
  { id: 'hipL', x: a.hip.x - a.hip.halfWidth, y: a.hip.y },
  { id: 'hipR', x: a.hip.x + a.hip.halfWidth, y: a.hip.y },
].map(Object.freeze))(STANDING_BACK_ANCHORS));
/** Lying on the back, seen from the side, head to the left. */
const LYING_SIDE_ANCHORS = Object.freeze({
  crown:     { x: 62,  y: 296 },
  eyes:      { x: 98,  y: 280 },
  neck:      { x: 140, y: 302 },
  shoulderL: { x: 160, y: 300 },
  shoulderR: { x: 160, y: 300 },
  bust:      { x: 210, y: 286 },
  waist:     { x: 262, y: 304 },
  hip:       { x: 306, y: 308 },
  knee:      { x: 420, y: 312 },
  ankle:     { x: 528, y: 322 },
  floor:     { x: 300, y: 340 },
  handL:     { x: 300, y: 334 },
  handR:     { x: 300, y: 334 },
});

/** @type {Record<string, {id:string, pose:string, view:string, label:string,
 *   status:'ready'|'planned', canvas:{width:number,height:number}, anchors:object|null}>} */
export const POSE_SETS = Object.freeze({
  'standing-front': { id: 'standing-front', pose: 'standing', view: 'front', label: 'Standing, front',
    status: 'ready', canvas: { width: 400, height: 600 }, anchors: STANDING_FRONT_ANCHORS,
    contacts: STANDING_FRONT_CONTACTS },
  'standing-side':  { id: 'standing-side', pose: 'standing', view: 'side', label: 'Standing, side',
    status: 'planned', canvas: { width: 400, height: 600 }, anchors: null },
  'standing-back':  { id: 'standing-back', pose: 'standing', view: 'back', label: 'Standing, back',
    status: 'ready', canvas: { width: 400, height: 600 }, anchors: STANDING_BACK_ANCHORS,
    contacts: STANDING_BACK_CONTACTS },
  'sitting-front':  { id: 'sitting-front', pose: 'sitting', view: 'front', label: 'Sitting, front',
    status: 'planned', canvas: { width: 400, height: 600 }, anchors: null },
  'crouching-front':{ id: 'crouching-front', pose: 'crouching', view: 'front', label: 'Crouching, front',
    status: 'planned', canvas: { width: 400, height: 600 }, anchors: null },
  'lying-side':     { id: 'lying-side', pose: 'lying', view: 'side', label: 'Lying, side',
    status: 'ready', canvas: { width: 600, height: 400 }, anchors: LYING_SIDE_ANCHORS },
});

/** @param {string} id */
export function getPoseSet(id) {
  return Object.prototype.hasOwnProperty.call(POSE_SETS, id) ? POSE_SETS[id] : undefined;
}

export const isPoseReady = id => getPoseSet(id)?.status === 'ready';

/** Pose sets that share a pose (e.g. the standing front, side and back views). */
export function viewsOfPose(pose) {
  return Object.values(POSE_SETS).filter(p => p.pose === pose);
}

/** Anchors of a pose set as 0–1 fractions of its canvas. */
export function normalizedAnchors(poseSetId) {
  const p = getPoseSet(poseSetId);
  if (!p?.anchors) return {};
  return Object.fromEntries(Object.entries(p.anchors).map(([k, a]) => [k, {
    x: +(a.x / p.canvas.width).toFixed(4),
    y: +(a.y / p.canvas.height).toFixed(4),
  }]));
}
