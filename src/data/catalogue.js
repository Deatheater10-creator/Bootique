/**
 * KIROWEEN — Catalogue access and validation
 *
 * Read-only API over the costume data. Pages, the renderer and (from
 * Stage 3) the generator read the catalogue through these functions rather
 * than importing the raw arrays.
 *
 * Scope: load records, identify compatible combinations, apply outfit
 * states, and validate references. Choosing or generating outfits from a
 * prompt is Stage 3 (src/engine/generator.js).
 *
 * Pure module: no DOM, so it runs under `node --test`.
 */

import { themes } from './themes.js';
import { garments } from './garments.js';
import { structures } from './structures.js';
import { accessories } from './accessories.js';
import { curatedOutfits } from './outfits.js';
import { colours, getColour } from './colours.js';
import { materials, getMaterial } from './materials.js';
import { assetManifest, getAsset, assetForPose } from './manifest.js';
import { getPoseSet, isPoseReady, DEFAULT_POSE_SET } from './poses.js';
import { TYPES, SLOT_LAYER, MAIN_TYPES, ANY_MAIN, INTERPRETATIONS, COMPONENT_CLASSES, isRigidType } from './taxonomy.js';

const themeById = new Map(themes.map(t => [t.id, t]));
const ALL_ITEMS = [...garments, ...structures, ...accessories];
const itemById  = new Map(ALL_ITEMS.map(i => [i.id, i]));
const LIST_OF   = new Map([
  ...garments.map(i => [i.id, 'garments']),
  ...structures.map(i => [i.id, 'structures']),
  ...accessories.map(i => [i.id, 'accessories']),
]);
export const OUTFIT_LISTS = ['garments', 'structures', 'accessories'];

// ── Lookups ─────────────────────────────────────────────────

export const getThemes = () => themes;
/** @param {string} id */
export const getTheme = id => themeById.get(id);
/** @param {string} id — garment, structure or accessory id */
export const getItem = id => itemById.get(id);
export const getAllItems = () => ALL_ITEMS;
export const getCuratedOutfits = () => curatedOutfits;
/** @param {string} id */
export const getCuratedOutfit = id => curatedOutfits.find(o => o.id === id);

/** Slot an item fills (from its type). */
export const slotOf = item => TYPES[item?.type]?.slot;
export const isMain = item => slotOf(item) === 'main';
/** Component class (taxonomy COMPONENT_CLASSES key). */
export const classOf = item => TYPES[item?.type]?.cls;
/** Rigid items keep their shape and are never animated like fabric. */
export const isRigid = item => isRigidType(item?.type);
/** Which outfit list an item belongs in: garments, structures or accessories. */
export const listOf = item => LIST_OF.get(item?.id);

/** Display name for an outfit's category: theme name, concept, or ''. */
export function outfitCategory(outfit) {
  return getTheme(outfit?.themeId)?.name || outfit?.concept || '';
}

/**
 * Items belonging to a theme, optionally limited to one slot.
 * @param {string} themeId
 * @param {{ slot?: string }} [opts]
 */
export function getItemsForTheme(themeId, { slot } = {}) {
  return ALL_ITEMS.filter(i => i.themes.includes(themeId) && (!slot || slotOf(i) === slot));
}

// ── Compatibility (identification only) ─────────────────────

const typeExcludes = (a, b) =>
  (a.excludes || []).includes(b.type) || (b.excludes || []).includes(a.type);

const fitsMain = (item, main) =>
  item.compatibleWith.includes(ANY_MAIN) || item.compatibleWith.includes(main.type);

/**
 * Can two catalogue items be worn in the same outfit?
 * - never the same item, and never two items in one slot
 * - never if either item excludes the other's type
 * - a non-main item must list the main garment's type in compatibleWith
 * Two non-main items are judged against each other only; whether each fits
 * the main garment is a separate pair.
 */
