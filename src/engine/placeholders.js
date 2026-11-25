/**
 * KIROWEEN — Procedural placeholder templates
 *
 * Illustrated SVG garments, structures and props that stand in for
 * realistic artwork. They are drawn per pose set on that pose's canvas and
 * anchors (standing-front 400 × 600, lying-side 600 × 400), in the same
 * render bands raster assets use, so swapping a template for a WebP never
 * changes the renderer (see manifest.js). They are illustrations, not
 * photographs.
 *
 * A template is (params) => parts, where each part is
 *   { band, order, shapes }
 *   band   render band: back | base | main | overlay | secondary |
 *          outerwear | structure | accessories | effects
 *          (back = behind the body, e.g. a cape's inner panel or wings)
 *   order  stacking order within the band
 *   shapes drawn in order. Each shape is plain data:
 *     { d, fill?, fabric?, material?, stroke?, width?, opacity?, dash? }
 *     { d, kind: 'seam' | 'fold' | 'hem' | 'closure', on, strength? } construction detail
 *     or { text, x, y, size, fill } for labels
 *   `material` overrides the item's primary material for one shape (a
 *   broom's straw bristles on a wooden handle).
 *   Colour keys: c1 c2 c3 (the item's colours, primary first; c3 falls back
 *   to c2, c2 to c1), with optional -dark / -light; 'base' = mannequin tone;
 *   'void' = near black; or a literal '#hex'.
 *   fabric: true paints the shape with the item's material (sheen, sheer,
 *   texture); otherwise it is a flat fill.
 *
 * Pure data, no DOM.
 */

import { BODY, BACK_BODY, LYING_BODY, mirrorPath, ellipse } from './mannequin.js';

// ── Shape helpers ───────────────────────────────────────────
// F fabric fill (material shading, texture and edge depth)
// D flat fill · S plain stroke
// SEAM stitched seam line in thread colour for the cloth it sits on
// FOLD fabric fold: soft shadow plus a highlight, scaled by the material's
//      drape (stronger on fluid fabrics, none on rigid builds)
// HEM  turned hem or cut edge showing the material's thickness
const F = (d, fill = 'c1', extra = {}) => ({ d, fill, fabric: true, ...extra });
const D = (d, fill = 'c2', extra = {}) => ({ d, fill, ...extra });
const S = (d, stroke = 'c2', width = 2, extra = {}) => ({ d, stroke, width, ...extra });
const SEAM = (d, on = 'c1') => ({ d, kind: 'seam', on });
const FOLD = (d, on = 'c1', strength = 1) => ({ d, kind: 'fold', on, strength });
const HEM  = (d, on = 'c1') => ({ d, kind: 'hem', on });
// CLOSE      closure hardware (button, buckle, grommet): flat fill, darker
//            outline and a small highlight; no fabric shading or folds
// CLOSE_LINE closure line (lacing, cord): round-capped stroke
const CLOSE = (d, fill = 'c3', extra = {}) => ({ d, kind: 'closure', fill, ...extra });
const CLOSE_LINE = (d, stroke = 'c2', width = 1.6, extra = {}) => ({ d, kind: 'closure', stroke, width, ...extra });
/** A left-side shape plus its mirror image. */
const sym = (d, make) => [make(d), make(mirrorPath(d))];
const part = (band, order, shapes) => ({ band, order, shapes: shapes.flat(Infinity) });

/** Four-point sparkle star. */
export const star = (cx, cy, r) =>
  `M ${cx} ${cy - r} Q ${cx} ${cy} ${cx + r} ${cy} Q ${cx} ${cy} ${cx} ${cy + r} Q ${cx} ${cy} ${cx - r} ${cy} Q ${cx} ${cy} ${cx} ${cy - r} Z`;

/** Leaf from a base point, pointing at `deg` degrees. */
function leaf(x, y, deg, len = 13, w = 5) {
  const a = (deg * Math.PI) / 180;
  const tx = x + Math.cos(a) * len, ty = y + Math.sin(a) * len;
  const mx = (x + tx) / 2, my = (y + ty) / 2;
  const px = -Math.sin(a) * w, py = Math.cos(a) * w;
  const f = n => n.toFixed(1);
  return `M ${f(x)} ${f(y)} Q ${f(mx + px)} ${f(my + py)} ${f(tx)} ${f(ty)} Q ${f(mx - px)} ${f(my - py)} ${f(x)} ${f(y)} Z`;
}

