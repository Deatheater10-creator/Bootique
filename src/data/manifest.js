/**
 * KIROWEEN — Asset manifest
 *
 * Connects catalogue records (item.asset) to the visual that draws them.
 * Records never contain file paths; only this file does.
 *
 * ── Conventions ───────────────────────────────────────────────────────────
 * Pose sets  Every asset is drawn for one pose set (data/poses.js), on that
 *            pose's full canvas and against its anchors, e.g.
 *            standing-front = 400 × 600 units. Layers of one costume align by
 *            stacking because they share the pose set, model, camera, scale
 *            and crop. Assets for other pose sets are separate drawings
 *            (`poses` below), never rotations of the standing art.
 * Raster art 2× the canvas (800 × 1200 px for standing-front), transparent
 *            background, no baked-in shadows, labels or backdrop. WebP with
 *            alpha preferred, PNG accepted. Stored locally under
 *            /public/assets/, never hotlinked.
 * Naming     Asset id   <category>/<name>       e.g. garments/cape-black-floor
 *            File       /assets/<category>/<name>[.<pose-set>][.<part>].webp
 *            Categories: models, garments, structures, accessories, effects, looks
 *
 * ── Entry shape ───────────────────────────────────────────────────────────
 *   id          the manifest key
 *   category    models | garments | structures | accessories | effects | looks
 *   source      'procedural' — drawn in code by a placeholder template
 *               'image'      — raster files listed in `parts`
 *   renderMode  'layered'   one component of a costume (default)
 *               'composite' a complete look in one image. Composites are
 *                           never exposed as separately removable layers.
 *   baseModel   base model the asset fits ('mannequin-standard')
 *   poseSet     pose set the main drawing targets; `pose` and `view` repeat
 *               its parts for convenience
 *   template, params  procedural drawing (src/engine/placeholders.js)
 *   transform   optional placement relative to a pose anchor:
 *               { anchor, dx, dy, rotate, scale } in canvas units/degrees.
 *               Lets one rigid drawing sit on any pose's anchor.
 *   parts       image assets: [{ id, band, src, alt, anchor?, transform?, opacity? }]
 *               band = render band (back … effects). A cape has a 'back' part
 *               behind the body and an 'outerwear' part in front.
 *   fallback    { template, params } drawn if an image fails to load
 *   poses       per-pose-set variants: { [poseSet]: { template, params,
 *               transform?, parts?, source? } }
 *   alt         short description for composite images
 *   file        planned raster path (not loaded while source is procedural)
 *   credit      { ownership, author, licence, source? } required for every
 *               asset; 'licensed' assets also need source and licence
 *
 * To swap in real art for an asset, set source to 'image' and add parts:
 *   'garments/cape-black-floor': { ...entry, source: 'image', parts: [
 *     { id: 'back',  band: 'back',      src: '/assets/garments/cape-black-floor.back.webp',  alt: '' },
 *     { id: 'front', band: 'outerwear', src: '/assets/garments/cape-black-floor.front.webp', alt: '' }] }
 * No renderer or catalogue code changes. validateManifest() in
 * src/engine/asset-validation.js checks entries, and tests check that every
 * declared file exists.
 */

export const CANVAS = Object.freeze({ width: 400, height: 600, rasterScale: 2 });
export const DEFAULT_BASE_MODEL = 'models/mannequin-standard';
export const BASE_MODEL_ID = 'mannequin-standard';
export const RENDER_MODES = Object.freeze(['layered', 'composite']);
export const ASSET_SOURCES = Object.freeze(['procedural', 'image']);
export const ASSET_CATEGORIES = Object.freeze(['models', 'garments', 'structures', 'accessories', 'effects', 'looks']);

/** Ownership of everything drawn in code by this project. */
export const ORIGINAL_CREDIT = Object.freeze({
  ownership: 'original', author: 'Kiroween project', licence: 'Project-owned procedural artwork',
});

