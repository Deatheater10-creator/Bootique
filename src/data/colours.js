/**
 * KIROWEEN — Costume colour vocabulary
 *
 * Catalogue records refer to colours by id ("burgundy"), never by hex, so a
 * shade can be retuned in one place and outfit records stay small.
 * These are costume (fabric) colours, separate from the UI design tokens.
 */

/** @typedef {{ id: string, label: string, hex: string }} CostumeColour */

/** @type {CostumeColour[]} */
export const colours = [
  { id: 'black',        label: 'Black',        hex: '#16121c' },
  { id: 'charcoal',     label: 'Charcoal',     hex: '#2c2833' },
  { id: 'grey',         label: 'Ash grey',     hex: '#6e6a7a' },
  { id: 'silver',       label: 'Silver',       hex: '#c3c7d1' },
  { id: 'white',        label: 'Ghost white',  hex: '#eef0f6' },
  { id: 'pearl',        label: 'Pearl',        hex: '#e4dfec' },
  { id: 'ivory',        label: 'Ivory',        hex: '#efe6d2' },
  { id: 'champagne',    label: 'Champagne',    hex: '#f2e2b0' },
  { id: 'gold',         label: 'Gold',         hex: '#c9a227' },
  { id: 'brass',        label: 'Aged brass',   hex: '#a8873a' },
  { id: 'amber',        label: 'Amber',        hex: '#d48a1e' },
  { id: 'orange',       label: 'Pumpkin',      hex: '#e2621c' },
  { id: 'scarlet',      label: 'Scarlet',      hex: '#c4252c' },
  { id: 'crimson',      label: 'Crimson',      hex: '#9c1430' },
  { id: 'burgundy',     label: 'Burgundy',     hex: '#6e1630' },
  { id: 'oxblood',      label: 'Oxblood',      hex: '#4a0e1c' },
  { id: 'rose',         label: 'Dusk rose',    hex: '#b9566f' },
  { id: 'plum',         label: 'Plum',         hex: '#4b1c4c' },
  { id: 'violet',       label: 'Violet',       hex: '#5b1fa8' },
  { id: 'lavender',     label: 'Lavender',     hex: '#b892d4' },
  { id: 'neon-magenta', label: 'Neon magenta', hex: '#e126c6' },
  { id: 'neon-cyan',    label: 'Neon cyan',    hex: '#23d3ea' },
  { id: 'teal',         label: 'Teal',         hex: '#0f7480' },
  { id: 'midnight',     label: 'Midnight',     hex: '#0e1b3e' },
  { id: 'navy',         label: 'Navy',         hex: '#1d2b56' },
  { id: 'emerald',      label: 'Emerald',      hex: '#1f6b4a' },
  { id: 'forest',       label: 'Forest',       hex: '#1f3d2a' },
  { id: 'moss',         label: 'Moss',         hex: '#56702f' },
  { id: 'brown',        label: 'Bark brown',   hex: '#5a3a24' },
  { id: 'rust',         label: 'Rust',         hex: '#8a3b1c' },
];

const byId = new Map(colours.map(c => [c.id, c]));

/** @param {string} id @returns {CostumeColour|undefined} */
export function getColour(id) {
  return byId.get(id);
}
