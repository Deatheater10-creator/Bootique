/**
 * KIROWEEN — Base models (mannequin-standard)
 *
 * A neutral, faceless fashion figure drawn once per pose set. Anchors live
 * in data/poses.js; this module holds the body outlines garments follow.
 *
 *   BODY        standing-front, 400 × 600 canvas
 *   BACK_BODY   standing-back, drawn separately from behind (never BODY mirrored)
 *   LYING_BODY  lying-side, 600 × 400 canvas: lying on the back, seen from
 *               the side, head to the left. Drawn separately, not a rotated
 *               standing figure.
 *
 * ANCHORS / ANCHORS_NORMALIZED are the standing-front anchors, kept for
 * existing callers; use data/poses.js for other pose sets.
 */

import { CANVAS } from '../data/manifest.js';
import { POSE_SETS, normalizedAnchors } from '../data/poses.js';

export const BASE_MODEL_ID = 'standard';

/** Standing-front anchor points in canvas units (x, y). */
export const ANCHORS = POSE_SETS['standing-front'].anchors;
export const ANCHORS_NORMALIZED = Object.freeze(normalizedAnchors('standing-front'));

/** Mirror an absolute SVG path across the standing canvas centre (x = 200).
 *  Supports absolute M L H V C S Q T Z only (no arcs). */
export function mirrorPath(d) {
  const tokens = d.match(/[A-Za-z]|-?\d*\.?\d+/g) || [];
  let cmd = '', i = 0;
  return tokens.map(tok => {
    if (/^[a-z]$/i.test(tok)) {
      if (!'MLHVCSQTZ'.includes(tok)) throw new Error(`mirrorPath: command "${tok}" not supported (absolute M L H V C S Q T Z only)`);
      cmd = tok; i = 0; return tok;
    }
    const n = parseFloat(tok);
    const isX = cmd === 'H' || (cmd !== 'V' && i % 2 === 0);
    i++;
    return isX ? String(+(CANVAS.width - n).toFixed(2)) : tok;
  }).join(' ');
}

