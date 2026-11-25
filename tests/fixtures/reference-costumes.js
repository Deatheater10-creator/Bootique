/**
 * Reference costume fixture: silhouette marker ids and the elements that are
 * still Procedural_Illustration. Every element of every reference costume is
 * currently a procedurally drawn illustration; none is a photographed or
 * hand-drawn asset, so each is listed here.
 */
export const referenceCostumes = {
  'coven-witch': {
    markers: ['hat-apex', 'hat-brim', 'cape-edge', 'skirt-hem', 'broom-top'],
    procedural: [
      'dress-violet-lace', 'corset-lace', 'cape-black-floor', 'boots-heeled-black',
      'hat-witch-classic', 'broom-twig', 'effect-ground-mist',
    ],
  },
  'nocturne-count': {
    markers: ['collar-apex', 'cape-edge', 'gown-hem'],
    procedural: [
      'gown-satin-buttoned', 'cape-high-collar', 'heels-satin', 'gloves-white', 'choker-garnet',
    ],
  },
  'midnight-vanguard': {
    markers: ['cape-both-sides', 'emblem-in-torso', 'mask-upper-face'],
    procedural: [
      'bodysuit-hero-panel', 'cape-hero-satin', 'boots-hero-knee', 'emblem-hero-star',
      'mask-filigree', 'gloves-opera-black',
    ],
  },
  'sacrificed-rook': {
    markers: [],
    procedural: [
      'bodysuit-phantom', 'boots-heeled-black', 'tower-rook', 'headpiece-rook', 'effect-rook-debris',
    ],
  },
};
