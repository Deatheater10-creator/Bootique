/**
 * KIROWEEN — Curated featured outfits
 *
 * Hand-picked looks for the homepage and Discover page. They use the same
 * outfit schema the wardrobe will store (design.md §9):
 *
 *   id, name, description
 *   themeId       a theme id (themes.js), or null for an original concept
 *   concept       free-form concept when the look isn't a theme (e.g. 'Chess')
 *   garments      [{ id, colours? }] main, secondary, outerwear, footwear
 *   structures    [{ id, colours? }] wearable structures (structures.js)
 *   accessories   [{ id, colours? }] headwear, jewellery, props, effects
 *                 `colours` overrides the catalogue colours for that piece
 *   pose          pose set (poses.js); default 'standing-front'
 *   states        optional alternate states:
 *                 [{ id, label, pose?, add?: {garments?,structures?,accessories?},
 *                    remove?: [itemId] }]
 *   compositeAsset optional manifest id of a complete-look image for
 *                 composite mode (none exist yet)
 *   reference     true for the reference implementations used to prove the
 *                 renderer (the Coven Witch and the Sacrificed Rook)
 *   silhouetteMarkers optional: [{ id, label, item, rule, anchor?|ref?, pose? }]
 *                 checked against the resolved layers (engine/silhouette.js)
 *   colourPalette headline colours (colour ids)
 *   featured, createdAt, version
 *
 * Items reference catalogue ids, never asset files. validateOutfitRecord()
 * in catalogue.js checks every outfit here; tests run it on every check.
 */

/**
 * @typedef {{ id: string, colours?: string[] }} OutfitItem
 * @typedef {{ id: string, label: string, pose?: string,
 *   add?: { garments?: OutfitItem[], structures?: OutfitItem[], accessories?: OutfitItem[] },
 *   remove?: string[] }} OutfitState
 * @typedef {{
 *   id: string, name: string, themeId: string|null, concept?: string, description: string,
 *   garments: OutfitItem[], structures?: OutfitItem[], accessories: OutfitItem[],
 *   pose?: string, states?: OutfitState[], compositeAsset?: string, reference?: boolean,
 *   colourPalette: string[], featured?: boolean, createdAt: number, version: number
 * }} Outfit
 */