/** Ellipse as a path (two arcs), so every shape is a `d` string. */
export const ellipse = (cx, cy, rx, ry = rx) =>
  `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;

const armL  = 'M 150 156 C 138 160 133 175 133 190 L 127 262 L 119 330 C 117 342 121 352 127 352 C 132 350 134 340 132 330 L 140 264 L 148 202 Z';
const legL  = 'M 148 300 C 148 360 158 400 163 432 C 165 470 167 520 169 548 L 187 548 C 187 520 190 470 192 432 C 196 395 199 352 200 318 Z';
const footL = 'M 166 548 L 188 548 C 192 556 192 566 186 572 L 168 572 C 162 566 162 556 166 548 Z';

/** Standing-front body outlines, reused by garments that follow the figure. */
export const BODY = Object.freeze({
  head:  ellipse(200, 78, 27, 35),
  neck:  'M 189 104 L 211 104 L 212 150 L 188 150 Z',
  torso: 'M 150 154 Q 200 142 250 154 C 254 180 247 200 244 216 C 238 240 232 252 232 262 C 236 280 252 292 252 312 L 148 312 C 148 292 164 280 168 262 C 168 252 162 240 156 216 C 153 200 146 180 150 154 Z',
  armL, armR: mirrorPath(armL),
  legL, legR: mirrorPath(legL),
  footL, footR: mirrorPath(footL),
  /** Sleeve-length arm (shoulder to wrist, no hand). */
  sleeveL: 'M 150 156 C 138 160 133 175 133 190 L 127 262 L 120 328 L 133 331 L 140 264 L 148 202 Z',
});

/**
 * Standing-back body outlines (400 � 600 canvas, same scale and anchor heights
 * as BODY). Drawn separately for a figure seen from behind: back of the skull
 * with no face, nape, trapezius slope, shoulder blades, spine, seat, backs of
 * the knees, fuller calves and heel cups. It is not BODY mirrored or rotated.
 * `L`/`R` are canvas sides (see STANDING_BACK_ANCHORS in data/poses.js).
 */
export const BACK_BODY = Object.freeze({
  head:  'M 172 82 C 171 58 183 43 200 43 C 217 43 229 58 228 82 C 228 98 218 113 200 113 C 182 113 172 98 172 82 Z',
  neck:  'M 190 106 L 210 106 L 214 150 L 186 150 Z',
  torso: 'M 188 144 C 174 146 160 149 150 155 C 146 180 153 202 157 218 C 161 238 168 250 168 262 C 168 280 149 290 148 310 C 148 320 152 328 163 331 C 179 335 192 333 200 327 C 208 333 221 335 237 331 C 248 328 252 320 252 310 C 251 290 232 280 232 262 C 232 250 239 238 243 218 C 247 202 254 180 250 155 C 240 149 226 146 212 144 Z',
  armL:  'M 150 156 C 137 159 131 172 131 188 C 129 214 126 240 124 262 C 121 290 118 316 117 332 C 116 346 121 354 127 354 C 133 353 135 343 134 332 C 136 312 140 290 142 266 C 145 244 148 220 149 200 Z',
  armR:  'M 250 156 C 263 159 269 172 269 188 C 271 214 274 240 276 262 C 279 290 282 316 283 332 C 284 346 279 354 273 354 C 267 353 265 343 266 332 C 264 312 260 290 258 266 C 255 244 252 220 251 200 Z',
  legL:  'M 148 304 C 147 356 156 398 160 432 C 158 462 154 488 160 508 C 164 524 168 536 170 548 L 188 548 C 189 530 192 510 193 490 C 194 470 192 452 192 436 C 196 396 199 352 200 322 Z',
  legR:  'M 252 304 C 253 356 244 398 240 432 C 242 462 246 488 240 508 C 236 524 232 536 230 548 L 212 548 C 211 530 208 510 207 490 C 206 470 208 452 208 436 C 204 396 201 352 200 322 Z',
  footL: 'M 168 548 L 190 548 C 192 556 191 565 187 571 C 183 574 175 574 171 571 C 166 565 166 556 168 548 Z',
  footR: 'M 232 548 L 210 548 C 208 556 209 565 213 571 C 217 574 225 574 229 571 C 234 565 234 556 232 548 Z',
  /** Sleeve-length arm (shoulder to wrist, no hand). */
  sleeveL: 'M 150 156 C 137 159 131 172 131 188 C 129 214 126 240 124 262 L 118 328 L 132 331 C 134 312 140 290 142 266 C 145 244 148 220 149 200 Z',
  // Back-only detail strokes and shapes.
  hairline: 'M 175 88 C 179 104 189 111 200 111 C 211 111 221 104 225 88',
  trapezius: 'M 188 146 C 178 152 166 158 156 168 M 212 146 C 222 152 234 158 244 168',
  blades: 'M 170 178 C 176 172 190 176 192 192 C 190 206 178 208 172 200 C 168 192 168 184 170 178 Z M 230 178 C 224 172 210 176 208 192 C 210 206 222 208 228 200 C 232 192 232 184 230 178 Z',
  spine: 'M 200 146 C 201 180 199 220 200 262 C 200 282 201 306 200 330',
  gluteal: 'M 156 324 C 172 334 190 334 200 327 C 210 334 228 334 244 324',
  knees: 'M 161 427 C 169 432 181 432 192 428 M 239 427 C 231 432 219 432 208 428',
});
/** Lying-side body outlines (600 × 400 canvas, floor at y = 340). */
export const LYING_BODY = Object.freeze({
  head:   'M 64 296 C 64 270 84 258 106 260 C 126 262 136 278 134 298 C 132 318 114 330 94 328 C 74 326 64 314 64 296 Z',
  nose:   'M 98 262 C 100 254 106 252 110 258',
  neck:   'M 128 290 L 152 290 L 152 316 L 128 316 Z',
  torso:  'M 150 286 C 176 270 236 270 262 280 C 286 286 304 288 312 294 L 314 334 C 280 338 210 340 150 334 Z',
  armFar: 'M 162 300 C 190 304 240 312 286 318 L 304 322 L 302 332 L 284 330 C 236 326 188 320 160 316 Z',
  legFar: 'M 306 296 C 360 296 400 300 422 302 C 470 306 506 310 530 312 L 530 326 C 500 328 466 328 424 326 C 390 326 344 322 306 320 Z',
  legNear:'M 306 304 C 360 304 402 306 422 310 C 470 314 506 316 530 318 L 530 336 C 500 337 466 337 424 336 C 384 336 344 336 306 334 Z',
  footFar:'M 528 312 L 538 294 C 542 288 550 290 550 298 L 546 326 L 528 326 Z',
  footNear:'M 528 318 L 540 300 C 545 294 553 296 552 304 L 548 338 L 528 337 Z',
  armNear:'M 166 312 C 196 318 244 326 288 330 L 306 333 C 312 334 314 340 308 341 L 288 341 C 242 338 194 332 162 326 Z',
});

/** Body outline set for a pose set, or null when none is drawn. */
export function bodyOf(poseId) {
  if (poseId === 'standing-front') return BODY;
  if (poseId === 'standing-back') return BACK_BODY;
  if (poseId === 'lying-side') return LYING_BODY;
  return null;
}
