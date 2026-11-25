/**
 * KIROWEEN — Theme catalogue (authoritative)
 *
 * Ten recognisable Halloween costume categories. They are starting points
 * for browsing and generation, not limits: an outfit may have no theme at
 * all and use a free-form `concept` instead (see data/outfits.js, e.g. the
 * chess-based Sacrificed Rook). Pages must read themes from here rather than
 * keeping their own lists.
 *
 * Fields
 *   id, name, tagline, description  identity and copy (tagline = one short line)
 *   colours          palette as colour ids (colours.js), primary first
 *   identity         UI treatment: { from, to, accent } hex
 *   garmentTypes     garment types the category's wardrobe uses
 *   accessoryTypes   accessory, prop, structure and effect types it uses
 *   materials        signature materials (material ids)
 *   styles           style words for preference filters
 *   interpretations  one design direction per interpretation mode in
 *                    taxonomy.js INTERPRETATIONS (funny, budget, extravagant,
 *                    scary, elegant, unconventional). Guidance for the
 *                    generator; nothing here is drawn yet.
 *   keywords         words that suggest this category in a prompt
 *   visualGaps       what the catalogue cannot draw yet for this category.
 *                    Honest coverage notes: a category is only as illustrated
 *                    as its garments and accessories.
 *
 * A garment belongs to a theme through its own `themes` list; garmentTypes
 * and accessoryTypes describe the wardrobe and are validated against it.
 */

/**
 * @typedef {{
 *   id: string, name: string, tagline: string, description: string,
 *   colours: string[], identity: { from: string, to: string, accent: string },
 *   garmentTypes: string[], accessoryTypes: string[], materials: string[],
 *   styles: string[], interpretations: Record<string, string>,
 *   keywords: string[], visualGaps: string[], version: number
 * }} Theme
 */

