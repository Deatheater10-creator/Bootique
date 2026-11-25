/**
 * KIROWEEN — Wearable structures
 *
 * Rigid costume bodies that are built, not sewn: towers, shells, boxes and
 * sculptures worn over a base layer. They have their own geometry (never a
 * dress or suit template), never sway like fabric, and declare how the
 * wearer is held inside them (`construction`).
 *
 * Same record shape and validation as garments.js. Structures go in an
 * outfit's `structures` list.
 */

/** @typedef {import('./garments.js').Garment} Structure */

/** @type {Structure[]} */
export const structures = [
  {
    id: 'tower-rook', name: 'Rook Tower Body', type: 'tower', layer: 4,
    description: 'A human-sized chess rook: a tapered stone-ivory tower from shoulders to shins, with a crenellated parapet and a stepped base.',
    construction: 'EVA foam shell over two PVC hoops (chest and shin) hung from a padded shoulder harness; arm holes at the sides; 10 mm foam crenellations glued to the top rim; seams sealed and painted. Open at the bottom so the wearer can walk.',
    themes: [], concepts: ['chess'],
    colours: ['ivory', 'pearl', 'grey'], materials: ['eva-foam'],
    compatibleWith: ['bodysuit'],
    excludes: ['cape', 'coat', 'corset', 'vest', 'skirt', 'wings'],
    animation: null, asset: 'structures/tower-rook', version: 1,
  },
];