export function areCompatible(a, b) {
  if (!a || !b || a.id === b.id) return false;
  if (slotOf(a) === slotOf(b)) return false;
  if (typeExcludes(a, b)) return false;
  if (isMain(a)) return fitsMain(b, a);
  if (isMain(b)) return fitsMain(a, b);
  return true;
}

/**
 * Every item that can be worn with a given main garment, grouped by slot.
 * @param {string} mainId
 * @param {{ themeId?: string }} [opts] limit to one theme
 * @returns {Record<string, object[]>}
 */
export function getCompatibleItems(mainId, { themeId } = {}) {
  const main = getItem(mainId);
  if (!isMain(main)) return {};
  const groups = {};
  for (const item of ALL_ITEMS) {
    if (isMain(item)) continue;
    if (themeId && !item.themes.includes(themeId)) continue;
    if (!areCompatible(main, item)) continue;
    (groups[slotOf(item)] ||= []).push(item);
  }
  return groups;
}

// ── Outfit records ──────────────────────────────────────────

/** Accept string ids as shorthand and return { id, colours? } items. */
const normItem = it => (typeof it === 'string' ? { id: it } : { ...it });

/** Return a copy of an outfit with items in { id, colours? } form. */
export function normalizeOutfit(outfit) {
  const o = { ...outfit };
  for (const list of OUTFIT_LISTS) o[list] = (outfit?.[list] || []).map(normItem);
  return o;
}

/** Every item reference in an outfit, across all lists. */
export const outfitRefs = o => OUTFIT_LISTS.flatMap(list => (o[list] || []).map(ref => ({ ref, list })));

/**
 * Apply an outfit state (outfit.states[i]): switch pose, add and remove
 * items. Unknown state ids return the outfit unchanged.
 * @param {object} outfit
 * @param {string} [stateId]
 */
export function applyOutfitState(outfit, stateId) {
  const o = normalizeOutfit(outfit || {});
  const state = stateId && (outfit?.states || []).find(s => s.id === stateId);
  if (!state) return { ...o, pose: o.pose || DEFAULT_POSE_SET, activeState: null };
  const removed = new Set(state.remove || []);
  const next = { ...o, pose: state.pose || o.pose || DEFAULT_POSE_SET, activeState: state.id };
  for (const list of OUTFIT_LISTS) {
    next[list] = [...o[list].filter(r => !removed.has(r.id)), ...(state.add?.[list] || []).map(normItem)];
  }
  return next;
}

/** Items, pose and compatibility checks for one outfit (no states). */
function checkOutfitItems(o, tag, errors, warnings) {
  const items = [];
  for (const { ref, list } of outfitRefs(o)) {
    const item = getItem(ref.id);
    if (!item) { errors.push(`${tag}: unknown item "${ref.id}"`); continue; }
    const belongs = listOf(item);
    if (belongs !== list) errors.push(`${tag}: "${ref.id}" belongs in ${belongs}`);
    (ref.colours || []).forEach(c => { if (!getColour(c)) errors.push(`${tag}: "${ref.id}" override colour "${c}" unknown`); });
    if (o.themeId && !item.themes.includes(o.themeId)) {
      warnings.push(`${tag}: "${ref.id}" is not tagged for theme "${o.themeId}"`);
    }
    const pose = o.pose || DEFAULT_POSE_SET;
    if (getPoseSet(pose) && !assetForPose(getAsset(item.asset), pose)) {
      warnings.push(`${tag}: "${ref.id}" has no drawing for pose "${pose}"`);
    }
    items.push(item);
  }

  const mains = items.filter(isMain);
  if (mains.length !== 1) errors.push(`${tag}: needs exactly one main garment (has ${mains.length})`);
  if (!items.some(i => slotOf(i) === 'footwear')) warnings.push(`${tag}: no footwear`);

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (!areCompatible(items[i], items[j])) {
        errors.push(`${tag}: "${items[i].id}" and "${items[j].id}" can't be worn together`);
      }
    }
  }
}

