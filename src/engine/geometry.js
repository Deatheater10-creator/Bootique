/**
 * KIROWEEN — Geometry helpers
 *
 * Pure functions over absolute SVG path strings (M L H V C Q A Z).
 * No DOM access. Unsupported commands make `pathBounds` return null and
 * `flatten` return [].
 */

const CACHE_MAX = 500;
const cache = new Map();

const ARG_COUNT = { M: 2, L: 2, H: 1, V: 1, C: 6, Q: 4, A: 7, Z: 0 };
const NUM = /[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/y;

/** Tokenise into [{cmd, args}] or null when a command is unsupported. */
function parse(d) {
  if (typeof d !== 'string') return null;
  const out = [];
  let i = 0, cmd = '';
  const n = d.length;
  const skip = () => { while (i < n && /[\s,]/.test(d[i])) i++; };
  const readNum = () => { skip(); NUM.lastIndex = i; const m = NUM.exec(d); if (!m) return null; i = NUM.lastIndex; return parseFloat(m[0]); };
  // Arc flags may be written without separators ("011").
  const readFlag = () => { skip(); if (d[i] === '0' || d[i] === '1') return +d[i++]; return null; };
  while (true) {
    skip();
    if (i >= n) break;
    const ch = d[i];
    if (/[A-Za-z]/.test(ch)) {
      const up = ch.toUpperCase();
      if (ch !== up || !(up in ARG_COUNT)) return null;
      cmd = up; i++;
      if (cmd === 'Z') { out.push({ cmd, args: [] }); continue; }
    } else if (!cmd || cmd === 'Z') return null;
    const args = [];
    for (let k = 0; k < ARG_COUNT[cmd]; k++) {
      const v = cmd === 'A' && (k === 3 || k === 4) ? readFlag() : readNum();
      if (v === null) return null;
      args.push(v);
    }
    out.push({ cmd, args });
    if (cmd === 'M') cmd = 'L'; // implicit lineto after moveto
  }
  return out;
}

function arcPoints(x1, y1, rx, ry, phiDeg, fa, fs, x2, y2, tol) {
  if (x1 === x2 && y1 === y2) return [];
  rx = Math.abs(rx); ry = Math.abs(ry);
  if (rx === 0 || ry === 0) return [[x2, y2]];
  const phi = (phiDeg * Math.PI) / 180, cp = Math.cos(phi), sp = Math.sin(phi);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const x1p = cp * dx + sp * dy, y1p = -sp * dx + cp * dy;
  const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lam > 1) { const s = Math.sqrt(lam); rx *= s; ry *= s; }
  const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
  const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
  let co = den === 0 ? 0 : Math.sqrt(Math.max(0, num / den));
  if (fa === fs) co = -co;
  const cxp = (co * rx * y1p) / ry, cyp = (-co * ry * x1p) / rx;
  const cx = cp * cxp - sp * cyp + (x1 + x2) / 2;
  const cy = sp * cxp + cp * cyp + (y1 + y2) / 2;
  const ang = (ux, uy, vx, vy) => {
    const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    return a;
  };
  const th1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dth = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
  if (!fs && dth > 0) dth -= 2 * Math.PI;
  else if (fs && dth < 0) dth += 2 * Math.PI;
  const r = Math.max(rx, ry);
  const step = Math.acos(Math.max(0, 1 - tol / r)) * 2 || 0.1;
  const steps = Math.max(2, Math.ceil(Math.abs(dth) / Math.min(step, 0.5)));
  const pts = [];
  for (let k = 1; k <= steps; k++) {
    const t = th1 + (dth * k) / steps;
    const ex = rx * Math.cos(t), ey = ry * Math.sin(t);
    pts.push([cp * ex - sp * ey + cx, sp * ex + cp * ey + cy]);
  }
  pts[pts.length - 1] = [x2, y2];
  return pts;
}

function bezierSteps(pts, tol) {
  // Control polygon length bounds curve length; segment count from flatness.
  let len = 0;
  for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
  return Math.max(4, Math.min(64, Math.ceil(Math.sqrt(len / Math.max(tol, 0.01)) * 1.5)));
}

function build(d, tol) {
  const cmds = parse(d);
  if (!cmds) return null;
  const contours = [];
  let cur = null, x = 0, y = 0, sx = 0, sy = 0;
  const push = (px, py) => { if (!cur) { cur = [[x, y]]; contours.push(cur); } cur.push([px, py]); x = px; y = py; };
  for (const { cmd, args: a } of cmds) {
    switch (cmd) {
      case 'M': x = sx = a[0]; y = sy = a[1]; cur = [[x, y]]; contours.push(cur); break;
      case 'L': push(a[0], a[1]); break;
      case 'H': push(a[0], y); break;
      case 'V': push(x, a[0]); break;
      case 'C': {
        const p = [[x, y], [a[0], a[1]], [a[2], a[3]], [a[4], a[5]]];
        const n = bezierSteps(p, tol);
        for (let k = 1; k <= n; k++) {
          const t = k / n, u = 1 - t;
          push(u * u * u * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t * t * t * p[3][0],
               u * u * u * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t * t * t * p[3][1]);
        }
        break;
      }
      case 'Q': {
        const p = [[x, y], [a[0], a[1]], [a[2], a[3]]];
        const n = bezierSteps(p, tol);
        for (let k = 1; k <= n; k++) {
          const t = k / n, u = 1 - t;
          push(u * u * p[0][0] + 2 * u * t * p[1][0] + t * t * p[2][0],
               u * u * p[0][1] + 2 * u * t * p[1][1] + t * t * p[2][1]);
        }
        break;
      }
      case 'A': {
        const pts = arcPoints(x, y, a[0], a[1], a[2], a[3], a[4], a[5], a[6], tol);
        if (!pts.length) break;
        for (const [px, py] of pts) push(px, py);
        break;
      }
      case 'Z': x = sx; y = sy; cur = null; break;
    }
  }
  return contours.filter(c => c.length > 1);
}