/** Procedural asset for the standing-front pose set. */
const proc = (id, template, params = {}, extra = {}) => [id, {
  id, category: id.split('/')[0],
  source: 'procedural', renderMode: 'layered',
  baseModel: BASE_MODEL_ID, poseSet: 'standing-front', pose: 'standing', view: 'front',
  template, params, fallback: { template, params },
  file: `/assets/${id}.webp`, credit: ORIGINAL_CREDIT,
  ...extra,
}];

/** @type {Record<string, object>} */
export const assetManifest = Object.fromEntries([
  // Base model (one drawing per pose set)
  proc('models/mannequin-standard', 'mannequin', {}, {
    poses: {
      'lying-side': { template: 'mannequin-lying', params: {} },
      'standing-back': { template: 'mannequin-back', params: {} },
    },
  }),

  // Main garments
  proc('garments/gown-velvet-ball',      'gown-ball',   { neckline: 'sweetheart', sleeves: 'long' }),
  proc('garments/gown-brocade-court',    'gown-ball',   { neckline: 'square', sleeves: 'none' }),
  proc('garments/gown-mourning-tiered',  'gown-ball',   { neckline: 'high', sleeves: 'long', tiers: 3 }),
  proc('garments/gown-celestial-column', 'gown-column', { slit: false }),
  proc('garments/gown-crimson-sheath',   'gown-column', { slit: true }),
  proc('garments/gown-satin-buttoned',   'gown-column', { closures: 'buttons', light: 'drape' }, {
    poses: { 'standing-back': { template: 'gown-column-back', params: {} } },
  }),
  proc('garments/dress-moss-midi',       'dress-midi',  { sleeves: 'puff' }),
  proc('garments/dress-violet-lace',     'dress-midi',  { sleeves: 'long' }),
  proc('garments/dress-sequin-showgirl', 'dress-midi',  { sleeves: 'none', length: 'short' }),
  proc('garments/bodysuit-circuit',      'bodysuit',    { seams: 'circuit' }),
  proc('garments/bodysuit-phantom',      'bodysuit',    { seams: 'panel' }, {
    poses: { 'lying-side': { template: 'bodysuit-lying', params: {} } },
  }),
  proc('garments/bodysuit-hero-panel',   'bodysuit',    { seams: 'hero', belt: true, light: 'drape' }),
  proc('garments/suit-ringmaster',       'suit',        { stripe: true }),
  proc('garments/suit-aristocrat',       'suit',        { stripe: false }),
  proc('garments/robe-midnight',         'robe'),
  proc('garments/robe-forest',           'robe'),

  // Secondary garments
  proc('garments/corset-leather',        'corset'),
  proc('garments/corset-lace',           'corset'),
  proc('garments/skirt-tulle-moss',      'skirt-tulle'),
  proc('garments/skirt-tulle-midnight',  'skirt-tulle'),
  proc('garments/vest-brocade',          'vest'),

  // Outerwear
  proc('garments/cape-black-floor',      'cape',      { length: 'floor' }),
  proc('garments/cape-high-collar',      'cape',      { length: 'floor', collar: 'standing' }, {
    poses: { 'standing-back': { template: 'cape-back', params: { length: 'floor', collar: 'standing' } } },
  }),
  proc('garments/cape-crimson-royal',    'cape',      { length: 'floor' }),
  proc('garments/cape-starfield',        'cape',      { length: 'floor', stars: true, lining: false }),
  proc('garments/cape-leaf-shoulder',    'cape',      { length: 'hip' }),
  proc('garments/cape-hero-satin',       'cape',      { length: 'hip' }),
  proc('garments/coat-tail-scarlet',     'coat-tail'),
  proc('garments/coat-tail-black',       'coat-tail'),
  proc('garments/coat-duster-vinyl',     'coat-long'),
  proc('garments/coat-long-ghost',       'coat-long'),

  // Footwear
  proc('garments/boots-heeled-black',    'boots',     { heel: true }, {
    poses: { 'lying-side': { template: 'boots-lying', params: {} } },
  }),
  proc('garments/boots-platform-neon',   'boots',     { platform: true }),
  proc('garments/boots-hero-knee',       'boots',     { heel: false }),
  proc('garments/boots-bark',            'boots',     { heel: false }),
  proc('garments/boots-ghost',           'boots',     { heel: true }),
  proc('garments/heels-satin',           'heels', {}, {
    poses: { 'standing-back': { template: 'heels-back', params: {} } },
  }),

  // Wearable structures
  proc('structures/tower-rook',          'rook-tower', {}, {
    poses: { 'lying-side': { template: 'rook-tower', params: { lying: true, broken: true } } },
  }),

  // Accessories
  proc('accessories/emblem-hero-star',    'emblem',   { shape: 'star' }),
  proc('accessories/crown-gold-filigree', 'crown'),
  proc('accessories/circlet-leaf',        'circlet',  { motif: 'leaf' }),
  proc('accessories/circlet-black-rose',  'circlet',  { motif: 'rose' }),
  proc('accessories/hat-top-aged',        'hat-top'),
  proc('accessories/hat-witch-classic',   'hat-witch', { buckle: true, bend: true }),
  proc('accessories/hat-witch-neon',      'hat-witch'),
  proc('accessories/hat-sorcerer-star',   'hat-witch', { stars: true }),
  proc('accessories/horns-chrome',        'horns'),
  proc('accessories/halo-gold',           'halo'),
  // Rigid headpiece drawn once in local coordinates and placed on each pose's crown anchor
  proc('accessories/headpiece-rook',      'rook-headpiece', {}, {
    transform: { anchor: 'crown', dx: 0, dy: 12, rotate: 0, scale: 1 },
    poses: { 'lying-side': { template: 'rook-headpiece', params: {},
      transform: { anchor: 'crown', dx: 0, dy: 12, rotate: -90, scale: 1 } } },
  }),
  proc('accessories/mask-filigree',       'mask'),
  proc('accessories/mask-phantom',        'mask'),
  proc('accessories/veil-lace',           'veil'),
  proc('accessories/choker-garnet',       'choker', {}, {
    poses: { 'standing-back': { template: 'choker-back', params: {} } },
  }),
  proc('accessories/amulet-moonstone',    'amulet'),
  proc('accessories/gloves-opera-black',  'gloves',   { length: 'opera' }),
  proc('accessories/gloves-white',        'gloves',   { length: 'wrist' }, {
    poses: { 'standing-back': { template: 'gloves-back', params: { length: 'wrist' } } },
  }),
  proc('accessories/wings-organza',       'wings',    { style: 'fairy' }),
  proc('accessories/wings-feather',       'wings',    { style: 'feather' }),
  proc('accessories/wings-bat',           'wings',    { style: 'bat' }),
  proc('accessories/staff-moon-orb',      'staff'),
  // Handheld prop in local coordinates (origin = grip), placed on the right hand
  proc('accessories/broom-twig',          'broom', {}, {
    transform: { anchor: 'handR', dx: 0, dy: 0, rotate: 6, scale: 1 },
  }),
  proc('accessories/cane-brass',          'cane'),

  // Effects
  proc('effects/ground-mist',             'mist'),
  proc('effects/starlight',               'sparkle'),
  proc('effects/rook-debris',             'rook-debris', { layout: 'standing' }, {
    poses: { 'lying-side': { template: 'rook-debris', params: { layout: 'fallen' } } },
  }),
]);

/** @param {string} id */
export function getAsset(id) {
  return Object.prototype.hasOwnProperty.call(assetManifest, id) ? assetManifest[id] : undefined;
}

/**
 * The drawing an asset uses for a pose set: the main entry when it targets
 * that pose set, a `poses` variant, or null when the asset has no drawing
 * for it. Variants inherit source, renderMode, credit and fallback.
 * @param {object} asset manifest entry
 * @param {string} poseSet
 */
export function assetForPose(asset, poseSet) {
  if (!asset) return null;
  if ((asset.poseSet || 'standing-front') === poseSet) return asset;
  const v = asset.poses?.[poseSet];
  if (!v) return null;
  return {
    ...asset, poseSet, transform: undefined, parts: undefined, ...v,
    fallback: v.template ? { template: v.template, params: v.params || {} } : asset.fallback,
  };
}