function checkPose(pose, tag, errors, warnings) {
  if (pose === undefined) return;
  if (!getPoseSet(pose)) errors.push(`${tag}: unknown pose set "${pose}"`);
  else if (!isPoseReady(pose)) warnings.push(`${tag}: pose set "${pose}" is planned but has no model yet`);
}

const MARKER_RULE_NEEDS = {
  'top-above': 'anchor', 'bottom-below': 'anchor', 'wider-than': 'ref',
  'beyond-torso-both-sides': null, inside: 'ref', covers: 'anchor',
};
const MARKER_REFS = ['head', 'torso', 'shoulders', 'hips'];

function checkMarkers(o, tag, errors) {
  if (o.silhouetteMarkers === undefined) return;
  if (!Array.isArray(o.silhouetteMarkers)) { errors.push(`${tag}: silhouetteMarkers must be an array`); return; }
  const ids = new Set();
  const itemIds = new Set(outfitRefs(o).map(({ ref }) => ref.id));
  for (const m of o.silhouetteMarkers) {
    const mt = `${tag} marker "${m?.id ?? '?'}"`;
    if (typeof m?.id !== 'string' || !m.id) { errors.push(`${mt}: missing id`); continue; }
    if (ids.has(m.id)) errors.push(`${mt}: duplicate marker id`);
    ids.add(m.id);
    if (!Object.hasOwn(MARKER_RULE_NEEDS, m.rule)) errors.push(`${mt}: unknown rule "${m.rule}"`);
    if (!itemIds.has(m.item)) errors.push(`${mt}: item "${m.item}" is not in the outfit`);
    const pose = getPoseSet(m.pose || DEFAULT_POSE_SET);
    if (m.pose && !pose) errors.push(`${mt}: unknown pose set "${m.pose}"`);
    const anchorOk = name => !!pose?.anchors?.[name];
    if (m.anchor !== undefined && !anchorOk(m.anchor)) errors.push(`${mt}: unknown anchor "${m.anchor}"`);
    if (m.rule === 'covers' && !MARKER_REFS.includes(m.within)) errors.push(`${mt}: unknown within "${m.within}"`);
    const need = MARKER_RULE_NEEDS[m.rule];
    if (need === 'anchor' && m.anchor === undefined) errors.push(`${mt}: rule "${m.rule}" needs an anchor`);
    if (need === 'ref' && !MARKER_REFS.includes(m.ref)) errors.push(`${mt}: unknown ref "${m.ref}"`);
  }
}

/**
 * Check an outfit record against the catalogue: schema, references,
 * pairwise compatibility, pose coverage and every alternate state. Used for
 * curated data now and saved outfits later.
 * @returns {{ valid: boolean, errors: string[], warnings: string[] }}
 */