function cached(d, tol) {
  const key = `${tol}|${d}`;
  if (cache.has(key)) return cache.get(key);
  const v = build(d, tol);
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
  cache.set(key, v);
  return v;
}

/** Flatten a path into contours of [x, y] points. [] when unsupported. */
export function flatten(d, tolerance = 0.5) {
  return cached(d, tolerance) || [];
}

/** @returns {{minX:number,minY:number,maxX:number,maxY:number}|null} */
export function pathBounds(d) {
  const contours = cached(d, 0.5);
  if (!contours || !contours.length) return null;
  return contoursBounds(contours);
}

function contoursBounds(contours) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of contours) for (const [px, py] of c) {
    if (px < minX) minX = px; if (px > maxX) maxX = px;
    if (py < minY) minY = py; if (py > maxY) maxY = py;
  }
  return minX === Infinity ? null : { minX, minY, maxX, maxY };
}

export function unionBounds(list) {
  let out = null;
  for (const b of list || []) {
    if (!b) continue;
    out = out
      ? { minX: Math.min(out.minX, b.minX), minY: Math.min(out.minY, b.minY), maxX: Math.max(out.maxX, b.maxX), maxY: Math.max(out.maxY, b.maxY) }
      : { ...b };
  }
  return out;
}

const mul = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];

/** Layer transform object -> [a,b,c,d,e,f]. Order matches the renderer's
 *  transformAttr: translate(x y) rotate(r) scale(s) translate(dx dy). */
export function matrixOf(t) {
  if (!t) return [1, 0, 0, 1, 0, 0];
  const r = ((t.rotate || 0) * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const sc = t.scale ?? 1;
  let m = [1, 0, 0, 1, t.x || 0, t.y || 0];
  m = mul(m, [c, s, -s, c, 0, 0]);
  m = mul(m, [sc, 0, 0, sc, 0, 0]);
  return mul(m, [1, 0, 0, 1, t.dx || 0, t.dy || 0]);
}

export const applyMatrix = (m, [x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

export function invertMatrix(m) {
  const det = m[0] * m[3] - m[1] * m[2];
  if (!det || !Number.isFinite(det)) return null;
  return [
    m[3] / det, -m[1] / det, -m[2] / det, m[0] / det,
    (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det,
  ];
}

/** Nonzero winding rule (SVG default fill-rule). Contours are implicitly closed. */
export function pointInContours(contours, x, y) {
  let wn = 0;
  for (const c of contours) {
    for (let i = 0; i < c.length; i++) {
      const [x0, y0] = c[i], [x1, y1] = c[(i + 1) % c.length];
      const cross = (x1 - x0) * (y - y0) - (x - x0) * (y1 - y0);
      if (y0 <= y) { if (y1 > y && cross > 0) wn++; }
      else if (y1 <= y && cross < 0) wn--;
    }
  }
  return wn !== 0;
}

function segDist(px, py, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - x0) * dx + (py - y0) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy));
}

/** 0 when inside, else the shortest distance to an edge. */
export function distanceToContours(contours, x, y) {
  if (!contours.length) return Infinity;
  if (pointInContours(contours, x, y)) return 0;
  let best = Infinity;
  for (const c of contours) for (let i = 0; i < c.length; i++) {
    const [x0, y0] = c[i], [x1, y1] = c[(i + 1) % c.length];
    const dd = segDist(x, y, x0, y0, x1, y1);
    if (dd < best) best = dd;
  }
  return best;
}

/** Horizontal span {min,max} of the shape at height y, or null. */
export function scanExtent(contours, y) {
  let min = Infinity, max = -Infinity;
  for (const c of contours) for (let i = 0; i < c.length; i++) {
    const [x0, y0] = c[i], [x1, y1] = c[(i + 1) % c.length];
    if ((y0 <= y && y1 >= y) || (y1 <= y && y0 >= y)) {
      const x = y0 === y1 ? null : x0 + ((y - y0) / (y1 - y0)) * (x1 - x0);
      for (const v of x === null ? [x0, x1] : [x]) { if (v < min) min = v; if (v > max) max = v; }
    }
  }
  return min === Infinity ? null : { min, max };
}

export const mirrorContours = (contours, axisX = 200) =>
  contours.map(c => c.map(([px, py]) => [2 * axisX - px, py]));