/** @type {Theme[]} */
export const themes = [
  {
    id: 'witch',
    name: 'Witch',
    tagline: 'A pointed hat, a long dark silhouette and something brewing.',
    description: 'The classic Halloween witch: wide-brimmed pointed hat, long dark dress or robe, a cape and a broom. Ranges from hedge witch to coven high priestess.',
    colours: ['black', 'violet', 'plum', 'moss', 'orange'],
    identity: { from: '#1f0b33', to: '#0d1f14', accent: '#a46ad6' },
    garmentTypes: ['dress', 'robe', 'gown', 'bodysuit', 'corset', 'skirt', 'cape', 'coat', 'boots', 'heels'],
    accessoryTypes: ['hat', 'circlet', 'horns', 'veil', 'choker', 'amulet', 'gloves', 'wings', 'staff', 'broom', 'mist', 'sparkle'],
    materials: ['wool', 'lace', 'velvet', 'tulle', 'leather'],
    styles: ['mystical', 'dark', 'whimsical'],
    interpretations: {
      funny: 'A witch whose broom has a flat tyre: cardboard L-plates, a crash helmet over the hat brim.',
      budget: 'Black dress you already own, a card cone hat with a paper-plate brim, a garden broom.',
      extravagant: 'Layered velvet robe, wired hat with a dramatic bent tip, a floor-sweeping cape.',
      scary: 'Bog witch: torn layers, moss stains, long fingers and a hood of rotted lace.',
      elegant: 'Fitted black lace midi, a velvet cape and a structured felt hat with a silver buckle.',
      unconventional: 'The cauldron itself: a rigid pot structure worn at the waist with foam bubbles.',
    },
    keywords: ['witch', 'coven', 'spell', 'broom', 'cauldron', 'hex', 'potion', 'warlock'],
    visualGaps: ['Cauldron structure', 'Hooded robe variant', 'Torn or distressed fabric edges'],
    version: 2,
  },
  {
    id: 'vampire',
    name: 'Vampire',
    tagline: 'High collars, a lined cape and a very old appetite.',
    description: 'The aristocratic vampire: tailored coat or satin gown, a high-collared cape with a blood-coloured lining, garnet jewellery and pale gloves.',
    colours: ['black', 'crimson', 'oxblood', 'ivory', 'silver'],
    identity: { from: '#2e0b18', to: '#1a0820', accent: '#c9a227' },
    garmentTypes: ['gown', 'suit', 'corset', 'vest', 'cape', 'coat', 'boots', 'heels'],
    accessoryTypes: ['crown', 'circlet', 'hat', 'mask', 'veil', 'choker', 'gloves', 'wings', 'cane', 'mist'],
    materials: ['velvet', 'satin', 'brocade', 'lace', 'silk'],
    styles: ['dramatic', 'elegant', 'seductive'],
    interpretations: {
      funny: 'A vampire on a juice cleanse: tomato-juice carton, sunscreen-white face, sunglasses.',
      budget: 'White shirt, black trousers, a cape cut from a black bin bag with a card collar.',
      extravagant: 'Velvet ballgown, a crimson-lined cape with a wired standing collar, a gold crown.',
      scary: 'Nosferatu: bald cap, long nails, a tight black coat buttoned to the throat.',
      elegant: 'Crimson satin sheath under a black lace corset and opera gloves.',
      unconventional: 'Vampire bat at rest: wings folded over the body as a rigid cocoon.',
    },
    keywords: ['vampire', 'dracula', 'fangs', 'blood', 'count', 'countess', 'bat', 'nosferatu'],
    visualGaps: ['Fangs and face detail', 'Male tailcoat with cravat'],
    version: 2,
  },
  {
    id: 'superhero',
    name: 'Superhero',
    tagline: 'A bodysuit, a cape and an emblem on the chest.',
    description: 'Comic-book heroes and villains: fitted bodysuit, a short or long cape, mask, gloves and boots, built around a chest emblem and a strong colour block.',
    colours: ['crimson', 'navy', 'gold', 'black', 'neon-cyan'],
    identity: { from: '#0e1b4a', to: '#5a0a14', accent: '#e2bc4a' },
    garmentTypes: ['bodysuit', 'cape', 'coat', 'boots'],
    accessoryTypes: ['mask', 'horns', 'gloves', 'sparkle', 'emblem'],
    materials: ['vinyl', 'satin', 'leather', 'metallic'],
    styles: ['bold', 'heroic', 'graphic'],
    interpretations: {
      funny: 'Captain Obvious: a cape, a chest emblem of an arrow pointing at the wearer.',
      budget: 'Coloured T-shirt and leggings, a felt emblem, a cape from an old curtain.',
      extravagant: 'Moulded foam armour panels over a printed bodysuit, a floor-length satin cape.',
      scary: 'A fallen hero: torn cape, cracked emblem, smoke effects.',
      elegant: 'Monochrome tailored bodysuit with a metallic emblem and a fluid satin cape.',
      unconventional: 'An invented power made literal: a hero whose cape is a wearable thundercloud.',
    },
    keywords: ['superhero', 'hero', 'villain', 'cape', 'super', 'comic', 'marvel', 'vigilante'],
    visualGaps: ['Moulded armour panels', 'Utility belt'],
    version: 2,
  },
  {
    id: 'princess',
    name: 'Princess',
    tagline: 'A full skirt, a crown and impeccable posture.',
    description: 'Fairy-tale royalty: a full-skirted gown, crown or tiara, long gloves and a cape for the coronation. From storybook sweet to wicked queen.',
    colours: ['pearl', 'gold', 'rose', 'lavender', 'crimson'],
    identity: { from: '#3a1446', to: '#1a2f5e', accent: '#f2e2b0' },
    garmentTypes: ['gown', 'dress', 'corset', 'skirt', 'cape', 'heels'],
    accessoryTypes: ['crown', 'circlet', 'halo', 'mask', 'choker', 'amulet', 'gloves', 'wings', 'sparkle'],
    materials: ['satin', 'tulle', 'velvet', 'brocade', 'chiffon'],
    styles: ['regal', 'elegant', 'romantic'],
    interpretations: {
      funny: 'A princess who kissed every frog: a gown covered in plush frogs, a lipstick-smudged crown.',
      budget: 'A tulle skirt over a leotard, a card crown with sequins, long white gloves.',
      extravagant: 'Ballgown with a structured petticoat, brocade bodice, train and a jewelled crown.',
      scary: 'The cursed princess: grey-washed gown, cobwebbed veil, a cracked crown.',
      elegant: 'A pearl chiffon column gown, a fine circlet and a satin cape.',
      unconventional: 'The pea: a princess sleeping on a stack of mattresses worn as a structure.',
    },
    keywords: ['princess', 'queen', 'royal', 'crown', 'tiara', 'fairy tale', 'ballgown', 'castle'],
    visualGaps: ['Tiara', 'Structured petticoat and train', 'Puff-sleeve ballgown bodice'],
    version: 2,
  },
  {
    id: 'ghost',
    name: 'Ghost',
    tagline: 'Pale layers, a drifting hem and nobody quite there.',
    description: 'Spirits and apparitions: pale floating layers, veils, mourning dress, lingering mist. From the bedsheet ghost to a Victorian spectre.',
    colours: ['white', 'pearl', 'grey', 'silver', 'black'],
    identity: { from: '#1c2433', to: '#0b0f1c', accent: '#c3c7d1' },
    garmentTypes: ['gown', 'suit', 'bodysuit', 'cape', 'coat', 'boots', 'heels'],
    accessoryTypes: ['hat', 'halo', 'mask', 'veil', 'choker', 'gloves', 'wings', 'mist'],
    materials: ['chiffon', 'organza', 'silk', 'lace', 'tulle'],
    styles: ['eerie', 'ethereal', 'melancholy'],
    interpretations: {
      funny: 'A ghost who is bad at haunting: a bedsheet with a "boo?" speech bubble.',
      budget: 'The classic bedsheet with eye holes, worn over a hat to keep it in place.',
      extravagant: 'Layered chiffon over a wired hoop so the hem floats, with veils and mist.',
      scary: 'A drowned spectre: wet-look grey layers, dripping hem, hollow eye makeup.',
      elegant: 'Victorian mourning ghost: tiered silk gown, lace veil, pale gloves.',
      unconventional: 'Ghost of a household object: the spirit of a haunted armchair.',
    },
    keywords: ['ghost', 'spirit', 'phantom', 'spectre', 'haunted', 'boo', 'poltergeist', 'apparition'],
    visualGaps: ['Bedsheet ghost drape', 'Floating hoop-supported hem', 'Wet-look fabric'],
    version: 2,
  },
  {
    id: 'pirate',
    name: 'Pirate',
    tagline: 'A long coat, a loose shirt and boots made for decks.',
    description: 'Golden-age pirates: a frock coat over a loose shirt and waistcoat, breeches, tall boots, a sash and a tricorn hat. Captain or deckhand.',
    colours: ['scarlet', 'black', 'ivory', 'brown', 'brass'],
    identity: { from: '#2a1606', to: '#0b1f2e', accent: '#d48a1e' },
    garmentTypes: ['suit', 'vest', 'coat', 'boots'],
    accessoryTypes: ['cane'],
    materials: ['wool', 'leather', 'cotton', 'brocade'],
    styles: ['adventurous', 'rugged', 'swashbuckling'],
    interpretations: {
      funny: 'A pirate who is seasick: green face, a bucket, a parrot taking the helm.',
      budget: 'A loose white shirt, a red sash, rolled jeans, a card tricorn and an eye patch.',
      extravagant: 'Brocade frock coat with deep cuffs, a feathered tricorn, layered sashes.',
      scary: 'Ghost-ship crew: barnacled coat, seaweed, rotted lace cuffs.',
      elegant: 'Pirate captain in a fitted scarlet coat, waistcoat and polished boots.',
      unconventional: 'The ship: a wearable galleon hull at the waist with sails on a back frame.',
    },
    keywords: ['pirate', 'captain', 'ship', 'treasure', 'sea', 'parrot', 'buccaneer', 'corsair'],
    visualGaps: ['Tricorn hat', 'Eye patch', 'Cutlass prop', 'Waist sash', 'Breeches with boot cuffs', 'Corset bodice worn over a loose shirt'],
    version: 2,
  },
  {
    id: 'cat',
    name: 'Cat',
    tagline: 'Ears, a tail and a look that says you are late with dinner.',
    description: 'Black cats and other felines: a fitted catsuit or dress, ears, a tail, whiskers and gloves. Easy to make, easy to personalise.',
    colours: ['black', 'charcoal', 'orange', 'white', 'gold'],
    identity: { from: '#14101c', to: '#2a1a08', accent: '#e2621c' },
    garmentTypes: ['bodysuit', 'skirt', 'boots', 'heels'],
    accessoryTypes: ['mask', 'choker', 'gloves'],
    materials: ['vinyl', 'velvet', 'cotton', 'tulle'],
    styles: ['playful', 'sleek', 'mischievous'],
    interpretations: {
      funny: 'A cat that knocked everything off the table: a skirt hung with plastic cups.',
      budget: 'Black clothes, a headband with card ears, eyeliner whiskers, a sock tail.',
      extravagant: 'Velvet catsuit, faux-fur ruff, jewelled collar and a wired tail.',
      scary: 'A witch’s familiar: glowing eyes, matted fur, a bell collar that never rings.',
      elegant: 'A sleek black vinyl catsuit, satin gloves and a gold bell choker.',
      unconventional: 'The cat in the box: a cardboard box structure with the wearer peeking out.',
    },
    keywords: ['cat', 'kitten', 'feline', 'meow', 'black cat', 'whiskers', 'tail', 'paws'],
    visualGaps: ['Cat ears headpiece', 'Tail', 'Whisker face paint overlay', 'Bell collar'],
    version: 2,
  },
  {
    id: 'skeleton',
    name: 'Skeleton',
    tagline: 'All the bones on the outside.',
    description: 'Skeletons and skull costumes: a black base layer printed with bones, skull face paint, gloves, and a sharp top hat for a dapper skeleton.',
    colours: ['black', 'white', 'ivory', 'grey', 'gold'],
    identity: { from: '#0c0c12', to: '#22222e', accent: '#efe6d2' },
    garmentTypes: ['bodysuit', 'suit', 'coat', 'boots'],
    accessoryTypes: ['hat', 'mask', 'gloves', 'cane', 'mist'],
    materials: ['cotton', 'wool', 'vinyl'],
    styles: ['graphic', 'spooky', 'dapper'],
    interpretations: {
      funny: 'A skeleton that skipped leg day: full ribcage, tiny matchstick leg bones.',
      budget: 'Black leggings and top with white tape bones, a printed skull mask.',
      extravagant: 'Día de Muertos-inspired dapper skeleton: tailcoat, flowers, top hat.',
      scary: 'Glow-in-the-dark bones under ragged black gauze, mist at the feet.',
      elegant: 'Fine embroidered bone motif on a black suit, white gloves, a silver cane.',
      unconventional: 'An X-ray: the wearer in a rigid frame "screen" showing only bones.',
    },
    keywords: ['skeleton', 'skull', 'bones', 'bony', 'grim', 'dead', 'undead', 'calavera'],
    visualGaps: ['Bone print overlay on the base layer', 'Skull face paint overlay', 'Rib cage detail'],
    version: 2,
  },
  {
    id: 'clown',
    name: 'Clown',
    tagline: 'Stripes, a ruff and a smile that may not be friendly.',
    description: 'Circus clowns, from cheerful to sinister: striped trousers, a ruffled collar, a bright coat, oversized shoes and a top hat or wig.',
    colours: ['scarlet', 'white', 'gold', 'black', 'neon-magenta'],
    identity: { from: '#3a0606', to: '#1a0d2e', accent: '#e8621a' },
    garmentTypes: ['suit', 'dress', 'vest', 'coat', 'boots'],
    accessoryTypes: ['hat', 'mask', 'gloves', 'cane', 'sparkle'],
    materials: ['wool', 'satin', 'sequin', 'cotton'],
    styles: ['theatrical', 'playful', 'unsettling'],
    interpretations: {
      funny: 'A clown car breakdown: a cardboard car body held up by braces, fourteen balloons.',
      budget: 'Big shirt, braces, a red foam nose and face paint; balloon accessories.',
      extravagant: 'Ringmaster-clown: sequinned tailcoat, giant ruff, a cracked top hat.',
      scary: 'The sinister clown: grimy satin, a stretched smile, balloons that are too red.',
      elegant: 'Pierrot: white satin with black pompoms and a pleated ruff.',
      unconventional: 'The jack-in-the-box: a rigid box structure with the clown springing out.',
    },
    keywords: ['clown', 'circus', 'jester', 'ringmaster', 'joker', 'pierrot', 'harlequin', 'balloon'],
    visualGaps: ['Neck ruff', 'Red nose and face paint', 'Oversized shoes', 'Clown wig'],
    version: 2,
  },
  {
    id: 'pumpkin',
    name: 'Pumpkin',
    tagline: 'Round, orange and lit from within.',
    description: 'Pumpkins and jack-o’-lanterns: an orange dress or a rigid pumpkin shell, leafy green accents, a stem hat and a carved glowing face.',
    colours: ['orange', 'amber', 'moss', 'forest', 'black'],
    identity: { from: '#3a1a02', to: '#14200a', accent: '#e2621c' },
    garmentTypes: ['dress', 'skirt', 'cape', 'boots'],
    accessoryTypes: ['circlet', 'mist'],
    materials: ['organza', 'tulle', 'wool'],
    styles: ['cheerful', 'cosy', 'seasonal'],
    interpretations: {
      funny: 'A pumpkin spice latte: a cup-shaped body, foam hat, cinnamon stick wand.',
      budget: 'An orange top, a green felt stem headband and a face drawn with black felt.',
      extravagant: 'A wired organza pumpkin skirt with ribbed panels, vine sleeves, LED glow.',
      scary: 'A rotting jack-o’-lantern: caved-in shell, mould, candle smoke.',
      elegant: 'A burnt-orange organza dress with a leaf-edged shoulder cape.',
      unconventional: 'The pumpkin patch: a skirt planted with small pumpkins and vines.',
    },
    keywords: ['pumpkin', 'jack-o-lantern', 'jack o lantern', 'gourd', 'harvest', 'patch', 'squash', 'autumn'],
    visualGaps: ['Rigid pumpkin shell structure', 'Stem hat', 'Carved face', 'Inner glow effect'],
    version: 2,
  },
];
