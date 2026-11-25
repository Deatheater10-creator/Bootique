// Fit profiles for scripts/fit-check.mjs: one per garment GLB (3D version of FIT_PROFILES).
// Lengths in metres, rest pose. A landmark is the garment's closest approach to the body among the
// garment vertices within `radius` of a reference point (an avatar bone's rest position plus `offset`).
import { CAPE, LIMITS } from './cape-spec.mjs';

export const AVATAR_FILE = CAPE.avatarFile;

const CAPE_LAYER = 4; // taxonomy layer of capes
const CAPE_CONTACT_TOLERANCE = CAPE.layerOffsetPerLayer * CAPE_LAYER + 0.004; // 20 mm

export const FIT_PROFILES = Object.freeze([
  Object.freeze({
    id: CAPE.assetId,
    file: CAPE.file,
    // Requirement 6.9 / 14.8: at least 3 mm outside the body except in the shoulder and neck region.
    rule: 'poc-cape-clearance',
    contactRegion: CAPE.contactRegion, // y >= 1.40 m may rest on the body
    minClearance: LIMITS.minClearance,
    // The cape is held at the neckline and rests on both shoulders. It is a layer-4 garment, authored
    // 16 mm off the skin (design.md Layering: 4 mm per layer), so contact means within 16 mm + 4 mm.
    landmarks: Object.freeze([
      { name: 'neckline', bone: 'neck', radius: 0.1, tolerance: CAPE_CONTACT_TOLERANCE },
      { name: 'shoulderL', bone: 'upperArmL', offset: [0, 0.05, 0], radius: 0.08, tolerance: CAPE_CONTACT_TOLERANCE },
      { name: 'shoulderR', bone: 'upperArmR', offset: [0, 0.05, 0], radius: 0.08, tolerance: CAPE_CONTACT_TOLERANCE },
    ]),
    // Requirement 14.8: hem within 20 mm of the floor, i.e. y = 10 mm ± 10 mm.
    hem: Object.freeze({ target: 0.01, tolerance: 0.01, band: 0.02 }),
  }),
]);
