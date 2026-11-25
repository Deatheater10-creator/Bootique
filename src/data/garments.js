/**
 * KIROWEEN — Garment catalogue
 *
 * Main garments, secondary garments, outerwear and footwear.
 * Record shape follows design.md §8, with these additions:
 *   description   garment copy for the preview (FR-05)
 *   construction  how a real version is built (fabric, boning, closures)
 *   excludes      types this item can never be worn with (both directions)
 *   footwearOver  legwear (bodysuit, trousers) is tucked into footwear,
 *                 so footwear is drawn over it instead of under the hem
 *   concepts      free-form concepts the item suits when it is not tied to
 *                 a theme (optional)
 *
 * Field rules (enforced by validateCatalogue in catalogue.js)
 *   type           a key of TYPES in taxonomy.js; decides slot and class
 *   layer          design.md layer category for that slot (SLOT_LAYER)
 *   themes         theme ids (themes.js) this item belongs to; an item needs
 *                  at least one theme or one concept
 *   colours        colour ids, primary first; the renderer paints with them
 *   materials      material ids, primary first
 *   compatibleWith main-garment types this item can be worn with ('*' = any).
 *                  Main garments leave it empty.
 *   animation      'sway' | 'flow' | 'shimmer' | null (ignored for rigid types)
 *   asset          asset-manifest id (manifest.js), never a file path
 */

/**
 * @typedef {{
 *   id: string, name: string, type: string, layer: number,
 *   description: string, construction: string, themes: string[], concepts?: string[],
 *   colours: string[], materials: string[], compatibleWith: string[], excludes?: string[],
 *   footwearOver?: boolean, animation: 'sway'|'flow'|'shimmer'|null,
 *   asset: string, version: number
 * }} Garment
 */

const ANY = ['*'];