export function validateOutfitRecord(outfit) {
  const errors = [], warnings = [];
  const o = normalizeOutfit(outfit || {});
  const tag = `outfit "${o.id ?? '?'}"`;

  if (typeof o.id !== 'string' || !o.id) errors.push(`${tag}: missing id`);
  if (typeof o.name !== 'string' || !o.name) errors.push(`${tag}: missing name`);
  if (o.themeId == null) {
    if (typeof o.concept !== 'string' || !o.concept.trim()) errors.push(`${tag}: needs a themeId or a concept`);
  } else if (!getTheme(o.themeId)) {
    errors.push(`${tag}: unknown theme "${o.themeId}"`);
  }
  if (typeof o.version !== 'number') errors.push(`${tag}: missing version`);
  (o.colourPalette || []).forEach(c => { if (!getColour(c)) errors.push(`${tag}: unknown palette colour "${c}"`); });
  checkPose(o.pose, tag, errors, warnings);

  if (o.compositeAsset !== undefined) {
    const a = getAsset(o.compositeAsset);
    if (!a) errors.push(`${tag}: composite asset "${o.compositeAsset}" is not in the manifest`);
    else if (a.renderMode !== 'composite') errors.push(`${tag}: "${o.compositeAsset}" is not a composite asset`);
  }

  checkOutfitItems(o, tag, errors, warnings);
  checkMarkers(o, tag, errors);

  const stateIds = new Set();
  for (const s of outfit?.states || []) {
    const st = `${tag} state "${s?.id ?? '?'}"`;
    if (typeof s?.id !== 'string' || !s.id) { errors.push(`${st}: missing id`); continue; }
    if (stateIds.has(s.id)) errors.push(`${st}: duplicate state id`);
    stateIds.add(s.id);
    if (typeof s.label !== 'string' || !s.label) errors.push(`${st}: missing label`);
    checkPose(s.pose, st, errors, warnings);
    (s.remove || []).forEach(id => { if (!o[listOf(getItem(id))]?.some(r => r.id === id)) errors.push(`${st}: removes "${id}", which is not in the outfit`); });
    checkOutfitItems(applyOutfitState(o, s.id), st, errors, warnings);
  }
  return { valid: errors.length === 0, errors, warnings };
}

// ── Whole-catalogue validation ──────────────────────────────

const HEX = /^#[0-9a-f]{6}$/i;

function checkTheme(t, errors, warnings) {
  const tag = `theme "${t.id}"`;
  if (!t.name || !t.tagline || !t.description) errors.push(`${tag}: missing name, tagline or description`);
  if (!['from', 'to', 'accent'].every(k => HEX.test(t.identity?.[k] || ''))) errors.push(`${tag}: identity needs from, to and accent hex colours`);
  if (!t.colours?.length) errors.push(`${tag}: no colours`);
  (t.colours || []).forEach(c => { if (!getColour(c)) errors.push(`${tag}: unknown colour "${c}"`); });
  (t.materials || []).forEach(m => { if (!getMaterial(m)) errors.push(`${tag}: unknown material "${m}"`); });
  if (!t.styles?.length) errors.push(`${tag}: no styles`);
  if (!t.keywords?.length) errors.push(`${tag}: no keywords`);
  if (!Array.isArray(t.visualGaps) || !t.visualGaps.length) errors.push(`${tag}: visualGaps must list what can't be drawn yet`);
  for (const mode of INTERPRETATIONS) {
    if (typeof t.interpretations?.[mode] !== 'string' || !t.interpretations[mode].trim()) errors.push(`${tag}: missing "${mode}" interpretation`);
  }
  [...(t.garmentTypes || []), ...(t.accessoryTypes || [])].forEach(ty => {
    if (!TYPES[ty]) errors.push(`${tag}: unknown type "${ty}"`);
    else if (!ALL_ITEMS.some(i => i.type === ty && i.themes.includes(t.id))) {
      warnings.push(`${tag}: lists "${ty}" but no item of that type is tagged for it`);
    }
  });

  // Every theme must be able to form at least one complete, compatible outfit
  const mains = getItemsForTheme(t.id, { slot: 'main' });
  const shoes = getItemsForTheme(t.id, { slot: 'footwear' });
  if (!mains.length) errors.push(`${tag}: no main garment`);
  if (!shoes.length) errors.push(`${tag}: no footwear`);
  if (mains.length && shoes.length && !mains.some(m => shoes.some(s => areCompatible(m, s)))) {
    errors.push(`${tag}: no compatible main garment and footwear pair`);
  }
}

