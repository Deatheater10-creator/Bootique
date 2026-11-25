/**
 * KIROWEEN — Costume material vocabulary
 *
 * How the renderer should treat a material on procedural art:
 *   finish     base shading model
 *              matte · sheen · velvet · sheer · textured · metallic · rigid
 *   texture    surface structure drawn over the base (grain, felt, weave,
 *              lace, brocade, feather, mesh, sequin, stone, wood, straw).
 *              Velvet has none: its look comes from light, not a pattern.
 *   sheen      0–1 highlight strength (sheen, metallic)
 *   drape      fluid · soft · structured · rigid. Controls fold strength
 *              and whether the motion layer may sway it.
 *   foldStyle  how a fold catches light on this material:
 *              velvet   pile seen side-on: pale glow on ridges, deep troughs
 *              specular a narrow bright streak on the ridge (satin, silk)
 *              hard     a sharp white streak (vinyl, metal, sequins)
 *              soft     shadow only, faint highlight (wool, cotton, sheers)
 *              creased  short sharp creases (leather)
 *              none     rigid builds do not fold
 *   rim        light catches the edge of the silhouette (velvet pile)
 *   thickness  0–1 visual edge depth at hems, cuffs and cut edges
 *
 * These are cues for an illustrated preview. They are not a physical
 * material simulation, and procedural art is not photorealistic.
 */

/**
 * @typedef {'matte'|'sheen'|'velvet'|'sheer'|'textured'|'metallic'|'rigid'} MaterialFinish
 * @typedef {{ id: string, label: string, finish: MaterialFinish, texture?: string,
 *             sheen?: number, drape: 'fluid'|'soft'|'structured'|'rigid',
 *             foldStyle: 'velvet'|'specular'|'hard'|'soft'|'creased'|'none',
 *             rim?: boolean, thickness: number }} Material
 */

/** @type {Material[]} */
export const materials = [
  // Fabrics
  { id: 'velvet',   label: 'Velvet',             finish: 'velvet',                       drape: 'soft',       foldStyle: 'velvet',   rim: true, thickness: 0.6 },
  { id: 'satin',    label: 'Satin',              finish: 'sheen',                        sheen: 0.75, drape: 'fluid',      foldStyle: 'specular', thickness: 0.25 },
  { id: 'silk',     label: 'Silk',               finish: 'sheen',                        sheen: 0.55, drape: 'fluid',      foldStyle: 'specular', thickness: 0.2 },
  { id: 'vinyl',    label: 'Vinyl',              finish: 'sheen',                        sheen: 0.95, drape: 'structured', foldStyle: 'hard',     thickness: 0.35 },
  { id: 'leather',  label: 'Distressed leather', finish: 'sheen',    texture: 'grain',   sheen: 0.25, drape: 'structured', foldStyle: 'creased',  thickness: 0.7 },
  { id: 'wool',     label: 'Wool',               finish: 'matte',    texture: 'felt',                 drape: 'soft',       foldStyle: 'soft',     thickness: 0.65 },
  { id: 'cotton',   label: 'Cotton',             finish: 'matte',    texture: 'weave',                drape: 'soft',       foldStyle: 'soft',     thickness: 0.35 },
  { id: 'tulle',    label: 'Layered tulle',      finish: 'sheer',    texture: 'mesh',                 drape: 'soft',       foldStyle: 'soft',     thickness: 0.1 },
  { id: 'organza',  label: 'Wired organza',      finish: 'sheer',                                     drape: 'structured', foldStyle: 'soft',     thickness: 0.1 },
  { id: 'chiffon',  label: 'Chiffon',            finish: 'sheer',                                     drape: 'fluid',      foldStyle: 'soft',     thickness: 0.1 },
  { id: 'lace',     label: 'Lace',               finish: 'textured', texture: 'lace',                 drape: 'soft',       foldStyle: 'soft',     thickness: 0.2 },
  { id: 'brocade',  label: 'Brocade',            finish: 'textured', texture: 'brocade',              drape: 'structured', foldStyle: 'soft',     thickness: 0.6 },
  { id: 'feather',  label: 'Feathers',           finish: 'textured', texture: 'feather',              drape: 'soft',       foldStyle: 'soft',     thickness: 0.5 },
  { id: 'metallic', label: 'Metallic',           finish: 'metallic',                     sheen: 0.8,  drape: 'rigid',      foldStyle: 'none',     thickness: 0.4 },
  { id: 'sequin',   label: 'Sequins',            finish: 'metallic', texture: 'sequin',  sheen: 0.6,  drape: 'soft',       foldStyle: 'hard',     thickness: 0.3 },
  // Build materials for structures and props
  { id: 'eva-foam', label: 'Painted EVA foam',   finish: 'rigid',    texture: 'stone',                drape: 'rigid',      foldStyle: 'none',     thickness: 0.9 },
  { id: 'wood',     label: 'Wood',               finish: 'rigid',    texture: 'wood',                 drape: 'rigid',      foldStyle: 'none',     thickness: 0.8 },
  { id: 'straw',    label: 'Bound straw',        finish: 'textured', texture: 'straw',                drape: 'structured', foldStyle: 'soft',     thickness: 0.5 },
];

const byId = new Map(materials.map(m => [m.id, m]));

/** @param {string} id @returns {Material|undefined} */
export function getMaterial(id) {
  return byId.get(id);
}