/** Point on the quadratic curve p0 → (ctrl) → p2 at t. */
const qPoint = (p0, c, p2, t) => [
  (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t ** 2 * p2[0],
  (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t ** 2 * p2[1],
];

/** Zig-zag / scallop hem from x0 to x1 along y. */
function scallop(x0, x1, y, depth = 10, count = 10) {
  const step = (x1 - x0) / count;
  let d = `M ${x0} ${y}`;
  for (let i = 0; i < count; i++) d += ` Q ${(x0 + step * (i + 0.5)).toFixed(1)} ${y + depth} ${(x0 + step * (i + 1)).toFixed(1)} ${y}`;
  return d;
}

// ── Shared garment pieces ───────────────────────────────────
const SLEEVE_LONG = BODY.sleeveL;
const SLEEVE_PUFF = 'M 150 156 C 128 156 122 176 126 196 C 132 206 144 206 148 200 Z';
const WAIST_BAND  = 'M 165 256 L 235 256 L 234 268 L 166 268 Z';

// ── Templates ───────────────────────────────────────────────
export const TEMPLATES = {
  /** Base model, standing-front: neutral faceless figure with joint and
   *  muscle cues so garments read as worn over a body. */
  mannequin: () => [part('base', 0, [
    sym(BODY.legL, d => F(d)),
    sym(BODY.footL, d => F(d, 'c1-dark')),
    sym(BODY.armL, d => F(d)),
    F(BODY.torso), F(BODY.neck), F(BODY.head),
    // Collarbones, bust, waist and centre line
    sym('M 162 158 Q 180 164 196 160', d => S(d, 'c1-dark', 1, { opacity: 0.45 })),
    S('M 156 196 Q 200 206 244 196', 'c1-dark', 1, { opacity: 0.45 }),
    S('M 168 262 Q 200 268 232 262', 'c1-dark', 1, { opacity: 0.45 }),
    S('M 200 150 L 200 300', 'c1-dark', 0.8, { opacity: 0.3 }),
    // Knees, elbows and the jaw shadow
    sym('M 166 428 Q 175 436 186 428', d => S(d, 'c1-dark', 1, { opacity: 0.4 })),
    sym('M 128 262 Q 134 266 140 263', d => S(d, 'c1-dark', 0.9, { opacity: 0.4 })),
    S('M 180 100 Q 200 116 220 100', 'c1-dark', 1.2, { opacity: 0.3 }),
  ])],

  /** Base model, lying-side: separately drawn, lying on the back. */
  'mannequin-lying': () => [part('base', 0, [
    F(LYING_BODY.legFar, 'c1-dark'), F(LYING_BODY.footFar, 'c1-dark'),
    F(LYING_BODY.armFar, 'c1-dark'),
    F(LYING_BODY.torso), F(LYING_BODY.legNear), F(LYING_BODY.footNear, 'c1-dark'),
    F(LYING_BODY.neck), F(LYING_BODY.head),
    S(LYING_BODY.nose, 'c1-dark', 1, { opacity: 0.4 }),
    F(LYING_BODY.armNear),
    S('M 416 312 Q 422 322 418 334', 'c1-dark', 1, { opacity: 0.4 }),
    // Floor contact shadow
    { d: ellipse(310, 342, 260, 6), fill: '#000000', opacity: 0.25 },
  ])],

  // ── Main garments ──
  'gown-ball': ({ neckline = 'sweetheart', sleeves = 'none', tiers = 0 } = {}) => {
    const bodice = {
      sweetheart: 'M 152 172 Q 176 188 200 174 Q 224 188 248 172 C 246 206 238 236 234 264 L 166 264 C 162 236 154 206 152 172 Z',
      square:     'M 153 178 L 247 178 C 245 208 238 236 234 264 L 166 264 C 162 236 155 208 153 178 Z',
      high:       'M 189 118 L 211 118 L 212 150 Q 236 151 250 158 C 248 206 238 236 234 264 L 166 264 C 162 236 152 206 150 158 Q 164 151 188 150 Z',
    }[neckline];
    const neckTrim = {
      sweetheart: 'M 152 172 Q 176 188 200 174 Q 224 188 248 172',
      square: 'M 153 178 L 247 178',
      high: 'M 189 120 L 211 120',
    }[neckline];
    const tierShapes = [];
    for (let k = 1; k <= tiers; k++) {
      const y = 258 + (k * 312) / (tiers + 1);
      const xl = +(166 - ((y - 258) / 312) * 112).toFixed(1), xr = 400 - xl;
      tierShapes.push(
        F(`M ${xl} ${y - 2} Q 200 ${y + 14} ${xr} ${y - 2} L ${xr + 5} ${y + 16} Q 200 ${y + 32} ${xl - 5} ${y + 16} Z`, 'c1-light'),
        S(`M ${xl - 5} ${y + 16} Q 200 ${y + 32} ${xr + 5} ${y + 16}`, 'c2', 2.5),
      );
    }
    return [part('main', 1, [
      F('M 166 258 C 146 330 92 430 54 570 Q 200 592 346 570 C 308 430 254 330 234 258 Z'),
      S('M 184 268 C 172 380 150 480 134 578', 'c1-dark', 2, { opacity: 0.55 }),
      S('M 216 268 C 228 380 250 480 266 578', 'c1-dark', 2, { opacity: 0.55 }),
      S('M 200 268 L 200 586', 'c1-dark', 1.5, { opacity: 0.35 }),
      tierShapes,
      S('M 56 570 Q 200 592 344 570', 'c2', 5),
      F(bodice),
      D(WAIST_BAND, 'c2'),
      S(neckTrim, 'c2', 3),
      sleeves === 'long' ? [sym(SLEEVE_LONG, d => F(d)), sym('M 120 328 L 133 331', d => S(d, 'c2', 3))] : [],
    ])];
  },

  'gown-column': ({ slit = false, closures, light } = {}) => [part('main', 1, [
    F('M 166 258 C 156 300 150 330 152 380 C 154 450 144 520 130 572 Q 200 584 270 572 C 256 520 246 450 248 380 C 250 330 244 300 234 258 Z', 'c1', light ? { light } : {}),
    slit ? D('M 216 404 L 236 572 L 252 572 C 244 500 236 446 224 400 Z', 'base') : [],
    S('M 186 268 C 182 360 178 460 172 576', 'c1-dark', 1.5, { opacity: 0.4 }),
    S('M 214 268 C 218 360 222 460 228 576', 'c1-dark', 1.5, { opacity: 0.4 }),
    S('M 130 572 Q 200 584 270 572', 'c2', 3),
    F('M 156 180 Q 200 170 244 180 C 242 210 238 238 234 264 L 166 264 C 162 238 158 210 156 180 Z', 'c1', light ? { light } : {}),
    sym('M 162 182 L 168 154', d => S(d, 'c1', 5, { cap: 'round' })),
    S('M 156 180 Q 200 170 244 180', 'c2', 2.5),
    S('M 166 262 L 234 262', 'c2', 2),
    // Centre-front button row with its placket seam
    closures === 'buttons'
      ? [SEAM('M 200 186 L 200 400'), [192, 222, 252, 282, 312, 342, 372].map(y => CLOSE(ellipse(200, y, 3.4), 'c2'))]
      : [],
  ])],

  'dress-midi': ({ sleeves = 'none', length = 'midi' } = {}) => {
    const short = length === 'short';
    const skirt = short
      ? 'M 166 258 C 150 300 130 360 120 400 Q 200 416 280 400 C 270 360 250 300 234 258 Z'
      : 'M 166 258 C 150 318 120 400 104 468 Q 200 490 296 468 C 280 400 250 318 234 258 Z';
    const hem = short ? 'M 120 400 Q 200 416 280 400' : 'M 104 468 Q 200 490 296 468';
    const sleeveShapes = {
      none: sym('M 162 172 L 167 154', d => S(d, 'c1', 4, { cap: 'round' })),
      puff: sym(SLEEVE_PUFF, d => F(d)),
      long: sym(SLEEVE_LONG, d => F(d)),
    }[sleeves];
    return [part('main', 1, [
      F(skirt),
      // Skirt folds fall from the waist seam and spread toward the hem
      short
        ? [FOLD('M 186 270 L 170 400'), FOLD('M 214 270 L 230 400'), FOLD('M 200 272 L 200 406', 'c1', 0.6)]
        : [FOLD('M 184 270 C 174 340 158 420 148 474'), FOLD('M 216 270 C 226 340 242 420 252 474'),
           FOLD('M 200 272 C 200 360 200 420 200 484', 'c1', 0.6),
           FOLD('M 172 268 C 150 330 130 400 120 466', 'c1', 0.7), FOLD('M 228 268 C 250 330 270 400 280 466', 'c1', 0.7)],
      // Turned hem: a visible band under the edge shows the cloth's thickness
      D(short ? 'M 120 400 Q 200 416 280 400 L 281 407 Q 200 423 119 407 Z' : 'M 104 468 Q 200 490 296 468 L 297 476 Q 200 498 103 476 Z', 'c1-dark'),
      HEM(hem), S(hem, 'c2', 3),
      F('M 154 168 Q 176 180 200 180 Q 224 180 246 168 C 244 204 238 236 234 264 L 166 264 C 162 236 156 204 154 168 Z'),
      // Princess seams on the bodice, and the neckline facing
      sym('M 172 178 C 176 210 178 236 178 262', d => SEAM(d)),
      SEAM('M 158 172 Q 200 188 242 172'),
      S('M 154 168 Q 176 180 200 180 Q 224 180 246 168', 'c2', 2.5),
      // Bust darts and waist shaping
      sym('M 162 206 Q 174 210 186 202', d => SEAM(d)),
      sym('M 168 238 C 173 247 173 254 170 258', d => FOLD(d, 'c1', 0.6)),
      D(WAIST_BAND, 'c2'), SEAM('M 166 258 L 234 258', 'c2'), SEAM('M 166 266 L 234 266', 'c2'),
      // Centre-front placket with buttons
      SEAM('M 200 181 L 200 257'), SEAM('M 204 181 L 204 257'),
      [194, 210, 226, 242].map(y => CLOSE(ellipse(202, y, 2.2), 'c3')),
      sleeveShapes,
      sleeves === 'long' ? [sym('M 120 318 L 134 321 L 133 331 L 120 328 Z', d => F(d, 'c2')), sym('M 121 320 L 134 323', d => SEAM(d, 'c2')),
        sym('M 140 210 C 138 236 134 260 130 300', d => FOLD(d, 'c1', 0.6))] : [],
    ])];
  },

  bodysuit: ({ seams = 'panel', belt = false, light } = {}) => {
    const L = light ? { light } : {};
    const seamShapes = seams === 'hero'
      ? [
          // Contrast side panels (c2 fabric) down each flank, seamed at the inner edge
          sym('M 153 186 C 154 200 156 208 157 216 C 162 240 168 252 170 262 L 178 262 C 176 250 168 240 164 224 C 162 214 162 200 161 186 Z', d => F(d, 'c2', L)),
          sym('M 161 186 C 162 200 162 214 164 224 C 168 240 176 250 178 262', d => SEAM(d, 'c2')),
          // Princess seams from the bust to the waist
          sym('M 182 178 C 178 210 178 236 180 258', d => SEAM(d)),
          // Knee and ankle panel seams on the legs, cuff seams on the sleeves
          sym('M 164 466 Q 177 472 190 466', d => SEAM(d)),
          sym('M 163 546 L 190 546', d => SEAM(d)),
          sym('M 120 318 L 134 321', d => SEAM(d)),
        ]
      : seams === 'circuit'
      ? [
          sym('M 176 172 L 176 228 L 188 240 L 188 300', d => S(d, 'c2', 1.6)),
          sym('M 168 330 L 174 420 L 178 540', d => S(d, 'c2', 1.6)),
          sym('M 140 200 L 132 262 L 126 322', d => S(d, 'c2', 1.4)),
          ...[[176, 172], [188, 300], [178, 540], [126, 322]].flatMap(([x, y]) => [D(ellipse(x, y, 2.6), 'c2'), D(ellipse(400 - x, y, 2.6), 'c2')]),
          D(ellipse(200, 222, 7), 'c2'),
          S(ellipse(200, 222, 12), 'c2', 1, { opacity: 0.5 }),
        ]
      : [
          sym('M 160 172 C 166 220 170 260 168 304', d => S(d, 'c2', 1.4)),
          sym('M 172 330 L 178 430 L 180 540', d => S(d, 'c2', 1.2)),
          S('M 176 262 Q 200 270 224 262', 'c2', 1.2),
        ];
    return [part('main', 1, [
      sym(BODY.legL, d => F(d, 'c1', L)),
      F(BODY.torso, 'c1', L),
      sym(SLEEVE_LONG, d => F(d, 'c1', L)),
      F('M 190 116 L 210 116 L 212 150 L 188 150 Z', 'c1', L),
      seamShapes,
      belt ? [
        // Waist belt band with turned edges and a centre buckle
        F('M 166 255 L 234 255 L 235 269 L 165 269 Z', 'c2', L),
        HEM('M 166 255 L 234 255', 'c2'), HEM('M 165 269 L 235 269', 'c2'),
        CLOSE('M 191 253 L 209 253 L 209 271 L 191 271 Z', 'c3'),
        CLOSE_LINE('M 195 257 L 205 257 L 205 267 L 195 267 Z', 'c2', 1.4),
        CLOSE_LINE('M 200 258 L 200 266', 'c2', 1.4),
      ] : [],
    ])];
  },

  suit: ({ stripe = false } = {}) => [part('main', 1, [
    F('M 164 258 L 236 258 C 250 296 254 330 250 364 L 236 550 L 206 550 L 202 334 L 198 334 L 194 550 L 164 550 L 150 364 C 146 330 150 296 164 258 Z'),
    S('M 200 266 L 200 334', 'c1-dark', 1.5, { opacity: 0.6 }),
    stripe ? [sym('M 162 300 L 172 548', d => S(d, 'c2', 2.5)), sym('M 182 318 L 186 548', d => S(d, 'c2', 2.5))] : [],
    F('M 150 156 Q 200 146 250 156 C 252 200 242 240 238 266 L 162 266 C 158 240 148 200 150 156 Z', 'c2'),
    sym(SLEEVE_LONG, d => F(d, 'c2')),
    sym('M 188 140 L 200 156 L 182 160 Z', d => D(d, 'c2-light')),
    D('M 192 142 L 208 142 L 212 156 L 206 162 L 212 170 L 204 178 L 210 188 L 200 200 L 190 188 L 196 178 L 188 170 L 194 162 L 188 156 Z', 'c2-light'),
    S('M 192 156 L 208 156 M 190 172 L 210 172', 'c2-dark', 0.8, { opacity: 0.6 }),
    D('M 163 256 L 237 256 L 237 266 L 163 266 Z', 'c1-dark'),
  ])],

  robe: () => [part('main', 1, [
    F('M 150 156 Q 200 146 250 156 C 262 240 272 380 298 572 Q 200 588 102 572 C 128 380 138 240 150 156 Z'),
    sym('M 176 168 C 166 300 150 440 136 578', d => S(d, 'c1-dark', 2, { opacity: 0.5 })),
    sym('M 150 160 C 132 166 126 190 124 220 L 94 352 Q 120 366 148 352 L 154 222 Z', d => F(d)),
    sym('M 94 352 Q 120 366 148 352', d => S(d, 'c2', 4)),
    S('M 200 150 L 200 584', 'c2', 7),
    S('M 102 572 Q 200 588 298 572', 'c2', 5),
    S('M 176 150 Q 200 166 224 150', 'c2', 4),
  ])],

  // ── Secondary garments ──
  corset: () => {
    // Front-laced corset: panel seams with boning channels either side,
    // grommets along the opening and ribbon lacing crossing between them.
    const lacing = [], grommets = [];
    for (let y = 210; y < 296; y += 12) {
      lacing.push(CLOSE_LINE(`M 194 ${y} L 206 ${y + 12} M 206 ${y} L 194 ${y + 12}`, 'c2', 1.6));
      grommets.push(CLOSE(ellipse(193, y, 1.8), 'c1-light'), CLOSE(ellipse(207, y, 1.8), 'c1-light'));
    }
    return [part('secondary', 1, [
      F('M 160 196 Q 200 208 240 196 C 238 226 233 248 233 264 C 237 280 242 292 244 302 Q 200 312 156 302 C 158 292 163 280 167 264 C 167 248 162 226 160 196 Z'),
      // Panel seams and the paired stitch lines of each boning channel
      sym('M 176 204 C 178 240 176 270 172 300', d => S(d, 'c1-dark', 1.4, { opacity: 0.75 })),
      sym('M 173 205 C 175 240 173 270 169 300', d => SEAM(d)),
      sym('M 179 204 C 181 240 179 270 175 301', d => SEAM(d)),
      sym('M 188 208 L 188 304', d => S(d, 'c1-dark', 1.2, { opacity: 0.6 })),
      sym('M 185 208 L 185 304', d => SEAM(d)),
      // Lacing gap shows the garment underneath
      { d: 'M 195 206 L 205 206 L 205 306 L 195 306 Z', fill: '#000000', opacity: 0.28 },
      grommets, lacing,
      // Bound top and bottom edges
      HEM('M 160 196 Q 200 208 240 196'), S('M 160 196 Q 200 208 240 196', 'c2', 2.5),
      HEM('M 156 302 Q 200 312 244 302'), S('M 156 302 Q 200 312 244 302', 'c2', 2.5),
    ])];
  },

  'skirt-tulle': () => [part('secondary', 0, [
    F('M 168 258 C 140 320 104 400 92 466 L 112 476 L 132 464 L 154 478 L 176 466 L 200 480 L 224 466 L 246 478 L 268 464 L 288 476 L 308 466 C 296 400 260 320 232 258 Z', 'c2'),
    F('M 168 258 C 146 316 118 380 108 430 L 128 440 L 150 428 L 174 442 L 200 430 L 226 442 L 250 428 L 272 440 L 292 430 C 282 380 254 316 232 258 Z', 'c3'),
    F('M 168 258 C 150 306 130 356 124 398 L 146 406 L 172 396 L 200 408 L 228 396 L 254 406 L 276 398 C 270 356 250 306 232 258 Z', 'c1'),
    D(WAIST_BAND, 'c1-dark'),
  ])],

  vest: () => [part('secondary', 1, [
    F('M 156 170 L 186 166 L 200 212 L 214 166 L 244 170 C 246 210 240 244 238 296 L 206 306 L 200 296 L 194 306 L 162 296 C 160 244 154 210 156 170 Z'),
    S('M 200 212 L 200 296', 'c1-dark', 1.5),
    [226, 248, 270].map(y => D(ellipse(207, y, 3), 'c2')),
    sym('M 168 262 L 186 260', d => S(d, 'c2', 1.5)),
  ])],

  // ── Outerwear ──
  cape: ({ length = 'floor', stars = false, lining = true, collar } = {}) => {
    const floor = length === 'floor';
    const back = floor
      ? 'M 152 150 C 108 220 70 400 54 576 Q 200 598 346 576 C 330 400 292 220 248 150 Q 200 140 152 150 Z'
      : 'M 152 150 C 124 200 106 260 100 326 Q 200 344 300 326 C 294 260 276 200 248 150 Q 200 140 152 150 Z';
    // Outer shell: from the shoulder it wraps down the outside of the body to
    // the hem, so the cape's silhouette edge is the outer cloth. The lining
    // shows only through the front opening, behind the body.
    const fall = floor
      ? 'M 152 152 C 108 222 70 400 54 576 Q 82 581 110 582 C 116 430 128 290 140 214 C 142 194 146 172 152 152 Z'
      : 'M 152 152 C 124 202 106 262 100 326 Q 112 331 124 334 C 130 290 136 250 140 214 C 142 194 146 172 152 152 Z';
    const liningEdge = floor ? 'M 140 214 C 128 290 116 430 110 582' : 'M 140 214 C 136 250 130 290 124 334';
    const starShapes = stars
      ? [[90, 300, 5], [76, 420, 6], [120, 500, 4], [310, 320, 5], [326, 440, 6], [282, 520, 4], [104, 214, 4], [298, 220, 4]]
          .map(([x, y, r]) => D(star(x, y, r), 'c2-light'))
      : [];
    // Back panel hangs behind the body: its inside (the lining) faces the
    // viewer, with folds radiating from the shoulders. The front panels fall
    // over the garment from shaped shoulder seams.
    const backFolds = floor
      ? [FOLD('M 150 160 C 120 260 92 400 76 572', 'c2'), FOLD('M 250 160 C 280 260 308 400 324 572', 'c2'),
         FOLD('M 168 156 C 150 280 128 420 118 584', 'c2', 0.7), FOLD('M 232 156 C 250 280 272 420 282 584', 'c2', 0.7)]
      : [FOLD('M 152 160 C 132 220 116 280 108 326', 'c2'), FOLD('M 248 160 C 268 220 284 280 292 326', 'c2')];
    const backHem = floor ? 'M 54 576 Q 200 598 346 576' : 'M 100 326 Q 200 344 300 326';
    const standing = collar === 'standing';
    return [
      part('back', 1, [F(back, lining ? 'c2-dark' : 'c1-dark'), backFolds, HEM(backHem, 'c2'), starShapes,
        // Hip-length trim runs along the back hem, so the body hides its middle
        floor ? [] : S(scallop(100, 300, 330, 9, 12), 'c2', 3)]),
      // Standing collar: lining rises behind the head (separate part so the
      // back panel's folds and hem stay unchanged)
      ...(standing ? [part('back', 2, [
        F('M 142 158 C 146 126 154 98 164 82 Q 200 112 236 82 C 246 98 254 126 258 158 Q 200 148 142 158 Z', 'c2'),
        FOLD('M 156 150 C 158 124 162 104 168 90', 'c2', 0.7), FOLD('M 244 150 C 242 124 238 104 232 90', 'c2', 0.7),
      ])] : []),
      ...(standing ? [part('outerwear', 1, [
        // Outer face of the collar frames the neck either side, clear of the face
        sym('M 146 156 C 148 130 152 104 160 86 C 164 110 172 128 186 142 L 186 152 Z', d => F(d)),
        sym('M 160 86 C 164 110 172 128 186 142', d => HEM(d)),
        sym('M 152 150 C 152 128 155 108 160 92', d => SEAM(d)),
      ])] : []),
      part('outerwear', 0, [
        sym(fall, d => F(d)),
        sym(floor ? 'M 122 230 C 112 320 100 440 94 574' : 'M 124 226 C 118 262 112 296 106 326', d => FOLD(d)),
        floor ? sym('M 136 196 C 110 292 84 430 72 572', d => FOLD(d, 'c1', 0.8)) : [],
        sym(liningEdge, d => S(d, lining ? 'c2' : 'c1-light', 2.2)),
        sym(floor ? 'M 54 576 Q 82 581 110 582' : 'M 100 326 Q 112 331 124 334', d => HEM(d)),
        // Shaped shoulder piece with its seam
        sym('M 186 136 C 170 138 150 144 142 156 C 134 172 130 190 128 210 L 138 214 C 142 190 148 172 156 162 C 166 152 178 148 190 148 Z', d => F(d)),
        sym('M 140 160 C 136 176 133 192 131 208', d => SEAM(d)),
        floor ? [] : sym(scallop(100, 124, 330, 9, 2), d => S(d, 'c2', 3)),
        // Collar edge, then the chain clasp across the neck
        sym('M 186 136 C 172 138 156 142 146 150', d => HEM(d)),
        S('M 190 148 Q 200 154 210 148', 'c3', 2),
        D(ellipse(190, 149, 3.2), 'c3'), D(ellipse(210, 149, 3.2), 'c3'),
        S(ellipse(190, 149, 3.2), 'c3-dark', 0.8), S(ellipse(210, 149, 3.2), 'c3-dark', 0.8),
      ]),
    ];
  },

  'coat-tail': () => [
    part('back', 1, [F('M 162 262 C 158 330 152 420 154 476 L 188 460 L 200 330 L 212 460 L 246 476 C 248 420 242 330 238 262 Z', 'c1-dark')]),
    part('outerwear', 0, [
      sym(SLEEVE_LONG, d => F(d)),
      sym('M 150 154 C 136 200 140 250 148 300 L 180 302 L 196 206 L 188 160 Z', d => F(d)),
      sym('M 188 160 L 196 206 L 178 218 L 172 168 Z', d => F(d, 'c2')),
      sym('M 120 326 L 133 329', d => S(d, 'c3', 3)),
      [[184, 240], [183, 262], [182, 284]].flatMap(([x, y]) => [D(ellipse(x, y, 3), 'c3'), D(ellipse(400 - x, y, 3), 'c3')]),
      S('M 176 150 Q 200 142 224 150', 'c1-dark', 6),
    ]),
  ],

  'coat-long': () => [
    part('back', 1, [F('M 150 154 C 140 300 130 420 116 506 Q 200 520 284 506 C 270 420 260 300 250 154 Z', 'c1-dark')]),
    part('outerwear', 0, [
      sym(SLEEVE_LONG, d => F(d)),
      sym('M 150 154 C 140 280 130 400 118 506 L 176 512 L 188 290 L 194 166 Z', d => F(d)),
      sym('M 186 140 L 196 168 L 174 204 L 158 160 Z', d => F(d, 'c2')),
      sym('M 141 256 L 187 260 L 186 271 L 140 267 Z', d => D(d, 'c3')),
      sym('M 118 506 L 176 512', d => S(d, 'c1-dark', 2)),
    ]),
  ],

  // ── Footwear (renderer moves these above legwear when needed) ──
  boots: ({ heel = false, platform = false } = {}) => [part('main', 0, [
    sym('M 161 418 L 192 418 C 190 470 188 520 188 548 C 192 558 193 566 192 574 L 160 574 C 160 566 165 558 168 548 C 166 520 164 470 161 418 Z', d => F(d)),
    // Turned top edge, side zip seam, ankle creases and a stitched toe cap
    sym('M 161 421 L 192 421', d => S(d, 'c2', 4)), sym('M 161 418 L 192 418', d => HEM(d)),
    sym('M 186 424 C 185 470 184 520 184 548', d => SEAM(d)),
    sym('M 168 540 Q 178 546 188 540', d => FOLD(d, 'c1', 0.8)), sym('M 168 530 Q 177 534 187 530', d => FOLD(d, 'c1', 0.5)),
    sym('M 162 562 Q 176 556 192 562', d => SEAM(d)),
    // Buckle strap: strap, frame and prong
    sym('M 165 466 L 189 466 L 189 474 L 165 474 Z', d => CLOSE(d, 'c1-dark')),
    sym('M 171 464 L 184 464 L 184 476 L 171 476 Z', d => CLOSE_LINE(d, 'c2', 1.6)),
    sym('M 177 466 L 177 474', d => CLOSE_LINE(d, 'c2', 1.2)),
    // Sole edge
    sym('M 160 574 L 192 574', d => S(d, 'c1-dark', 3)),
    heel ? sym('M 184 568 L 191 568 L 190 586 L 186 586 Z', d => D(d, 'c1-dark')) : [],
    platform ? sym('M 156 566 L 196 566 L 196 586 L 156 586 Z', d => D(d, 'c2')) : [],
  ])],

  /** Boots for the lying-side pose (toes up, side view). */
  'boots-lying': () => [part('main', 0, [
    F('M 470 312 L 530 312 L 540 294 C 545 288 554 290 553 298 L 550 338 L 470 338 Z'),
    S('M 472 312 L 472 338', 'c2', 3), HEM('M 470 312 L 470 338'),
    SEAM('M 480 318 L 528 318'),
    D('M 548 300 L 556 302 L 554 338 L 548 338 Z', 'c1-dark'),
    FOLD('M 520 314 Q 526 326 520 336', 'c1', 0.7),
  ])],

  /** Bodysuit for the lying-side pose: covers the visible limbs and torso. */
  'bodysuit-lying': () => [part('main', 1, [
    F(LYING_BODY.legFar, 'c1-dark'), F(LYING_BODY.armFar, 'c1-dark'),
    F(LYING_BODY.torso), F(LYING_BODY.legNear), F(LYING_BODY.armNear),
    F('M 128 290 L 152 290 L 152 316 L 128 316 Z'),
    SEAM('M 310 318 C 360 320 400 322 424 324 C 470 326 500 328 526 328'),
    FOLD('M 420 312 Q 426 324 420 334', 'c1', 0.6),
  ])],

  heels: () => [part('main', 0, [
    sym('M 164 548 L 188 548 C 191 556 192 566 189 574 L 166 576 C 161 570 161 556 164 548 Z', d => F(d)),
    sym('M 182 572 L 187 572 L 186 586 L 184 586 Z', d => D(d, 'c1-dark')),
    sym('M 166 553 L 188 553', d => S(d, 'c2', 1.6)),
  ])],

  // ── Accessories ──
  crown: () => [part('accessories', 3, [
    F('M 172 60 L 168 26 L 184 42 L 200 14 L 216 42 L 232 26 L 228 60 Q 200 54 172 60 Z'),
    S('M 172 58 Q 200 52 228 58', 'c1-dark', 2),
    D(ellipse(200, 22, 4), 'c2'), D(ellipse(184, 44, 3), 'c2'), D(ellipse(216, 44, 3), 'c2'), D(ellipse(200, 50, 3), 'c2'),
  ])],

  circlet: ({ motif = 'leaf' } = {}) => {
    const p0 = [172, 54], c = [200, 42], p2 = [228, 54];
    const shapes = [S('M 172 54 Q 200 42 228 54', 'c1-dark', 3)];
    if (motif === 'rose') {
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const [x, y] = qPoint(p0, c, p2, t);
        shapes.push(F(ellipse(x, y - 2, 7)), S(ellipse(x, y - 2, 4), 'c1-light', 1), D(ellipse(x, y - 2, 2), 'c2'));
      }
    } else {
      for (let i = 0; i <= 8; i++) {
        const [x, y] = qPoint(p0, c, p2, i / 8);
        shapes.push(F(leaf(x, y, -90 + (i % 2 ? 38 : -38))));
        if (i % 2 === 0) shapes.push(D(ellipse(x, y + 1, 2.6), 'c2'));
      }
    }
    return [part('accessories', 3, shapes)];
  },

  'hat-top': () => [part('accessories', 3, [
    F('M 174 48 L 176 6 Q 200 0 224 6 L 226 48 Z'),
    D('M 175 36 L 225 36 L 225 48 L 175 48 Z', 'c2'),
    F('M 156 52 Q 200 62 244 52 L 244 46 Q 200 54 156 46 Z', 'c1-dark'),
    S('M 211 8 L 206 18 L 212 24 L 207 32', 'c1-light', 1.2),
  ])],

  /** Witch hat: the brim is split so its back half sits behind the crown
   *  and its front lip shows thickness; `bend` gives the stitched, bent tip;
   *  `buckle` adds a buckle in colour 3 on the band. */
  'hat-witch': ({ stars = false, buckle = false, bend = false } = {}) => {
    const crown = bend
      ? 'M 168 54 C 176 38 186 22 196 10 C 204 2 216 2 228 8 C 238 14 246 22 250 32 C 240 26 230 22 222 22 C 220 32 224 44 232 54 Z'
      : 'M 168 54 C 182 34 196 12 238 2 C 222 16 224 34 232 54 Z';
    return [part('accessories', 3, [
      F('M 132 56 Q 200 40 268 56 Q 200 50 132 56 Z', 'c1-dark'),
      F(crown),
      bend
        ? [FOLD('M 196 12 C 206 14 214 18 222 22'), SEAM('M 186 30 C 196 26 206 24 218 24'), FOLD('M 190 26 C 186 36 180 46 176 54', 'c1', 0.6)]
        : [FOLD('M 200 20 C 194 32 186 44 180 54')],
      // Brim underside, seen below the front lip
      F('M 132 56 Q 200 78 268 56 L 266 60 Q 200 84 134 60 Z', 'c1-dark'),
      F('M 132 56 Q 200 78 268 56 Q 200 64 132 56 Z'),
      HEM('M 132 56 Q 200 78 268 56'),
      D('M 168 50 Q 200 58 232 50 L 233 56 Q 200 64 167 56 Z', 'c2'),
      SEAM('M 169 51 Q 200 59 231 51', 'c2'),
      buckle ? [
        CLOSE('M 190 49 L 208 49 L 208 61 L 190 61 Z', 'c3'),
        CLOSE('M 194 52.5 L 204 52.5 L 204 57.5 L 194 57.5 Z', 'c2'),
        CLOSE_LINE('M 199 52 L 199 58', 'c3-dark', 1.2),
      ] : [],
      stars ? [[204, 30, 4], [221, 16, 3], [190, 44, 3]].map(([x, y, r]) => D(star(x, y, r), 'c2')) : [],
    ])];
  },

  horns: () => [part('accessories', 3, [
    sym('M 184 54 C 172 34 160 20 148 14 C 152 30 162 44 176 60 Z', d => F(d)),
    D(ellipse(182, 56, 5, 3), 'c2'), D(ellipse(218, 56, 5, 3), 'c2'),
  ])],

  halo: () => [part('accessories', 3, [
    S(ellipse(200, 22, 34, 9), 'c1-light', 5, { opacity: 0.6 }),
    S(ellipse(200, 22, 34, 9), 'c1', 2),
  ])],

  mask: () => [part('accessories', 2, [
    F('M 168 70 C 178 62 194 64 200 72 C 206 64 222 62 232 70 C 236 82 226 92 214 90 C 207 88 203 82 200 82 C 197 82 193 88 186 90 C 174 92 164 82 168 70 Z'),
    D(ellipse(186, 77, 7, 4), 'void'), D(ellipse(214, 77, 7, 4), 'void'),
    S('M 168 70 C 178 62 194 64 200 72 C 206 64 222 62 232 70', 'c2', 1.5),
  ])],

  veil: () => [part('accessories', 2, [
    F('M 166 50 Q 200 36 234 50 L 240 128 Q 200 140 160 128 Z', 'c1', { opacity: 0.55 }),
    S(scallop(160, 240, 129, 5, 8), 'c1', 1.2),
  ])],

  choker: () => [part('accessories', 0, [
    F('M 188 128 L 212 128 L 212 137 L 188 137 Z'),
    S('M 200 137 L 200 141', 'c2', 1.2),
    D(ellipse(200, 146, 4.5, 6.5), 'c2'),
  ])],

  amulet: () => [part('accessories', 0, [
    S('M 189 138 Q 200 192 211 138', 'c1', 1.6),
    F(ellipse(200, 190, 7, 9), 'c2'),
    S(ellipse(200, 190, 7, 9), 'c1', 1.5),
  ])],

  gloves: ({ length = 'opera' } = {}) => {
    const glove = length === 'opera'
      ? 'M 127 262 L 141 265 L 133 331 C 134 341 133 350 127 352 C 121 352 117 342 119 330 Z'
      : 'M 119 320 L 134 323 L 133 331 C 134 341 133 350 127 352 C 121 352 117 342 119 330 Z';
    const cuff = length === 'opera' ? 'M 127 263 L 141 266' : 'M 119 321 L 134 324';
    return [part('accessories', 1, [sym(glove, d => F(d)), sym(cuff, d => S(d, 'c1-light', 1.5))])];
  },

  wings: ({ style = 'fairy' } = {}) => {
    const sets = {
      fairy: {
        panels: [
          'M 196 196 C 150 120 76 66 44 84 C 30 132 82 196 192 212 Z',
          'M 194 218 C 128 232 66 288 72 340 C 112 352 170 292 196 228 Z',
        ],
        veins: ['M 192 204 C 140 160 96 110 60 92', 'M 190 208 C 140 190 90 150 52 140', 'M 192 222 C 140 252 100 290 82 330'],
      },
      feather: {
        panels: ['M 196 196 C 160 140 110 84 50 70 C 34 100 44 150 70 190 C 52 200 46 230 60 260 C 84 270 120 268 150 250 C 166 246 184 236 194 224 Z'],
        veins: ['M 60 92 Q 90 120 110 150', 'M 52 130 Q 86 150 120 176', 'M 64 190 Q 100 196 140 206', 'M 66 240 Q 104 238 150 230'],
      },
      bat: {
        panels: ['M 196 200 C 160 140 110 96 52 86 L 64 130 C 52 132 40 146 36 164 C 52 160 64 166 70 176 C 60 186 56 204 60 220 C 76 210 94 210 104 218 C 104 230 112 244 124 250 C 136 236 160 224 194 222 Z'],
        veins: ['M 196 204 L 52 86', 'M 196 206 L 36 164', 'M 196 210 L 60 220', 'M 196 214 L 124 250'],
      },
    }[style] || {};
    return [part('back', 0, [
      ...(sets.panels || []).map(p => sym(p, d => F(d))),
      ...(sets.veins || []).map(v => sym(v, d => S(d, 'c2', 1.2, { opacity: 0.8 }))),
    ])];
  },

  staff: () => [part('accessories', 4, [
    F('M 270 132 L 278 132 L 290 586 L 282 586 Z'),
    D(ellipse(274, 118, 24), 'c2', { opacity: 0.22 }),
    F(ellipse(274, 118, 14), 'c2'),
    S('M 262 130 Q 256 114 266 100 M 286 130 Q 292 114 282 100', 'c1', 2.5),
  ])],

  cane: () => [part('accessories', 4, [
    F('M 274 346 L 280 346 L 292 586 L 286 586 Z'),
    F(ellipse(277, 340, 9, 8), 'c2'),
    S('M 273 352 L 281 352', 'c2', 2.5),
  ])],

  // ── Chest emblem: one shape group centred on the bust anchor (200,196) ──
  emblem: ({ shape = 'star' } = {}) => {
    const cx = 200, cy = 196;
    const poly = (r, n, inner) => {
      const pts = [];
      for (let i = 0; i < n * 2; i++) {
        const a = ((-90 + (i * 180) / n) * Math.PI) / 180, rr = i % 2 ? r * inner : r;
        pts.push(`${(cx + Math.cos(a) * rr).toFixed(2)} ${(cy + Math.sin(a) * rr).toFixed(2)}`);
      }
      return `M ${pts.join(' L ')} Z`;
    };
    const n = shape === 'star' ? 5 : 4, inner = shape === 'star' ? 0.42 : 0.5;
    const mark = poly(15, n, inner), markIn = poly(10.5, n, inner);
    return [part('overlay', 0, [
      // Opaque backing disc with a contrasting outline
      D(ellipse(cx, cy, 22), 'c2', { opacity: 1 }),
      S(ellipse(cx, cy, 22), 'c2-dark', 2),
      // Metallic mark with a bevelled inner edge
      F(mark, 'c1'),
      S(mark, 'c1-dark', 1.2),
      HEM(markIn, 'c1'),
    ])];
  },

  // ── Decorative effects ──
  mist: () => [part('effects', 0, [
    // Flat soft fills: mist is light, not a shaded fabric
    D(ellipse(200, 560, 140, 10), 'c1-light', { opacity: 0.14 }),
    D(ellipse(110, 570, 96, 14), 'c1', { opacity: 0.16 }),
    D(ellipse(300, 566, 104, 15), 'c1', { opacity: 0.16 }),
    D(ellipse(200, 580, 190, 16), 'c1-light', { opacity: 0.2 }),
  ])],

  sparkle: () => [part('effects', 1,
    [[78, 160, 8], [320, 120, 6], [64, 320, 5], [336, 300, 9], [96, 470, 6], [316, 450, 5], [150, 30, 4], [262, 64, 5]]
      .map(([x, y, r]) => F(star(x, y, r))),
  )],

  // ── Props (rigid, local coordinates; manifest transform places them) ──

  /** Twig besom. Origin = the grip, handle up, bristles toward the floor. */
  broom: () => {
    const twigs = [-6, -3, 0, 3, 6].map(x => S(`M ${x} 122 C ${x * 1.6} 170 ${x * 3.4} 205 ${x * 5.2} 230`, 'c2-dark', 0.9, { opacity: 0.8 }));
    const bind = y => [CLOSE(`M -${8 + (y - 120) * 0.12} ${y} L ${8 + (y - 120) * 0.12} ${y} L ${9 + (y - 120) * 0.12} ${y + 6} L -${9 + (y - 120) * 0.12} ${y + 6} Z`, '#8a6a3a'),
      SEAM(`M -${8 + (y - 120) * 0.12} ${y + 3} L ${8 + (y - 120) * 0.12} ${y + 3}`, 'c2')];
    return [part('accessories', 4, [
      F('M -3.5 -232 C -4 -120 -3.5 0 -3 128 L 3 128 C 3.5 0 4 -120 3.5 -232 Q 0 -237 -3.5 -232 Z'),
      S('M -0.5 -228 L -0.5 124', 'c1-light', 0.8, { opacity: 0.45 }),
      S('M 1.8 -224 C 2.4 -150 1 -60 1.6 120', 'c1-dark', 0.6, { opacity: 0.4 }),
      S('M -2.2 -200 C -1.6 -120 -2.6 -20 -2 110', 'c1-dark', 0.6, { opacity: 0.4 }),
      D(ellipse(0, -160, 4.6, 3), 'c1-dark'), D(ellipse(1, -64, 4.2, 2.6), 'c1-dark'),
      F('M -8 118 C -16 160 -28 200 -36 230 Q 0 241 36 230 C 28 200 16 160 8 118 Z', 'c2', { material: 'straw' }),
      twigs, bind(124), bind(140), bind(156),
      S('M -36 230 Q 0 241 36 230', 'c2-dark', 1.4),
    ])];
  },

  // ── Wearable structures (rigid; own geometry, never a garment template) ──

  /** Human-sized chess rook worn from the neck to the shins.
   *  `lying` + `broken` = the toppled, sacrificed state (lying-side pose). */
  'rook-tower': ({ lying = false, broken = false } = {}) => {
    if (lying) {
      const teeth = [232, 258, 284, 310, 336].map(y => F(`M 104 ${y - 2} L 120 ${y - 2} L 120 ${y + 14} L 104 ${y + 14} Z`, 'c1'));
      return [part('structure', 0, [
        { d: ellipse(292, 348, 196, 7), fill: '#000000', opacity: 0.3 },
        F('M 172 240 C 260 238 340 236 412 232 L 412 346 C 340 342 260 340 172 338 Z'),
        F('M 410 226 L 436 221 L 436 351 L 410 349 Z', 'c2'),
        F('M 434 214 L 462 209 L 462 357 L 434 354 Z', 'c1'),
        HEM('M 462 209 L 462 357'), HEM('M 436 221 L 436 351'),
        F('M 158 236 L 174 238 L 174 340 L 158 342 Z', 'c2'),
        F('M 118 228 L 160 230 L 160 346 L 118 348 Z'),
        broken ? [] : teeth,
        broken ? [
          // Two merlons survive; the rest broke off with a jagged edge
          teeth[3], teeth[4],
          F('M 118 228 L 142 229 L 150 246 L 140 258 L 152 270 L 138 282 L 118 286 Z', 'void'),
          S('M 142 229 L 150 246 L 140 258 L 152 270 L 138 282 L 118 286', 'c1-dark', 1.6),
          S('M 214 239 L 232 262 L 222 284 L 246 302 L 240 318', 'c1-dark', 1.6),
          S('M 232 262 L 252 258', 'c1-dark', 1),
          S('M 330 236 L 336 252 L 328 266', 'c1-dark', 1.2),
        ] : [],
        SEAM('M 176 289 C 260 288 340 288 410 289', 'c1'),
        SEAM('M 176 262 C 260 260 340 258 410 256', 'c1'), SEAM('M 176 316 C 260 316 340 318 410 320', 'c1'),
        HEM('M 118 228 L 160 230'), HEM('M 172 240 C 260 238 340 236 412 232'),
        D(ellipse(196, 330, 14, 5), 'void', { opacity: 0.85 }),
      ])];
    }
    const teeth = [136, 163.5, 191, 218.5, 246].map(x => F(`M ${x} 122 L ${x} 102 L ${x + 18} 102 L ${x + 18} 122 Z`, 'c1'));
    return [part('structure', 0, [
      F('M 146 172 C 144 260 138 340 134 420 L 266 420 C 262 340 256 260 254 172 Z'),
      // Foam panel joints and the hoop ridges inside the shell
      [176, 200, 224].map(x => SEAM(`M ${x} 176 C ${x - (200 - x) * 0.05} 300 ${x - (200 - x) * 0.12} 380 ${x - (200 - x) * 0.18} 418`)),
      S('M 145 204 Q 200 212 255 204', 'c1-dark', 1, { opacity: 0.35 }),
      S('M 136 396 Q 200 406 264 396', 'c1-dark', 1, { opacity: 0.35 }),
      sym('M 146 168 C 140 172 138 184 140 198 C 144 202 150 198 150 186 Z', d => D(d, 'void', { opacity: 0.85 })),
      F('M 140 160 L 260 160 L 256 175 L 144 175 Z', 'c2'), HEM('M 144 175 L 256 175'),
      F('M 136 122 L 264 122 L 262 162 L 138 162 Z'),
      teeth,
      HEM('M 136 102 L 154 102'), HEM('M 246 102 L 264 102'),
      S('M 136 122 L 264 122', 'c1-dark', 1.4, { opacity: 0.6 }),
      F('M 128 418 L 272 418 L 280 446 L 120 446 Z', 'c2'), HEM('M 120 446 L 280 446'),
      F('M 114 444 L 286 444 L 290 470 L 110 470 Z'), HEM('M 110 470 L 290 470'),
    ])];
  },

  /** Rook turret headpiece in local coordinates: base at y = 0, rising up. */
  'rook-headpiece': () => [part('accessories', 3, [
    F('M -22 0 L -19 -30 L 19 -30 L 22 0 Z'),
    SEAM('M 0 -2 L 0 -29'),
    F('M -26 -31 L 26 -31 L 26 -44 L -26 -44 Z', 'c2'),
    [-26, -5, 16].map(x => F(`M ${x} -44 L ${x} -54 L ${x + 10} -54 L ${x + 10} -44 Z`, 'c1')),
    HEM('M -26 -44 L 26 -44'),
    D('M -24 -3 L 24 -3 L 24 3 L -24 3 Z', 'c3'),
  ])],

  /** Foam rubble around the toppled rook. */
  'rook-debris': ({ layout = 'fallen' } = {}) => {
    const blocks = layout === 'fallen'
      ? [[60, 352, 18, 13, -18], [88, 366, 16, 12, 24], [150, 360, 20, 14, 8], [36, 338, 14, 10, 40], [208, 372, 12, 9, -30], [122, 382, 15, 11, 12]]
      : [[150, 566, 16, 12, -14], [236, 574, 14, 10, 20]];
    return [part('effects', 0, blocks.map(([x, y, w, h, deg]) => {
      const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
      const pt = (dx, dy) => `${(x + dx * c - dy * s).toFixed(1)} ${(y + dx * s + dy * c).toFixed(1)}`;
      const d = `M ${pt(-w / 2, -h / 2)} L ${pt(w / 2, -h / 2)} L ${pt(w / 2, h / 2)} L ${pt(-w / 2, h / 2)} Z`;
      return [{ d: ellipse(x, y + h * 0.6, w * 0.7, 2.5), fill: '#000000', opacity: 0.3 }, F(d), HEM(`M ${pt(-w / 2, h / 2)} L ${pt(w / 2, h / 2)}`)];
    }))];
  },

  // ── Standing-back templates ──
  // Each is drawn from behind against BACK_BODY and the standing-back anchors.
  // None reuses or mirrors a front path; `sym` is used only for left/right
  // symmetry inside the back view itself.

  /** Base model, standing-back: back of the skull, nape, blades, spine, seat. */
  'mannequin-back': () => [part('base', 0, [
    sym(BACK_BODY.legL, d => F(d)),
    sym(BACK_BODY.footL, d => F(d, 'c1-dark')),
    sym(BACK_BODY.armL, d => F(d)),
    F(BACK_BODY.torso), F(BACK_BODY.neck), F(BACK_BODY.head),
    S(BACK_BODY.hairline, 'c1-dark', 1.2, { opacity: 0.4 }),
    S(BACK_BODY.trapezius, 'c1-dark', 1, { opacity: 0.4 }),
    S(BACK_BODY.blades, 'c1-dark', 1, { opacity: 0.4 }),
    S(BACK_BODY.spine, 'c1-dark', 0.9, { opacity: 0.35 }),
    S('M 170 262 Q 200 258 230 262', 'c1-dark', 1, { opacity: 0.35 }),
    S(BACK_BODY.gluteal, 'c1-dark', 1.1, { opacity: 0.4 }),
    S(BACK_BODY.knees, 'c1-dark', 1, { opacity: 0.4 }),
    sym('M 131 266 Q 126 262 122 266', d => S(d, 'c1-dark', 0.9, { opacity: 0.4 })),
  ])],

  /** Cape from behind: the outer face covers the back from the shoulders to
   *  the hem. The lining shows only as a turn-back along the side edges. */
  'cape-back': ({ length = 'floor', stars = false, collar } = {}) => {
    const floor = length === 'floor';
    const outer = floor
      ? 'M 176 146 C 160 147 144 150 136 158 C 128 166 124 180 122 196 C 106 280 76 420 58 574 C 130 574 270 574 342 574 C 324 420 294 280 278 196 C 276 180 272 166 264 158 C 256 150 240 147 224 146 Q 200 152 176 146 Z'
      : 'M 176 146 C 162 148 155 151 150 157 C 124 204 106 262 100 326 C 150 342 250 342 300 326 C 294 262 276 204 250 157 C 245 151 238 148 224 146 Q 200 152 176 146 Z';
    const turn = floor
      ? 'M 136 158 C 128 166 124 180 122 196 C 106 280 76 420 58 574 L 70 576 C 86 416 116 284 132 202 C 134 186 138 172 146 162 Z'
      : 'M 150 157 C 124 204 106 262 100 326 L 112 329 C 118 268 134 212 158 164 Z';
    const turnR = floor
      ? 'M 264 158 C 272 166 276 180 278 196 C 294 280 324 420 342 574 L 330 576 C 314 416 284 284 268 202 C 266 186 262 172 254 162 Z'
      : 'M 250 157 C 276 204 294 262 300 326 L 288 329 C 282 268 266 212 242 164 Z';
    const hem = floor ? 'M 58 574 C 130 574 270 574 342 574' : 'M 100 326 C 150 342 250 342 300 326';
    const bottom = floor ? 578 : 330;
    const folds = floor
      ? [FOLD('M 166 160 C 140 270 108 420 90 574'), FOLD('M 234 160 C 260 270 292 420 310 574'),
         FOLD('M 184 164 C 170 300 154 440 146 574', 'c1', 0.7), FOLD('M 216 164 C 230 300 246 440 254 574', 'c1', 0.7)]
      : [FOLD('M 166 160 C 144 220 124 280 114 334'), FOLD('M 234 160 C 256 220 276 280 286 334'),
         FOLD('M 186 164 C 176 230 168 290 164 338', 'c1', 0.7), FOLD('M 214 164 C 224 230 232 290 236 338', 'c1', 0.7)];
    const starShapes = stars
      ? [[96, 330, 5], [84, 450, 6], [130, 520, 4], [304, 340, 5], [318, 460, 6], [270, 530, 4], [118, 232, 4], [286, 236, 4], [200, 380, 5]]
          .map(([x, y, r]) => D(star(x, y, r), 'c2-light'))
      : [];
    return [
      part('outerwear', 0, [
        F(outer),
        F(turn, 'c2'), F(turnR, 'c2'),
        folds,
        SEAM(`M 200 152 C 199 260 201 380 200 ${bottom + 8}`),
        SEAM('M 156 160 C 180 172 220 172 244 160'),
        HEM(hem),
        starShapes,
      ]),
      ...(collar === 'standing' ? [part('outerwear', 1, [
        // Outer face of the standing collar, rising behind the head
        F('M 138 160 C 144 128 152 100 164 78 C 176 92 188 98 200 98 C 212 92 224 92 236 78 C 248 100 256 128 262 160 C 232 150 168 150 138 160 Z'),
        FOLD('M 156 150 C 158 126 162 104 168 88'), FOLD('M 244 150 C 242 126 238 104 232 88'),
        SEAM('M 200 100 L 200 152'),
        HEM('M 164 78 C 176 92 188 98 200 98 C 212 92 224 92 236 78'),
      ])] : []),
    ];
  },

  /** Column gown from behind: back bodice with princess seams, a centre-back
   *  seam (the buttons are on the front), straps and the column skirt. */
  'gown-column-back': ({ slit = false } = {}) => [part('main', 1, [
    F('M 168 258 C 154 290 148 312 150 340 C 152 410 150 480 134 570 C 170 582 230 582 266 570 C 250 480 248 410 250 340 C 252 312 246 290 232 258 Z'),
    slit ? D('M 152 410 C 156 470 150 520 138 572 L 156 574 C 162 520 168 470 168 416 Z', 'base') : [],
    sym('M 176 300 C 170 400 166 500 158 574', d => FOLD(d)),
    sym('M 188 290 C 186 400 184 500 182 578', d => FOLD(d, 'c1', 0.7)),
    // Seat and hip shaping
    sym('M 160 312 C 176 330 192 330 198 318', d => S(d, 'c1-dark', 1.2, { opacity: 0.35 })),
    HEM('M 134 570 C 170 582 230 582 266 570'),
    F('M 156 176 C 170 180 186 192 200 192 C 214 192 230 180 244 176 C 242 208 238 238 234 264 L 166 264 C 162 238 158 208 156 176 Z'),
    sym('M 164 180 L 161 152', d => S(d, 'c1', 5, { cap: 'round' })),
    S('M 156 176 C 170 180 186 192 200 192 C 214 192 230 180 244 176', 'c2', 2.5),
    sym('M 182 196 C 176 220 178 244 176 262', d => SEAM(d)),
    SEAM('M 200 193 C 200 300 201 450 200 578'),
    S('M 166 263 Q 200 259 234 263', 'c2', 2),
  ])],

  /** Heels from behind: heel counters with the ankle strap and a spike
   *  centred under each heel. */
  'heels-back': () => [part('main', 0, [
    sym('M 169 538 L 189 538 C 191 550 192 562 188 574 C 184 577 174 577 170 574 C 166 562 167 550 169 538 Z', d => F(d)),
    sym('M 177 574 L 182 574 L 181 588 L 178 588 Z', d => D(d, 'c1-dark')),
    sym('M 169 542 Q 179 546 189 542', d => S(d, 'c2', 2)),
    sym('M 171 566 Q 179 570 187 566', d => S(d, 'c1-dark', 1, { opacity: 0.45 })),
  ])],

  /** Gloves from behind: the backs of the hands and forearms. */
  'gloves-back': ({ length = 'opera' } = {}) => {
    const opera = length === 'opera';
    const glove = opera
      ? 'M 124 262 L 142 266 C 140 290 136 312 134 332 C 135 343 133 353 127 354 C 121 354 116 346 117 332 C 118 316 121 290 124 262 Z'
      : 'M 118 320 L 135 323 C 134 326 134 329 134 332 C 135 343 133 353 127 354 C 121 354 116 346 117 332 C 117 328 118 324 118 320 Z';
    const cuff = opera ? 'M 124 263 L 142 267' : 'M 118 321 L 135 324';
    // Band 'secondary' (below outerwear): the hands hang at the sides under a
    // floor-length cape, so the cape must cover them from behind.
    return [part('secondary', 0, [
      sym(glove, d => F(d)),
      sym(cuff, d => S(d, 'c1-light', 1.5)),
      // Knuckles and the seams between the fingers
      sym('M 120 340 Q 126 337 132 340', d => S(d, 'c1-dark', 1, { opacity: 0.4 })),
      sym('M 127 342 L 127 350', d => S(d, 'c1-dark', 0.8, { opacity: 0.35 })),
    ])];
  },

  /** Choker from behind: the band around the nape with its hook and eye. */
  'choker-back': () => [part('accessories', 0, [
    F('M 188 127 Q 200 130 212 127 L 212.6 136 Q 200 139 187.4 136 Z'),
    CLOSE(ellipse(200, 132.6, 3.2, 2.4), 'c2'),
    CLOSE_LINE('M 200 129.6 L 200 135.6', 'c2', 1.2),
  ])],

  /** Graceful fallback for a missing or broken asset: a dashed outline
   *  of the slot's area with a short label. Never a broken image. */
  missing: ({ slot = 'main', label = 'Missing asset', canvas = null } = {}) => {
    // Slot regions are drawn for standing-front; other pose canvases get a
    // centred outline so the label is never placed off the figure.
    const [x, y, w, h] = canvas && canvas.width !== 400
      ? [canvas.width * 0.12, canvas.height * 0.25, canvas.width * 0.76, canvas.height * 0.55]
      : MISSING_REGIONS[slot] || MISSING_REGIONS.main;
    return [part(MISSING_BANDS[slot] || 'main', 9, [
      { d: `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`, fill: '#d4b8e8', opacity: 0.08 },
      S(`M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`, '#d4b8e8', 1.5, { dash: '6 5', opacity: 0.8 }),
      { text: label, x: x + w / 2, y: y + h / 2, size: 11, fill: '#ecdff5' },
    ])];
  },
};

/** Area each slot occupies on the canvas, for missing-asset outlines. */
const MISSING_REGIONS = {
  base: [120, 30, 160, 550], main: [120, 150, 160, 430], bodice: [150, 190, 100, 130], overskirt: [100, 250, 200, 230],
  outerwear: [90, 140, 220, 440], footwear: [150, 410, 100, 180], head: [160, 4, 80, 64],
  face: [164, 58, 72, 40], neck: [178, 122, 44, 40], hands: [104, 256, 192, 104],
  back: [40, 80, 320, 280], held: [250, 96, 60, 490], effect: [20, 520, 360, 70],
  structure: [110, 100, 180, 380], overlay: [130, 150, 140, 420],
};
const MISSING_BANDS = {
  base: 'base', main: 'main', bodice: 'secondary', overskirt: 'secondary', outerwear: 'outerwear', footwear: 'main',
  head: 'accessories', face: 'accessories', neck: 'accessories', hands: 'accessories',
  back: 'back', held: 'accessories', effect: 'effects', structure: 'structure', overlay: 'overlay',
};

/**
 * Build a template's parts, or null if the template doesn't exist.
 * @param {string} id
 * @param {object} [params]
 */
export function buildTemplate(id, params = {}) {
  const t = Object.prototype.hasOwnProperty.call(TEMPLATES, id) ? TEMPLATES[id] : null;
  return t ? t(params) : null;
}