/** @type {Outfit[]} */
export const curatedOutfits = [
  // ── Reference implementations ──────────────────────────────
  {
    id: 'coven-witch', name: 'The Coven Witch', themeId: 'witch', reference: true,
    description: 'A plum lace midi under a boned black lace corset, a floor-length velvet cape lined in plum, a buckled felt hat and a twig besom.',
    garments: [
      { id: 'dress-violet-lace', colours: ['plum', 'black'] },
      { id: 'corset-lace', colours: ['black', 'violet'] },
      { id: 'cape-black-floor', colours: ['black', 'plum'] },
      { id: 'boots-heeled-black', colours: ['black', 'silver'] },
    ],
    accessories: [{ id: 'hat-witch-classic' }, { id: 'broom-twig' }, { id: 'effect-ground-mist' }],
    silhouetteMarkers: [
      { id: 'hat-apex', label: 'Hat apex above the crown', item: 'hat-witch-classic', rule: 'top-above', anchor: 'crown' },
      { id: 'hat-brim', label: 'Hat brim wider than the head', item: 'hat-witch-classic', rule: 'wider-than', ref: 'head' },
      { id: 'cape-edge', label: 'Cape edge wider than the shoulders', item: 'cape-black-floor', rule: 'wider-than', ref: 'shoulders' },
      { id: 'skirt-hem', label: 'Skirt hem wider than the hips', item: 'dress-violet-lace', rule: 'wider-than', ref: 'hips' },
      { id: 'broom-top', label: 'Broom rising above the hand', item: 'broom-twig', rule: 'top-above', anchor: 'handR' },
    ],
    colourPalette: ['black', 'plum', 'violet', 'silver'],
    featured: true, createdAt: 0, version: 2,
  },
  {
    id: 'sacrificed-rook', name: 'The Sacrificed Rook', themeId: null, concept: 'Chess', reference: true,
    description: 'A white rook taken in play: a human-sized tower worn over a black base layer, with a turret headpiece. Its sacrificed state lies toppled and broken among its own rubble.',
    garments: [
      { id: 'bodysuit-phantom', colours: ['black', 'charcoal'] },
      { id: 'boots-heeled-black', colours: ['black', 'charcoal'] },
    ],
    structures: [{ id: 'tower-rook' }],
    accessories: [{ id: 'headpiece-rook' }],
    pose: 'standing-front',
    states: [
      { id: 'in-play', label: 'In play', pose: 'standing-front' },
      { id: 'sacrificed', label: 'Sacrificed', pose: 'lying-side', add: { accessories: [{ id: 'effect-rook-debris' }] } },
    ],
    colourPalette: ['ivory', 'pearl', 'grey', 'black'],
    featured: true, createdAt: 0, version: 1,
  },

  {
    id: 'nocturne-count', name: 'The Nocturne Count', themeId: 'vampire', reference: true,
    description: 'An oxblood buttoned satin gown under a floor-length black velvet cape with a tall standing collar, pearl gloves and a garnet choker.',
    garments: [{ id: 'gown-satin-buttoned' }, { id: 'cape-high-collar' }, { id: 'heels-satin' }],
    accessories: [{ id: 'gloves-white', colours: ['pearl'] }, { id: 'choker-garnet' }],
    silhouetteMarkers: [
      { id: 'collar-apex', label: 'Collar apex above the neck', item: 'cape-high-collar', rule: 'top-above', anchor: 'neck' },
      { id: 'cape-edge', label: 'Cape edge wider than the shoulders', item: 'cape-high-collar', rule: 'wider-than', ref: 'shoulders' },
      { id: 'gown-hem', label: 'Gown hem below the knee', item: 'gown-satin-buttoned', rule: 'bottom-below', anchor: 'knee' },
    ],
    colourPalette: ['oxblood', 'black', 'crimson', 'pearl'],
    featured: true, createdAt: 0, version: 1,
  },

  {
    id: 'midnight-vanguard', name: 'The Midnight Vanguard', themeId: 'superhero', reference: true,
    description: 'A navy panelled bodysuit with a gold star emblem, a satin cape worn to the hip, knee boots, a scarlet filigree mask and black opera gloves.',
    garments: [{ id: 'bodysuit-hero-panel' }, { id: 'cape-hero-satin' }, { id: 'boots-hero-knee' }],
    accessories: [
      { id: 'emblem-hero-star' },
      { id: 'mask-filigree', colours: ['scarlet', 'black'] },
      { id: 'gloves-opera-black', colours: ['scarlet'] },
    ],
    silhouetteMarkers: [
      { id: 'cape-both-sides', label: 'Cape beyond the torso on both sides', item: 'cape-hero-satin', rule: 'beyond-torso-both-sides' },
      { id: 'emblem-in-torso', label: 'Emblem inside the torso', item: 'emblem-hero-star', rule: 'inside', ref: 'torso' },
      { id: 'mask-upper-face', label: 'Mask covering the eyes', item: 'mask-filigree', rule: 'covers', anchor: 'eyes', within: 'head', tolerance: 12 },
    ],
    colourPalette: ['navy', 'scarlet', 'gold', 'black'],
    featured: true, createdAt: 0, version: 1,
  },

  // ── Featured looks ─────────────────────────────────────────
  {
    id: 'velvet-countess', name: 'The Velvet Countess', themeId: 'vampire',
    description: 'An oxblood velvet ballgown under a floor-length black cape, finished with a garnet choker.',
    garments: [{ id: 'gown-velvet-ball' }, { id: 'cape-black-floor' }, { id: 'heels-satin' }],
    accessories: [{ id: 'choker-garnet' }, { id: 'gloves-opera-black' }, { id: 'effect-ground-mist' }],
    colourPalette: ['oxblood', 'black', 'gold', 'crimson'],
    featured: true, createdAt: 0, version: 2,
  },
  {
    id: 'moss-and-moth', name: 'Moss and Moth', themeId: 'witch',
    description: 'A hedge witch in layered moss tulle over an organza midi, a worn leather corset and wired organza wings.',
    garments: [{ id: 'dress-moss-midi' }, { id: 'skirt-tulle-moss' }, { id: 'corset-leather' }, { id: 'boots-bark' }],
    accessories: [{ id: 'wings-organza' }, { id: 'circlet-leaf' }, { id: 'effect-starlight' }],
    colourPalette: ['moss', 'forest', 'amber', 'brown'],
    featured: true, createdAt: 0, version: 2,
  },
  {
    id: 'ringmaster-after-dark', name: 'Ringmaster After Dark', themeId: 'clown',
    description: 'A scarlet tailcoat over a brocade waistcoat and striped trousers, with a cracked top hat.',
    garments: [{ id: 'suit-ringmaster' }, { id: 'vest-brocade' }, { id: 'coat-tail-scarlet' }, { id: 'boots-heeled-black' }],
    accessories: [{ id: 'hat-top-aged' }, { id: 'gloves-white' }, { id: 'cane-brass' }],
    colourPalette: ['scarlet', 'black', 'gold', 'ivory'],
    featured: true, createdAt: 0, version: 2,
  },
  {
    id: 'night-sorcerer', name: 'The Night Sorcerer', themeId: 'witch',
    description: 'A midnight velvet robe beneath a starfield cape, with a moon-orb staff.',
    garments: [{ id: 'robe-midnight' }, { id: 'cape-starfield' }, { id: 'boots-bark' }],
    accessories: [{ id: 'hat-sorcerer-star' }, { id: 'amulet-moonstone' }, { id: 'staff-moon-orb' }, { id: 'effect-starlight' }],
    colourPalette: ['navy', 'midnight', 'silver', 'lavender'],
    featured: true, createdAt: 0, version: 2,
  },
  {
    id: 'last-heir', name: 'The Last Heir', themeId: 'vampire',
    description: 'A Victorian vampire: velvet tailcoat over a plum brocade waistcoat, with a top hat and brass-topped cane.',
    garments: [
      { id: 'suit-aristocrat' },
      { id: 'vest-brocade', colours: ['plum', 'black'] },
      { id: 'coat-tail-black' },
      { id: 'boots-heeled-black' },
    ],
    accessories: [{ id: 'hat-top-aged', colours: ['black', 'plum'] }, { id: 'cane-brass' }, { id: 'effect-ground-mist' }],
    colourPalette: ['black', 'plum', 'ivory', 'silver'],
    featured: true, createdAt: 0, version: 2,
  },
  {
    id: 'cyberpunk-spellcaster', name: 'Cyberpunk Spellcaster', themeId: 'witch',
    description: 'A circuit-seam bodysuit, midnight tulle and a vinyl duster, crowned with a neon witch hat.',
    garments: [{ id: 'bodysuit-circuit' }, { id: 'skirt-tulle-midnight' }, { id: 'coat-duster-vinyl' }, { id: 'boots-platform-neon' }],
    accessories: [
      { id: 'hat-witch-neon' },
      { id: 'gloves-opera-black' },
      { id: 'staff-moon-orb', colours: ['charcoal', 'neon-cyan'] },
      { id: 'effect-ground-mist' },
    ],
    colourPalette: ['black', 'neon-magenta', 'neon-cyan', 'violet'],
    featured: true, createdAt: 0, version: 2,
  },
  {
    id: 'phantom-sovereign', name: 'Phantom Sovereign', themeId: 'ghost',
    description: 'A seamless white bodysuit under a sharp long coat, with a smooth phantom mask.',
    garments: [{ id: 'bodysuit-phantom' }, { id: 'coat-long-ghost' }, { id: 'boots-ghost' }],
    accessories: [{ id: 'mask-phantom' }, { id: 'gloves-white' }, { id: 'effect-ground-mist' }],
    colourPalette: ['white', 'silver', 'midnight'],
    featured: true, createdAt: 0, version: 2,
  },
  {
    id: 'shadow-bloom', name: 'Shadow Bloom', themeId: 'princess',
    description: 'A dark princess in violet lace and midnight tulle, with sheer wings and a crown of black roses.',
    garments: [{ id: 'dress-violet-lace' }, { id: 'skirt-tulle-midnight' }, { id: 'heels-satin' }],
    accessories: [
      { id: 'wings-organza', colours: ['lavender', 'violet'] },
      { id: 'circlet-black-rose' },
      { id: 'choker-garnet' },
      { id: 'effect-starlight' },
    ],
    colourPalette: ['violet', 'black', 'lavender'],
    featured: true, createdAt: 0, version: 2,
  },
  {
    id: 'starfall', name: 'Starfall', themeId: 'princess',
    description: 'A celestial princess: pearl chiffon column gown, feathered wings and a fine gold halo.',
    garments: [{ id: 'gown-celestial-column' }, { id: 'heels-satin', colours: ['pearl', 'gold'] }],
    accessories: [{ id: 'halo-gold' }, { id: 'wings-feather' }, { id: 'amulet-moonstone' }, { id: 'effect-starlight' }],
    colourPalette: ['pearl', 'white', 'gold', 'champagne'],
    featured: true, createdAt: 0, version: 2,
  },
  {
    id: 'crimson-monarch', name: 'The Crimson Monarch', themeId: 'vampire',
    description: 'A crimson satin sheath laced into black lace, with leather bat wings and a filigree mask.',
    garments: [{ id: 'gown-crimson-sheath' }, { id: 'corset-lace' }, { id: 'heels-satin' }],
    accessories: [{ id: 'wings-bat' }, { id: 'mask-filigree' }, { id: 'choker-garnet' }, { id: 'effect-ground-mist' }],
    colourPalette: ['crimson', 'black', 'gold'],
    featured: true, createdAt: 0, version: 2,
  },
];
