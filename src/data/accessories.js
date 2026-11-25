/**
 * KIROWEEN — Accessory catalogue
 *
 * Headwear, facewear, jewellery, handwear, wings, handheld props and
 * decorative effects. Same record shape and field rules as garments.js;
 * the slot and component class come from the type (taxonomy.js), so a crown
 * and a halo both use the head slot and can't be worn together.
 */

/** @typedef {import('./garments.js').Garment} Accessory */

const ANY = ['*'];

/** @type {Accessory[]} */
export const accessories = [
  // ── Overlay ────────────────────────────────────────────────
  {
    id: 'emblem-hero-star', name: 'Gold Star Chest Emblem', type: 'emblem', layer: 2,
    description: 'Gold five-point star emblem edged in scarlet, worn on the chest.',
    construction: 'Metallic vinyl star appliquéd on a scarlet felt backing, sewn or iron-bonded to the chest.',
    themes: ['superhero'],
    colours: ['gold', 'scarlet'], materials: ['metallic'],
    compatibleWith: ['bodysuit'], animation: null, asset: 'accessories/emblem-hero-star', version: 1,
  },

  // ── Head ───────────────────────────────────────────────────
  {
    id: 'crown-gold-filigree', name: 'Gold Filigree Crown', type: 'crown', layer: 5,
    description: 'Tall gold crown set with garnet stones.',
    construction: 'Worbla or brass sheet cut into points, set with glass cabochons, on a padded headband.',
    themes: ['princess', 'vampire'],
    colours: ['gold', 'crimson'], materials: ['metallic'],
    compatibleWith: ANY, animation: 'shimmer', asset: 'accessories/crown-gold-filigree', version: 2,
  },
  {
    id: 'circlet-leaf', name: 'Moss Leaf Circlet', type: 'circlet', layer: 5,
    description: 'Woven circlet of moss leaves and amber berries.',
    construction: 'Silk leaves and resin berries wired to a florist-tape-wrapped band.',
    themes: ['witch', 'princess', 'pumpkin'],
    colours: ['moss', 'amber'], materials: ['feather'],
    compatibleWith: ANY, animation: null, asset: 'accessories/circlet-leaf', version: 2,
  },
  {
    id: 'circlet-black-rose', name: 'Black Rose Crown', type: 'circlet', layer: 5,
    description: 'A crown of black lace roses with violet centres.',
    construction: 'Stiffened lace roses glued to a wire base, with bead centres.',
    themes: ['witch', 'vampire', 'princess'],
    colours: ['black', 'violet'], materials: ['lace'],
    compatibleWith: ANY, animation: null, asset: 'accessories/circlet-black-rose', version: 2,
  },
  {
    id: 'hat-top-aged', name: 'Aged Top Hat', type: 'hat', layer: 5,
    description: 'Tall wool top hat with a scarlet band and a crack in the crown.',
    construction: 'Wool felt over a buckram block; grosgrain band; the crack is painted, not cut.',
    themes: ['clown', 'ghost', 'skeleton', 'vampire'],
    colours: ['black', 'scarlet'], materials: ['wool'],
    compatibleWith: ANY, animation: null, asset: 'accessories/hat-top-aged', version: 2,
  },
  {
    id: 'hat-witch-classic', name: 'Buckled Felt Witch Hat', type: 'hat', layer: 5,
    description: 'Wide-brimmed black felt witch hat with a bent tip and a pewter buckle on a plum band.',
    construction: 'Wool felt over a buckram cone; wire sewn into the brim edge holds the shape; the bent tip is stuffed and stitched; grosgrain band with a pewter buckle.',
    themes: ['witch'],
    colours: ['black', 'plum', 'silver'], materials: ['wool'],
    compatibleWith: ANY, animation: null, asset: 'accessories/hat-witch-classic', version: 1,
  },
  {
    id: 'hat-witch-neon', name: 'Neon-Banded Witch Hat', type: 'hat', layer: 5,
    description: 'Wide-brimmed vinyl witch hat with a glowing cyan band.',
    construction: 'Vinyl over a buckram cone; EL-wire band.',
    themes: ['witch'],
    colours: ['black', 'neon-cyan'], materials: ['vinyl'],
    compatibleWith: ANY, animation: null, asset: 'accessories/hat-witch-neon', version: 2,
  },
  {
    id: 'hat-sorcerer-star', name: 'Star-Banded Sorcerer Hat', type: 'hat', layer: 5,
    description: 'Tall bent velvet hat with a silver star band.',
    construction: 'Velvet over a buckram cone; wired tip; vinyl stars on a satin band.',
    themes: ['witch'],
    colours: ['navy', 'silver'], materials: ['velvet'],
    compatibleWith: ANY, animation: null, asset: 'accessories/hat-sorcerer-star', version: 2,
  },
  {
    id: 'horns-chrome', name: 'Chrome Horns', type: 'horns', layer: 5,
    description: 'Curved chrome horns with neon base rings.',
    construction: 'Foam clay horns sealed and chrome-painted, on a hidden headband.',
    themes: ['witch', 'superhero'],
    colours: ['silver', 'neon-magenta'], materials: ['metallic'],
    compatibleWith: ANY, animation: 'shimmer', asset: 'accessories/horns-chrome', version: 2,
  },
  {
    id: 'halo-gold', name: 'Gold Halo', type: 'halo', layer: 5,
    description: 'Fine gold halo floating above the head.',
    construction: 'Gold-wrapped wire ring on a clear acrylic rod clipped to a headband.',
    themes: ['ghost', 'princess'],
    colours: ['gold'], materials: ['metallic'],
    compatibleWith: ANY, animation: 'shimmer', asset: 'accessories/halo-gold', version: 2,
  },
  {
    id: 'headpiece-rook', name: 'Rook Turret Headpiece', type: 'headpiece', layer: 5,
    description: 'A small crenellated rook turret worn on the head, matching the tower body.',
    construction: 'Rolled EVA foam cylinder with cut crenellations, heat-sealed and painted ivory; held by a hidden elastic chin strap.',
    themes: [], concepts: ['chess'],
    colours: ['ivory', 'pearl', 'grey'], materials: ['eva-foam'],
    compatibleWith: ANY, animation: null, asset: 'accessories/headpiece-rook', version: 1,
  },

  // ── Face ───────────────────────────────────────────────────
  {
    id: 'mask-filigree', name: 'Filigree Eye Mask', type: 'mask', layer: 5,
    description: 'Gold filigree eye mask edged in black.',
    construction: 'Laser-cut metallic card mask with ribbon ties.',
    themes: ['vampire', 'superhero', 'princess', 'cat', 'clown'],
    colours: ['gold', 'black'], materials: ['metallic'],
    compatibleWith: ANY, animation: 'shimmer', asset: 'accessories/mask-filigree', version: 2,
  },
  {
    id: 'mask-phantom', name: 'White Phantom Mask', type: 'mask', layer: 5,
    description: 'Smooth white eye mask with a silver rim.',
    construction: 'Moulded plastic mask, primed and painted, with an elastic strap.',
    themes: ['ghost', 'superhero', 'skeleton'],
    colours: ['white', 'silver'], materials: ['metallic'],
    compatibleWith: ANY, animation: null, asset: 'accessories/mask-phantom', version: 2,
  },
  {
    id: 'veil-lace', name: 'Black Lace Veil', type: 'veil', layer: 5,
    description: 'Sheer black lace veil falling to the chin.',
    construction: 'Lace-edged net veil gathered onto a hair comb.',
    themes: ['ghost', 'witch', 'vampire'],
    colours: ['black'], materials: ['lace'],
    compatibleWith: ANY, animation: 'sway', asset: 'accessories/veil-lace', version: 2,
  },

  // ── Neck ───────────────────────────────────────────────────
  {
    id: 'choker-garnet', name: 'Garnet Choker', type: 'choker', layer: 5,
    description: 'Black velvet choker with a garnet drop.',
    construction: 'Velvet ribbon with a hook-and-eye back and a glass drop on a jump ring.',
    themes: ['vampire', 'witch', 'princess', 'ghost', 'cat'],
    colours: ['black', 'crimson'], materials: ['velvet'],
    compatibleWith: ANY, animation: null, asset: 'accessories/choker-garnet', version: 2,
  },
  {
    id: 'amulet-moonstone', name: 'Moonstone Amulet', type: 'amulet', layer: 5,
    description: 'Silver chain with a pale moonstone pendant.',
    construction: 'Silver-tone chain with a glass cabochon in a bezel setting.',
    themes: ['witch', 'princess'],
    colours: ['silver', 'lavender'], materials: ['metallic'],
    compatibleWith: ANY, animation: 'shimmer', asset: 'accessories/amulet-moonstone', version: 2,
  },

  // ── Hands ──────────────────────────────────────────────────
  {
    id: 'gloves-opera-black', name: 'Black Opera Gloves', type: 'gloves', layer: 5,
    description: 'Elbow-length black satin gloves.',
    construction: 'Stretch satin, cut on the bias, with a single-seam finger construction.',
    themes: ['vampire', 'witch', 'princess', 'superhero', 'cat'],
    colours: ['black'], materials: ['satin'],
    compatibleWith: ANY, animation: null, asset: 'accessories/gloves-opera-black', version: 2,
  },
  {
    id: 'gloves-white', name: 'White Cotton Gloves', type: 'gloves', layer: 5,
    description: 'Crisp white wrist gloves.',
    construction: 'Cotton jersey gloves with three stitched pin-tucks on the back.',
    themes: ['clown', 'superhero', 'princess', 'skeleton', 'ghost', 'vampire'],
    colours: ['white'], materials: ['cotton'],
    compatibleWith: ANY, animation: null, asset: 'accessories/gloves-white', version: 2,
  },

  // ── Back ───────────────────────────────────────────────────
  {
    id: 'wings-organza', name: 'Wired Organza Wings', type: 'wings', layer: 5,
    description: 'Four-panel wired organza wings that pack flat.',
    construction: 'Organza stretched over 1.5 mm steel wire frames, joined at a padded back plate with elastic arm loops.',
    themes: ['witch', 'princess'],
    colours: ['lavender', 'moss'], materials: ['organza'],
    compatibleWith: ANY, excludes: ['cape', 'coat', 'tower'], animation: 'flow', asset: 'accessories/wings-organza', version: 2,
  },
  {
    id: 'wings-feather', name: 'Feathered Angel Wings', type: 'wings', layer: 5,
    description: 'Full white feather wings tipped in gold.',
    construction: 'Goose feathers glued in overlapping rows onto a foam-core frame with shoulder straps.',
    themes: ['ghost', 'princess'],
    colours: ['white', 'gold'], materials: ['feather'],
    compatibleWith: ANY, excludes: ['cape', 'coat', 'tower'], animation: 'flow', asset: 'accessories/wings-feather', version: 2,
  },
  {
    id: 'wings-bat', name: 'Leather Bat Wings', type: 'wings', layer: 5,
    description: 'Scalloped leather bat wings with crimson webbing.',
    construction: 'Faux-leather membrane sewn over boning ribs, on a back harness.',
    themes: ['vampire'],
    colours: ['black', 'crimson'], materials: ['leather'],
    compatibleWith: ANY, excludes: ['cape', 'coat', 'tower'], animation: 'flow', asset: 'accessories/wings-bat', version: 2,
  },

  // ── Held props ─────────────────────────────────────────────
  {
    id: 'staff-moon-orb', name: 'Moon-Orb Staff', type: 'staff', layer: 5,
    description: 'Tall carved staff topped with a glowing orb.',
    construction: 'Dowel staff with foam-clay carving; frosted acrylic orb with an LED inside.',
    themes: ['witch'],
    colours: ['brown', 'lavender'], materials: ['wood'],
    compatibleWith: ANY, animation: null, asset: 'accessories/staff-moon-orb', version: 2,
  },
  {
    id: 'broom-twig', name: 'Twig Besom Broom', type: 'broom', layer: 5,
    description: 'A traditional besom: a knotted wooden handle and a flared bundle of birch twigs bound with twine.',
    construction: 'Hardwood dowel; birch twigs bound in three places with jute twine and wired to the handle; about 120 cm long.',
    themes: ['witch'],
    colours: ['brown', 'amber'], materials: ['wood', 'straw'],
    compatibleWith: ANY, animation: null, asset: 'accessories/broom-twig', version: 1,
  },
  {
    id: 'cane-brass', name: 'Brass-Topped Cane', type: 'cane', layer: 5,
    description: 'Black cane with an aged brass knob.',
    construction: 'Lacquered dowel with a cast brass-effect knob and a rubber ferrule.',
    themes: ['clown', 'vampire', 'pirate', 'skeleton'],
    colours: ['black', 'brass'], materials: ['metallic'],
    compatibleWith: ANY, animation: null, asset: 'accessories/cane-brass', version: 2,
  },

  // ── Decorative effects ─────────────────────────────────────
  {
    id: 'effect-ground-mist', name: 'Ground Mist', type: 'mist', layer: 6,
    description: 'Low lavender mist curling around the hem.',
    construction: 'Presentation effect only (on stage: a low-lying fog machine).',
    themes: ['witch', 'vampire', 'ghost', 'skeleton', 'pumpkin'],
    concepts: ['chess'],
    colours: ['lavender'], materials: ['organza'],
    compatibleWith: ANY, animation: 'flow', asset: 'effects/ground-mist', version: 2,
  },
  {
    id: 'effect-starlight', name: 'Starlight Sparkles', type: 'sparkle', layer: 6,
    description: 'Scattered four-point sparkles.',
    construction: 'Presentation effect only.',
    themes: ['witch', 'princess', 'superhero', 'clown'],
    colours: ['champagne'], materials: ['metallic'],
    compatibleWith: ANY, animation: 'shimmer', asset: 'effects/starlight', version: 2,
  },
  {
    id: 'effect-rook-debris', name: 'Broken Rook Debris', type: 'debris', layer: 6,
    description: 'Fallen crenellation blocks and foam rubble scattered around the toppled rook.',
    construction: 'Loose foam offcuts cut from the same EVA sheet and painted to match, laid on the floor around the wearer.',
    themes: [], concepts: ['chess'],
    colours: ['ivory', 'grey'], materials: ['eva-foam'],
    compatibleWith: ANY, animation: null, asset: 'effects/rook-debris', version: 1,
  },
];
