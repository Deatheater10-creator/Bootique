/**
 * KIROWEEN — Costume taxonomy
 *
 * Single source of truth for item types: the slot each type fills, its
 * component class, whether it is rigid, and how slots map onto the six
 * layer categories in design.md §6:
 *   1 base model · 2 main garment · 3 secondary garment · 4 outerwear
 *   5 accessories · 6 decorative effects
 *
 * A slot holds at most one item per outfit (you can't wear two capes).
 * Secondary garments use two slots, because a corset and an overskirt sit on
 * different parts of the body and are often worn together: "bodice"
 * (corset, waistcoat) and "overskirt". Both are layer category 3.
 *
 * Kiroween is not only clothing. Component classes cover wearable
 * sculptures and rigid structures (a rook tower, a pumpkin shell), handheld
 * props, surface overlays and environmental effects. Rigid items keep their
 * shape: the motion layer never sways them like fabric.
 * Alternate costume states (e.g. the rook standing vs. sacrificed) are not a
 * class; they live on the outfit record as `states` (see outfits.js).
 */

/** Slot → design.md layer category (1–6). */
export const SLOT_LAYER = {
  main:      2,
  overlay:   2,
  footwear:  3,
  bodice:    3,
  overskirt: 3,
  outerwear: 4,
  structure: 4,
  head:      5,
  face:      5,
  neck:      5,
  hands:     5,
  back:      5,
  held:      5,
  effect:    6,
};

export const GARMENT_SLOTS   = ['main', 'bodice', 'overskirt', 'outerwear', 'footwear'];
export const STRUCTURE_SLOTS = ['structure'];
export const ACCESSORY_SLOTS = ['overlay', 'head', 'face', 'neck', 'hands', 'back', 'held', 'effect'];

/**
 * Component classes. `rigid` is the default for the class; a type can
 * override it.
 */
export const COMPONENT_CLASSES = {
  garment:   { label: 'Garment',                rigid: false },
  headwear:  { label: 'Headwear',               rigid: false },
  facewear:  { label: 'Facewear',               rigid: false },
  footwear:  { label: 'Footwear',               rigid: false },
  handwear:  { label: 'Handwear',               rigid: false },
  accessory: { label: 'Detachable accessory',   rigid: false },
  prop:      { label: 'Handheld prop',          rigid: true },
  structure: { label: 'Wearable structure',     rigid: true },
  overlay:   { label: 'Decorative overlay',     rigid: false },
  effect:    { label: 'Environmental effect',   rigid: false },
};

/** Every type: slot, component class, label, and optional rigid override. */
export const TYPES = {
  // Main garments
  gown:      { slot: 'main',      cls: 'garment',   label: 'Gown' },
  dress:     { slot: 'main',      cls: 'garment',   label: 'Dress' },
  bodysuit:  { slot: 'main',      cls: 'garment',   label: 'Bodysuit' },
  suit:      { slot: 'main',      cls: 'garment',   label: 'Shirt and trousers' },
  robe:      { slot: 'main',      cls: 'garment',   label: 'Robe' },
  // Secondary garments
  corset:    { slot: 'bodice',    cls: 'garment',   label: 'Corset' },
  vest:      { slot: 'bodice',    cls: 'garment',   label: 'Waistcoat' },
  skirt:     { slot: 'overskirt', cls: 'garment',   label: 'Overskirt' },
  // Outerwear
  cape:      { slot: 'outerwear', cls: 'garment',   label: 'Cape' },
  coat:      { slot: 'outerwear', cls: 'garment',   label: 'Coat' },
  // Footwear
  boots:     { slot: 'footwear',  cls: 'footwear',  label: 'Boots' },
  heels:     { slot: 'footwear',  cls: 'footwear',  label: 'Heels' },
  // Wearable structures
  tower:     { slot: 'structure', cls: 'structure', label: 'Tower structure' },
  // Overlays
  emblem:    { slot: 'overlay',   cls: 'overlay',   label: 'Chest emblem' },
  // Headwear
  crown:     { slot: 'head',      cls: 'headwear',  label: 'Crown', rigid: true },
  circlet:   { slot: 'head',      cls: 'headwear',  label: 'Circlet' },
  hat:       { slot: 'head',      cls: 'headwear',  label: 'Hat' },
  horns:     { slot: 'head',      cls: 'headwear',  label: 'Horns', rigid: true },
  halo:      { slot: 'head',      cls: 'headwear',  label: 'Halo', rigid: true },
  headpiece: { slot: 'head',      cls: 'headwear',  label: 'Sculpted headpiece', rigid: true },
  // Facewear
  mask:      { slot: 'face',      cls: 'facewear',  label: 'Mask', rigid: true },
  veil:      { slot: 'face',      cls: 'facewear',  label: 'Veil' },
  // Neck
  choker:    { slot: 'neck',      cls: 'accessory', label: 'Choker' },
  amulet:    { slot: 'neck',      cls: 'accessory', label: 'Amulet' },
  // Hands
  gloves:    { slot: 'hands',     cls: 'handwear',  label: 'Gloves' },
  // Back
  wings:     { slot: 'back',      cls: 'accessory', label: 'Wings' },
  // Handheld props
  staff:     { slot: 'held',      cls: 'prop',      label: 'Staff' },
  cane:      { slot: 'held',      cls: 'prop',      label: 'Cane' },
  broom:     { slot: 'held',      cls: 'prop',      label: 'Broom' },
  // Decorative effects
  mist:      { slot: 'effect',    cls: 'effect',    label: 'Mist' },
  sparkle:   { slot: 'effect',    cls: 'effect',    label: 'Sparkles' },
  debris:    { slot: 'effect',    cls: 'effect',    label: 'Debris', rigid: true },
};

export const MAIN_TYPES = Object.keys(TYPES).filter(t => TYPES[t].slot === 'main');

/** Is this type rigid (keeps its shape; never animated as fabric)? */
export function isRigidType(type) {
  const t = TYPES[type];
  if (!t) return false;
  return t.rigid ?? COMPONENT_CLASSES[t.cls]?.rigid ?? false;
}

/** Wildcard for `compatibleWith`: works with every main garment type. */
export const ANY_MAIN = '*';

/**
 * Interpretation modes a user can ask for on any category or concept.
 * Every theme gives a design direction for each one (themes.js).
 */
export const INTERPRETATIONS = ['funny', 'budget', 'extravagant', 'scary', 'elegant', 'unconventional'];