/** @type {Garment[]} */
export const garments = [
  // ── Main garments ──────────────────────────────────────────
  {
    id: 'gown-velvet-ball', name: 'Oxblood Velvet Ballgown', type: 'gown', layer: 2,
    description: 'Floor-length velvet ballgown with a sweetheart bodice, long sleeves and a gold-trimmed hem.',
    construction: 'Boned bodice with a back zip; full circle skirt gathered at the waist seam over a net petticoat; gold braid stitched along the hem.',
    themes: ['vampire', 'princess'],
    colours: ['oxblood', 'gold'], materials: ['velvet'],
    compatibleWith: [], animation: 'sway', asset: 'garments/gown-velvet-ball', version: 2,
  },
  {
    id: 'gown-brocade-court', name: 'Black Brocade Court Gown', type: 'gown', layer: 2,
    description: 'Structured court gown in black brocade with a gold waistband.',
    construction: 'Square-neck bodice with spiral steel boning; box-pleated brocade skirt; grosgrain waistband hooked at the back.',
    themes: ['vampire', 'witch'],
    colours: ['black', 'gold'], materials: ['brocade'],
    compatibleWith: [], animation: 'sway', asset: 'garments/gown-brocade-court', version: 2,
  },
  {
    id: 'gown-mourning-tiered', name: 'Tiered Mourning Gown', type: 'gown', layer: 2,
    description: 'High-necked silk mourning gown with three ruffled tiers and plum trim.',
    construction: 'High collar with covered buttons down the back; three gathered silk tiers sewn to a fitted underskirt.',
    themes: ['ghost', 'witch'],
    colours: ['black', 'plum'], materials: ['silk'],
    compatibleWith: [], animation: 'sway', asset: 'garments/gown-mourning-tiered', version: 2,
  },
  {
    id: 'gown-celestial-column', name: 'Pearl Chiffon Column Gown', type: 'gown', layer: 2,
    description: 'Fluid floor-length column gown in layered pearl chiffon with gold edging.',
    construction: 'Two chiffon layers over a satin slip; narrow shoulder straps; rolled hem edged with gold binding.',
    themes: ['princess', 'ghost'],
    colours: ['pearl', 'gold'], materials: ['chiffon'],
    compatibleWith: [], animation: 'sway', asset: 'garments/gown-celestial-column', version: 2,
  },
  {
    id: 'gown-crimson-sheath', name: 'Crimson Satin Sheath', type: 'gown', layer: 2,
    description: 'Bias-cut satin sheath with a thigh-high slit and black edging.',
    construction: 'Bias-cut satin with an invisible side zip; slit faced and edged in black satin binding.',
    themes: ['vampire'],
    colours: ['crimson', 'black'], materials: ['satin'],
    compatibleWith: [], animation: 'shimmer', asset: 'garments/gown-crimson-sheath', version: 2,
  },
  {
    id: 'gown-satin-buttoned', name: 'Oxblood Buttoned Satin Gown', type: 'gown', layer: 2,
    description: 'Column gown in oxblood satin with a row of covered buttons down the front.',
    construction: 'Bias-cut satin over a fitted lining; covered self-fabric buttons with worked loops down the centre front; black satin binding at the neckline.',
    themes: ['vampire'],
    colours: ['oxblood', 'black'], materials: ['satin'],
    compatibleWith: [], animation: 'shimmer', asset: 'garments/gown-satin-buttoned', version: 2,
  },
  {
    id: 'dress-moss-midi', name: 'Moss Organza Midi Dress', type: 'dress', layer: 2,
    description: 'A-line midi dress in layered moss organza with puffed sleeves.',
    construction: 'Fitted cotton bodice lining; two organza skirt layers with a wired hem; elasticated puff sleeves.',
    themes: ['witch', 'pumpkin'],
    colours: ['moss', 'amber'], materials: ['organza'],
    compatibleWith: [], animation: 'sway', asset: 'garments/dress-moss-midi', version: 2,
  },
  {
    id: 'dress-violet-lace', name: 'Violet Lace Midi Dress', type: 'dress', layer: 2,
    description: 'Long-sleeved lace midi dress in deep violet with black trim.',
    construction: 'Corded lace over a matching jersey lining; set-in long sleeves with lace cuffs; back zip.',
    themes: ['witch', 'princess'],
    colours: ['violet', 'black'], materials: ['lace'],
    compatibleWith: [], animation: 'sway', asset: 'garments/dress-violet-lace', version: 2,
  },
  {
    id: 'dress-sequin-showgirl', name: 'Scarlet Sequin Showgirl Dress', type: 'dress', layer: 2,
    description: 'Sleeveless sequinned A-line dress in scarlet with a gold hem.',
    construction: 'Sequin-on-mesh fabric over a stretch lining; gold lamé hem band.',
    themes: ['clown'],
    colours: ['scarlet', 'gold'], materials: ['sequin'],
    compatibleWith: [], animation: 'shimmer', asset: 'garments/dress-sequin-showgirl', version: 2,
  },
  {
    id: 'bodysuit-circuit', name: 'Circuit-Seam Vinyl Bodysuit', type: 'bodysuit', layer: 2,
    description: 'Long-sleeved black vinyl bodysuit with glowing circuit seams.',
    construction: 'Stretch vinyl with a back zip; seams piped with glow tape over a thin battery-powered EL wire.',
    themes: ['superhero', 'witch', 'cat'],
    colours: ['black', 'neon-cyan'], materials: ['vinyl'],
    compatibleWith: [], footwearOver: true, animation: 'shimmer', asset: 'garments/bodysuit-circuit', version: 2,
  },
  {
    id: 'bodysuit-phantom', name: 'Seamless Base Bodysuit', type: 'bodysuit', layer: 2,
    description: 'Seamless full-length bodysuit with fine panel lines. Works as a base layer under structures.',
    construction: 'Four-way stretch jersey; flatlock panel seams; thumb loops keep the sleeves in place.',
    themes: ['superhero', 'ghost', 'skeleton'],
    colours: ['white', 'silver'], materials: ['vinyl'],
    compatibleWith: [], footwearOver: true, animation: null, asset: 'garments/bodysuit-phantom', version: 2,
  },
  {
    id: 'bodysuit-hero-panel', name: 'Panelled Hero Bodysuit', type: 'bodysuit', layer: 2,
    description: 'Navy vinyl bodysuit with scarlet panel seams and a built-in belt line.',
    construction: 'Stretch vinyl on a four-way stretch lining; scarlet vinyl panels topstitched on; back zip; separate scarlet belt on a webbing core.',
    themes: ['superhero'],
    colours: ['navy', 'scarlet'], materials: ['vinyl'],
    compatibleWith: [], footwearOver: true, animation: null, asset: 'garments/bodysuit-hero-panel', version: 1,
  },
  {
    id: 'suit-ringmaster', name: 'Ruffled Shirt and Striped Trousers', type: 'suit', layer: 2,
    description: 'Ivory ruffled shirt over charcoal trousers with a cream stripe.',
    construction: 'Cotton shirt with a gathered jabot front; wool trousers with a ribbon stripe topstitched down each side seam.',
    themes: ['clown', 'pirate'],
    colours: ['charcoal', 'ivory'], materials: ['wool'],
    compatibleWith: [], footwearOver: true, animation: null, asset: 'garments/suit-ringmaster', version: 2,
  },
  {
    id: 'suit-aristocrat', name: 'Silk Shirt and Tailored Trousers', type: 'suit', layer: 2,
    description: 'Ivory silk shirt with a lace jabot over slim black trousers.',
    construction: 'Silk shirt with a detachable lace jabot; flat-front wool trousers with a fly zip.',
    themes: ['vampire', 'ghost', 'pirate', 'skeleton'],
    colours: ['black', 'ivory'], materials: ['silk'],
    compatibleWith: [], footwearOver: true, animation: null, asset: 'garments/suit-aristocrat', version: 2,
  },
  {
    id: 'robe-midnight', name: 'Midnight Velvet Robe', type: 'robe', layer: 2,
    description: 'Floor-length velvet robe with bell sleeves and a silver front band.',
    construction: 'Velvet with a satin lining; front band hides hook-and-eye closures; bell sleeves cut on the bias.',
    themes: ['witch'],
    colours: ['navy', 'silver'], materials: ['velvet'],
    compatibleWith: [], animation: 'sway', asset: 'garments/robe-midnight', version: 2,
  },
  {
    id: 'robe-forest', name: 'Moss Wool Robe', type: 'robe', layer: 2,
    description: 'Heavy wool robe in forest green with amber embroidery bands.',
    construction: 'Boiled wool, unlined; embroidered amber bands topstitched along the front and hem.',
    themes: ['witch'],
    colours: ['forest', 'amber'], materials: ['wool'],
    compatibleWith: [], animation: 'sway', asset: 'garments/robe-forest', version: 2,
  },

  // ── Secondary garments ─────────────────────────────────────
  {
    id: 'corset-leather', name: 'Distressed Leather Corset', type: 'corset', layer: 3,
    description: 'Front-laced corset in worn brown leather.',
    construction: 'Six leather panels with spring-steel boning in stitched channels; front lacing through brass grommets.',
    themes: ['witch'],
    colours: ['brown', 'amber'], materials: ['leather'],
    compatibleWith: ['gown', 'dress', 'bodysuit'], animation: null, asset: 'garments/corset-leather', version: 2,
  },
  {
    id: 'corset-lace', name: 'Black Lace Corset', type: 'corset', layer: 3,
    description: 'Boned black lace corset with burgundy lacing.',
    construction: 'Lace over coutil with eight boning channels; front busk; burgundy ribbon lacing at the centre front.',
    themes: ['vampire', 'witch', 'princess'],
    colours: ['black', 'burgundy'], materials: ['lace'],
    compatibleWith: ['gown', 'dress'], animation: null, asset: 'garments/corset-lace', version: 2,
  },
  {
    id: 'skirt-tulle-moss', name: 'Layered Moss Tulle Overskirt', type: 'skirt', layer: 3,
    description: 'Three uneven layers of moss, forest and amber tulle.',
    construction: 'Three tulle layers gathered onto a grosgrain waistband; raw-cut hems stay crisp without hemming.',
    themes: ['witch', 'pumpkin'],
    colours: ['moss', 'forest', 'amber'], materials: ['tulle'],
    compatibleWith: ['bodysuit', 'dress'], animation: 'sway', asset: 'garments/skirt-tulle-moss', version: 2,
  },
  {
    id: 'skirt-tulle-midnight', name: 'Midnight Tulle Overskirt', type: 'skirt', layer: 3,
    description: 'Layered violet and black tulle with a neon underlayer.',
    construction: 'Two tulle layers over a neon mesh underlayer, gathered onto an elastic waistband.',
    themes: ['witch', 'princess', 'cat'],
    colours: ['violet', 'black', 'neon-magenta'], materials: ['tulle'],
    compatibleWith: ['bodysuit', 'dress'], animation: 'sway', asset: 'garments/skirt-tulle-midnight', version: 2,
  },
  {
    id: 'vest-brocade', name: 'Gold Brocade Waistcoat', type: 'vest', layer: 3,
    description: 'Fitted gold brocade waistcoat with black buttons.',
    construction: 'Brocade front, lining back with an adjustable buckle strap; three shank buttons.',
    themes: ['pirate', 'clown', 'vampire'],
    colours: ['gold', 'black'], materials: ['brocade'],
    compatibleWith: ['suit'], animation: 'shimmer', asset: 'garments/vest-brocade', version: 2,
  },

  // ── Outerwear ──────────────────────────────────────────────
  {
    id: 'cape-black-floor', name: 'Floor-Length Black Cape', type: 'cape', layer: 4,
    description: 'Black velvet cape that sweeps the floor, lined in crimson.',
    construction: 'Full half-circle velvet cape with a satin lining; shaped shoulder seams so it sits on the body; hook-and-chain clasp.',
    themes: ['vampire', 'witch', 'superhero', 'ghost'],
    colours: ['black', 'crimson'], materials: ['velvet'],
    compatibleWith: ANY, excludes: ['wings'], animation: 'flow', asset: 'garments/cape-black-floor', version: 2,
  },
  {
    id: 'cape-high-collar', name: 'High-Collar Velvet Cape', type: 'cape', layer: 4,
    description: 'Floor-length black velvet cape with a tall standing collar, lined in crimson.',
    construction: 'Full half-circle velvet cape with crimson satin lining; wired, interfaced standing collar; hook-and-chain clasp at the throat.',
    themes: ['vampire'],
    colours: ['black', 'crimson'], materials: ['velvet'],
    compatibleWith: ANY, excludes: ['wings'], animation: 'flow', asset: 'garments/cape-high-collar', version: 2,
  },
  {
    id: 'cape-crimson-royal', name: 'Crimson Royal Cape', type: 'cape', layer: 4,
    description: 'Crimson velvet cape with a gold lining and clasp.',
    construction: 'Half-circle velvet cape lined in gold satin; weighted hem; brass lion-head clasp.',
    themes: ['vampire', 'princess', 'superhero'],
    colours: ['crimson', 'gold'], materials: ['velvet'],
    compatibleWith: ANY, excludes: ['wings'], animation: 'flow', asset: 'garments/cape-crimson-royal', version: 2,
  },
  {
    id: 'cape-starfield', name: 'Silver Starfield Cape', type: 'cape', layer: 4,
    description: 'Midnight satin cape scattered with silver stars.',
    construction: 'Unlined satin cape; stars cut from metallic vinyl and heat-pressed on.',
    themes: ['witch', 'princess', 'superhero'],
    colours: ['midnight', 'silver'], materials: ['satin'],
    compatibleWith: ANY, excludes: ['wings'], animation: 'flow', asset: 'garments/cape-starfield', version: 2,
  },
  {
    id: 'cape-leaf-shoulder', name: 'Leaf-Edged Shoulder Cape', type: 'cape', layer: 4,
    description: 'Hip-length wool shoulder cape with an amber leaf edge.',
    construction: 'Boiled-wool capelet; scalloped felt leaf edge stitched on by hand; toggle closure.',
    themes: ['witch', 'pumpkin'],
    colours: ['forest', 'amber'], materials: ['wool'],
    compatibleWith: ANY, excludes: ['wings'], animation: 'flow', asset: 'garments/cape-leaf-shoulder', version: 2,
  },
  {
    id: 'coat-tail-scarlet', name: 'Scarlet Tailcoat', type: 'coat', layer: 4,
    description: 'Scarlet wool tailcoat with black lapels and brass buttons.',
    construction: 'Wool tailcoat with canvas-interfaced lapels, a split back tail and brass shank buttons.',
    themes: ['clown', 'pirate'],
    colours: ['scarlet', 'black', 'gold'], materials: ['wool'],
    compatibleWith: ['suit', 'dress', 'bodysuit'], excludes: ['wings'], animation: 'flow', asset: 'garments/coat-tail-scarlet', version: 2,
  },
  {
    id: 'coat-tail-black', name: 'Black Velvet Tailcoat', type: 'coat', layer: 4,
    description: 'Black velvet tailcoat with crimson lapels and silver buttons.',
    construction: 'Velvet tailcoat with satin-faced crimson lapels; silver buttons; split tail.',
    themes: ['vampire', 'ghost', 'skeleton'],
    colours: ['black', 'crimson', 'silver'], materials: ['velvet'],
    compatibleWith: ['suit'], excludes: ['wings'], animation: 'flow', asset: 'garments/coat-tail-black', version: 2,
  },
  {
    id: 'coat-duster-vinyl', name: 'Holographic Vinyl Duster', type: 'coat', layer: 4,
    description: 'Calf-length vinyl duster with a neon collar.',
    construction: 'Vinyl duster with taped seams; neon collar backed with stiff interfacing.',
    themes: ['superhero', 'witch'],
    colours: ['black', 'neon-magenta', 'silver'], materials: ['vinyl'],
    compatibleWith: ['bodysuit', 'suit', 'dress'], excludes: ['wings'], animation: 'flow', asset: 'garments/coat-duster-vinyl', version: 2,
  },
  {
    id: 'coat-long-ghost', name: 'Ghost-White Long Coat', type: 'coat', layer: 4,
    description: 'Sharp calf-length wool coat in white with a midnight collar.',
    construction: 'Double-faced wool coat with a notched collar and a belted waist.',
    themes: ['ghost', 'superhero'],
    colours: ['white', 'midnight', 'silver'], materials: ['wool'],
    compatibleWith: ['bodysuit', 'suit'], excludes: ['wings'], animation: 'flow', asset: 'garments/coat-long-ghost', version: 2,
  },

  // ── Footwear ───────────────────────────────────────────────
  {
    id: 'boots-heeled-black', name: 'Black Heeled Knee Boots', type: 'boots', layer: 3,
    description: 'Knee-high heeled leather boots with gold buckles.',
    construction: 'Leather uppers with a side zip, stacked 5 cm heel and decorative buckle straps.',
    themes: ['witch', 'vampire', 'pirate', 'cat', 'superhero', 'skeleton', 'clown'],
    concepts: ['chess'],
    colours: ['black', 'gold'], materials: ['leather'],
    compatibleWith: ANY, animation: null, asset: 'garments/boots-heeled-black', version: 2,
  },
  {
    id: 'boots-platform-neon', name: 'Neon Platform Boots', type: 'boots', layer: 3,
    description: 'Knee-high vinyl platform boots with glowing soles.',
    construction: 'Vinyl uppers on a 7 cm platform sole with a translucent edge lit by an LED strip.',
    themes: ['superhero', 'clown', 'witch'],
    colours: ['black', 'neon-magenta'], materials: ['vinyl'],
    compatibleWith: ANY, animation: null, asset: 'garments/boots-platform-neon', version: 2,
  },
  {
    id: 'cape-hero-satin', name: 'Hero Satin Cape', type: 'cape', layer: 4,
    description: 'Hip-length scarlet satin cape with a gold trim.',
    construction: 'Weighted satin with a gold bias-bound edge; neck tie closure with a hidden snap; hem weight keeps it hanging.',
    themes: ['superhero'],
    colours: ['scarlet', 'gold'], materials: ['satin'],
    compatibleWith: ANY, excludes: ['wings'], animation: 'flow', asset: 'garments/cape-hero-satin', version: 1,
  },
  {
    id: 'boots-hero-knee', name: 'Vinyl Hero Boots', type: 'boots', layer: 3,
    description: 'Flat knee-high scarlet vinyl boots with a black sole.',
    construction: 'Vinyl over a stretch knit shaft with a side zip; flat rubber sole; black trim at the top edge.',
    themes: ['superhero'],
    colours: ['scarlet', 'black'], materials: ['vinyl'],
    compatibleWith: ANY, animation: null, asset: 'garments/boots-hero-knee', version: 1,
  },
  {
    id: 'boots-bark', name: 'Bark Leather Boots', type: 'boots', layer: 3,
    description: 'Flat knee boots in bark-brown leather with amber straps.',
    construction: 'Flat leather boots with a pull-on shaft and two buckled amber straps.',
    themes: ['witch', 'pirate', 'pumpkin'],
    colours: ['brown', 'amber'], materials: ['leather'],
    compatibleWith: ANY, animation: null, asset: 'garments/boots-bark', version: 2,
  },
  {
    id: 'boots-ghost', name: 'Silver Knee Boots', type: 'boots', layer: 3,
    description: 'Pale knee boots with a silver sheen.',
    construction: 'Vinyl knee boots with a side zip and a 4 cm heel.',
    themes: ['ghost', 'superhero', 'skeleton'],
    colours: ['white', 'silver'], materials: ['vinyl'],
    compatibleWith: ANY, animation: null, asset: 'garments/boots-ghost', version: 2,
  },
  {
    id: 'heels-satin', name: 'Satin Court Heels', type: 'heels', layer: 3,
    description: 'Pointed satin court heels with a fine ankle strap.',
    construction: 'Satin-covered court shoes on an 8 cm heel with a buckled ankle strap.',
    themes: ['princess', 'vampire', 'witch', 'cat', 'ghost'],
    colours: ['black', 'gold'], materials: ['satin'],
    compatibleWith: ANY, animation: null, asset: 'garments/heels-satin', version: 2,
  },
];