function checkItem(i, errors, warnings) {
  const tag = `item "${i.id}"`;
  const slot = slotOf(i);
  if (!slot) { errors.push(`${tag}: unknown type "${i.type}"`); return; }
  if (!COMPONENT_CLASSES[classOf(i)]) errors.push(`${tag}: type "${i.type}" has no component class`);
  if (i.layer !== SLOT_LAYER[slot]) errors.push(`${tag}: layer ${i.layer} should be ${SLOT_LAYER[slot]} for slot "${slot}"`);
  if (!i.name || !i.description) errors.push(`${tag}: missing name or description`);
  if (!i.construction) errors.push(`${tag}: missing construction notes`);
  if (!i.themes.length && !(i.concepts || []).length) errors.push(`${tag}: needs at least one theme or concept`);
  i.themes.forEach(th => {
    const theme = getTheme(th);
    if (!theme) errors.push(`${tag}: unknown theme "${th}"`);
    else if (![...theme.garmentTypes, ...theme.accessoryTypes].includes(i.type)) {
      warnings.push(`${tag}: theme "${th}" does not list type "${i.type}"`);
    }
  });
  if (!i.colours.length) errors.push(`${tag}: no colours`);
  i.colours.forEach(c => { if (!getColour(c)) errors.push(`${tag}: unknown colour "${c}"`); });
  if (!i.materials.length) errors.push(`${tag}: no materials`);
  i.materials.forEach(m => { if (!getMaterial(m)) errors.push(`${tag}: unknown material "${m}"`); });
  if (slot === 'main' && i.compatibleWith.length) errors.push(`${tag}: main garments leave compatibleWith empty`);
  if (slot !== 'main' && !i.compatibleWith.length) errors.push(`${tag}: compatibleWith is empty`);
  i.compatibleWith.forEach(ty => {
    if (ty !== ANY_MAIN && !MAIN_TYPES.includes(ty)) errors.push(`${tag}: compatibleWith "${ty}" is not a main type`);
  });
  (i.excludes || []).forEach(ty => { if (!TYPES[ty]) errors.push(`${tag}: excludes unknown type "${ty}"`); });
  if (![null, 'sway', 'flow', 'shimmer'].includes(i.animation)) errors.push(`${tag}: unknown animation "${i.animation}"`);
  if (isRigid(i) && ['sway', 'flow'].includes(i.animation)) errors.push(`${tag}: rigid items can't use fabric animation "${i.animation}"`);
  if (!getAsset(i.asset)) errors.push(`${tag}: asset "${i.asset}" is not in the manifest`);
}

/**
 * Validate every theme, item, manifest reference and curated outfit.
 * (Manifest entry structure and files: engine/asset-validation.js.)
 * @returns {{ valid: boolean, errors: string[], warnings: string[],
 *             counts: Record<string, number> }}
 */
export function validateCatalogue() {
  const errors = [], warnings = [];
  const seen = new Set();
  const once = id => { if (seen.has(id)) errors.push(`duplicate id "${id}"`); seen.add(id); };

  for (const t of themes) { once(t.id); checkTheme(t, errors, warnings); }
  for (const i of ALL_ITEMS) { once(i.id); checkItem(i, errors, warnings); }

  // Manifest entries nobody uses are dead weight
  const used = new Set(ALL_ITEMS.map(i => i.asset));
  for (const o of curatedOutfits) if (o.compositeAsset) used.add(o.compositeAsset);
  for (const id of Object.keys(assetManifest)) {
    if (!id.startsWith('models/') && !used.has(id)) warnings.push(`manifest "${id}" is not used by any item`);
    const a = assetManifest[id];
    if (a.source === 'image' && !(a.parts || []).length) errors.push(`manifest "${id}": image source needs parts`);
  }

  for (const o of curatedOutfits) {
    const r = validateOutfitRecord(o);
    errors.push(...r.errors);
    warnings.push(...r.warnings);
    if (!o.featured) warnings.push(`outfit "${o.id}": curated outfit not marked featured`);
  }

  return {
    valid: errors.length === 0, errors, warnings,
    counts: {
      themes: themes.length, garments: garments.length, structures: structures.length,
      accessories: accessories.length, outfits: curatedOutfits.length, colours: colours.length,
      materials: materials.length, assets: Object.keys(assetManifest).length,
    },
  };
}
