/**
 * KIROWEEN — Fabric and surface painting for procedural art
 *
 * Turns a colour + material into SVG paint: shading gradients per finish,
 * repeating surface textures per material, and clip paths used to draw
 * edge thickness inside a shape. Materials are told apart by surface
 * structure (pile, grain, weave, mesh, cut-outs), not only by hue.
 *
 * This is illustration, not physically based rendering. Pure string
 * output, no DOM.
 */

// ── Colour maths ────────────────────────────────────────────

const clamp = n => Math.max(0, Math.min(255, Math.round(n)));

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const v = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  return [0, 2, 4].map(i => parseInt(v.slice(i, i + 2), 16));
}
export const rgbToHex = rgb => '#' + rgb.map(c => clamp(c).toString(16).padStart(2, '0')).join('');

/** Blend `hex` toward `toward` by t (0–1). */
export function mix(hex, toward, t) {
  const a = hexToRgb(hex), b = hexToRgb(toward);
  return rgbToHex(a.map((c, i) => c + (b[i] - c) * t));
}
export const lighten = (hex, t) => mix(hex, '#ffffff', t);
export const darken  = (hex, t) => mix(hex, '#000000', t);

/** Drain colour toward the grey of the same lightness (t 0–1), so pale
 *  colours get greyer without getting darker. */
function greyed(hex, t) {
  const [r, g, b] = hexToRgb(hex);
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return mix(hex, rgbToHex([y, y, y]), t);
}

/** Perceived lightness 0–1, used to keep stitching visible on dark cloth. */
export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/** Thread colour for seams: a little lighter on dark cloth, darker on light. */
export const stitchColour = hex => (luminance(hex) < 0.35 ? lighten(hex, 0.38) : darken(hex, 0.32));

// ── Surface textures ────────────────────────────────────────
// Each returns [size, svg] for a repeating tile, drawn over the base fill.
const TEXTURES = {
  pile:    (ink, deep) => [6, `<path d="M 0 6 L 6 0" stroke="${deep}" stroke-width="1.6" opacity=".55"/><path d="M -1 1 L 1 -1 M 5 7 L 7 5" stroke="${ink}" stroke-width=".6" opacity=".35"/>`],
  grain:   (ink, deep) => [16, `<path d="M 1 3 Q 5 1 9 4 M 7 11 Q 11 9 15 12 M 2 13 L 5 14" fill="none" stroke="${deep}" stroke-width=".7" opacity=".7"/><circle cx="12" cy="4" r=".7" fill="${ink}" opacity=".5"/><circle cx="4" cy="8" r=".6" fill="${deep}" opacity=".6"/>`],
  felt:    (ink, deep) => [9, `<circle cx="2" cy="2" r=".7" fill="${ink}" opacity=".35"/><circle cx="6" cy="5" r=".6" fill="${deep}" opacity=".5"/><circle cx="3" cy="7" r=".5" fill="${ink}" opacity=".3"/><path d="M 7 1 L 8 2" stroke="${deep}" stroke-width=".5" opacity=".5"/>`],
  weave:   (ink, deep) => [4, `<path d="M 0 1 H 4 M 0 3 H 4" stroke="${deep}" stroke-width=".55" opacity=".45"/><path d="M 1 0 V 4 M 3 0 V 4" stroke="${ink}" stroke-width=".45" opacity=".3"/>`],

  brocade: (ink, deep) => [14, `<path d="M 7 0 L 14 7 L 7 14 L 0 7 Z" fill="none" stroke="${ink}" stroke-width=".9"/><path d="M 7 3 C 9 5 9 9 7 11 C 5 9 5 5 7 3 Z" fill="${ink}" opacity=".7"/><circle cx="0" cy="0" r="1.3" fill="${deep}"/>`],
  feather: (ink, deep) => [12, `<path d="M 0 10 Q 6 2 12 10" fill="none" stroke="${ink}" stroke-width=".9"/><path d="M 6 6 L 6 11" stroke="${deep}" stroke-width=".5"/>`],
  mesh:    (ink)       => [5, `<path d="M 0 0 L 5 5 M 5 0 L 0 5" stroke="${ink}" stroke-width=".45"/>`],
  sequin:  (ink, deep) => [8, `<circle cx="4" cy="4" r="2.3" fill="${ink}"/><circle cx="3.3" cy="3.2" r=".8" fill="#ffffff" opacity=".7"/><circle cx="0" cy="0" r="2.3" fill="${deep}"/><circle cx="8" cy="8" r="2.3" fill="${deep}"/>`],
  stone:   (ink, deep) => [18, `<circle cx="3" cy="4" r=".9" fill="${deep}" opacity=".5"/><circle cx="12" cy="9" r="1.2" fill="${deep}" opacity=".35"/><circle cx="8" cy="15" r=".7" fill="${ink}" opacity=".6"/><circle cx="15" cy="2" r=".6" fill="${ink}" opacity=".5"/><path d="M 5 11 l 2 1" stroke="${deep}" stroke-width=".5" opacity=".5"/>`],
  wood:    (ink, deep) => [12, `<path d="M 0 2 Q 6 3 12 2 M 0 6 Q 6 5 12 6.5 M 0 10 Q 6 11 12 10" fill="none" stroke="${deep}" stroke-width=".7" opacity=".7"/>`],
  straw:   (ink, deep) => [6, `<path d="M 1 0 L 1.6 6 M 3.4 0 L 3 6 M 5.2 0 L 5.6 6" stroke="${deep}" stroke-width=".6" opacity=".75"/><path d="M 2.3 0 L 2.4 6" stroke="${ink}" stroke-width=".5" opacity=".6"/>`],
};

// ── Paint registry (one per SVG layer, so ids never collide) ─

/**
 * Collects <defs> for one layer and hands back fill references.
 * @param {string} uid unique prefix for this layer's def ids
 */
export function createPainter(uid) {
  const defs = [];
  const cache = new Map();
  let n = 0;

  const add = (key, build) => {
    if (cache.has(key)) return cache.get(key);
    const id = `${uid}-${n++}`;
    defs.push(build(id));
    const ref = `url(#${id})`;
    cache.set(key, ref);
    return ref;
  };

  const stops = list => list.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('');

  /** Shading gradient for a base colour and material finish. */
  function fabric(hex, material, light) {
    const finish = material?.finish || 'matte';
    const s = material?.sheen ?? 0.4;
    if (finish === 'velvet') {
      // Velvet pile: deep and saturated where it faces the light, lighter
      // and greyed where it turns away (the reverse of a shiny fabric).
      // There is no hard highlight band.
      return add(`velvet|${hex}`, id =>
        `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0">${stops([
          [0, greyed(lighten(hex, 0.22), 0.3)], [0.14, lighten(hex, 0.08)], [0.32, darken(hex, 0.12)],
          [0.58, darken(hex, 0.2)], [0.84, hex], [1, greyed(lighten(hex, 0.2), 0.3)],
        ])}</linearGradient>`);
    }
    if (light === 'drape' && finish === 'sheen') {
      // Drape light (opt-in per shape): one broad, soft highlight running down
      // the length of the piece, as on cloth over a rounded body, instead of a
      // single diagonal streak across the bounding box.
      return add(`drape|${hex}|${s}`, id =>
        `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0">${stops([
          [0, darken(hex, 0.32)], [0.16, darken(hex, 0.08)], [0.3, lighten(hex, 0.08 + s * 0.32)], [0.42, lighten(hex, 0.04)],
          [0.6, hex], [0.82, darken(hex, 0.2)], [0.94, darken(hex, 0.34)], [1, darken(hex, 0.22)],
        ])}</linearGradient>`);
    }
    if (finish === 'sheen') {
      // Velvet (low sheen) gets a broad soft band; satin and vinyl a narrow bright one.
      const w = 0.2 - s * 0.12;
      return add(`sheen|${hex}|${s}`, id =>
        `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">${stops([
          [0, darken(hex, 0.18)], [0.42 - w, hex], [0.5, lighten(hex, 0.1 + s * 0.45)],
          [0.5 + w, hex], [0.82, darken(hex, 0.12)], [1, darken(hex, 0.38)],
        ])}</linearGradient>`);
    }
    if (finish === 'metallic') {
      return add(`metal|${hex}|${s}`, id =>
        `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0.6">${stops([
          [0, darken(hex, 0.35)], [0.22, lighten(hex, 0.3 + s * 0.4)], [0.38, hex],
          [0.55, darken(hex, 0.2)], [0.74, lighten(hex, 0.32)], [1, darken(hex, 0.42)],
        ])}</linearGradient>`);
    }
    if (finish === 'rigid') {
      // Painted rigid build: lit from the top left, hard falloff.
      return add(`rigid|${hex}`, id =>
        `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0">${stops([
          [0, darken(hex, 0.12)], [0.18, lighten(hex, 0.16)], [0.42, hex], [0.78, darken(hex, 0.16)], [1, darken(hex, 0.34)],
        ])}</linearGradient>`);
    }
    // matte, sheer, textured: soft top-to-bottom shading with darker sides
    return add(`matte|${hex}`, id =>
      `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0">${stops([
        [0, darken(hex, 0.2)], [0.3, lighten(hex, 0.05)], [0.62, hex], [1, darken(hex, 0.26)],
      ])}</linearGradient>`);
  }

  /** Repeating surface texture, or null when the material has none. */
  function texture(hex, material) {
    const kind = material?.texture;
    const make = kind && TEXTURES[kind];
    if (!make) return null;
    const [size, body] = make(lighten(hex, 0.42), darken(hex, 0.4));
    return add(`tex|${kind}|${hex}`, id =>
      `<pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse">${body}</pattern>`);
  }

  /** Lace cut-work: dark openings where the backing shows through the
   *  motif, plus raised cord outlines. Drawn over an opaque backing. */
  function laceCutwork(hex) {
    const backing = darken(hex, 0.62), cord = lighten(hex, 0.3);
    return add(`lace|${hex}`, id =>
      `<pattern id="${id}" width="16" height="16" patternUnits="userSpaceOnUse">`
      + `<path d="M 8 2 C 11 4 11 6 8 8 C 5 6 5 4 8 2 Z M 8 8 C 11 10 11 12 8 14 C 5 12 5 10 8 8 Z" fill="${backing}"/>`
      + `<circle cx="0" cy="8" r="2.2" fill="${backing}"/><circle cx="16" cy="8" r="2.2" fill="${backing}"/>`
      + `<path d="M 8 2 C 11 4 11 6 8 8 C 5 6 5 4 8 2 Z M 8 8 C 11 10 11 12 8 14 C 5 12 5 10 8 8 Z" fill="none" stroke="${cord}" stroke-width=".7"/>`
      + `<path d="M 0 0 Q 4 3 8 2 Q 12 3 16 0 M 0 16 Q 4 13 8 14 Q 12 13 16 16" fill="none" stroke="${cord}" stroke-width=".55"/>`
      + `</pattern>`);
  }

  /** Clip path from a shape, for drawing edge depth inside it. */
  function clip(d) {
    return add(`clip|${d}`, id => `<clipPath id="${id}"><path d="${d}"/></clipPath>`);
  }

  return { fabric, texture, laceCutwork, clip, defs: () => defs.join('') };
}
