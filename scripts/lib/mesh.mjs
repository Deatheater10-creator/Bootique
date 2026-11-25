// Pure geometry helpers for offline glTF generation (no I/O, no dependencies).
// Units are metres. Vectors are plain [x, y, z] arrays.

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const length = (a) => Math.hypot(a[0], a[1], a[2]);
export const normalize = (a) => {
  const l = length(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

export function smoothstep(e0, e1, x) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * Sample a keyed profile with cubic Hermite interpolation (Catmull-Rom style
 * tangents on non-uniform keys). keys: [[t, v1, v2, ...], ...] sorted by t.
 * Returns [v1, v2, ...] at t (clamped to the key range).
 */
export function sampleProfile(keys, t) {
  const n = keys.length;
  if (t <= keys[0][0]) return keys[0].slice(1);
  if (t >= keys[n - 1][0]) return keys[n - 1].slice(1);
  let i = 0;
  while (i < n - 2 && t > keys[i + 1][0]) i++;
  const k0 = keys[i];
  const k1 = keys[i + 1];
  const h = k1[0] - k0[0];
  const u = (t - k0[0]) / h;
  const tangent = (j, c) => {
    const a = keys[Math.max(0, j - 1)];
    const b = keys[Math.min(n - 1, j + 1)];
    return (b[c] - a[c]) / (b[0] - a[0]);
  };
  const h00 = 2 * u ** 3 - 3 * u ** 2 + 1;
  const h10 = u ** 3 - 2 * u ** 2 + u;
  const h01 = -2 * u ** 3 + 3 * u ** 2;
  const h11 = u ** 3 - u ** 2;
  const out = [];
  for (let c = 1; c < k0.length; c++) {
    out.push(h00 * k0[c] + h10 * h * tangent(i, c) + h01 * k1[c] + h11 * h * tangent(i + 1, c));
  }
  return out;
}

/**
 * Weights along a bone chain. joints: [j0, j1, ...]; bounds: [[boundary, halfWidth], ...]
 * with bounds[k] between joints[k] and joints[k+1]. Smoothstep blend across each boundary.
 * Returns [[jointIndex, weight], ...].
 */
export function chainWeights(s, joints, bounds) {
  const f = [1, ...bounds.map(([b, w]) => smoothstep(b - w, b + w, s)), 0];
  return joints.map((j, k) => [j, f[k] * (1 - f[k + 1])]).filter(([, w]) => w > 1e-4);
}

/** Linear mix of two weight lists: (1 - k) * a + k * b. */
export function mixWeights(a, b, k) {
  const m = new Map();
  for (const [j, w] of a) m.set(j, (m.get(j) || 0) + w * (1 - k));
  for (const [j, w] of b) m.set(j, (m.get(j) || 0) + w * k);
  return [...m].filter(([, w]) => w > 1e-4);
}

const spow = (x, p) => Math.sign(x) * Math.abs(x) ** p;

/**
 * Loft a closed tube through cross-section rings, with optional domed end caps.
 * ring: { c: [x,y,z], u: unit, v: unit, a: radius along u, b: radius along v, n?: superellipse exponent, s: chain parameter }
 * cap: { depth: metres the dome extends beyond the end ring, steps: dome ring count }
 * weightFn(pos, s) -> [[joint, weight], ...]
 */
export function loft({ rings, segments: S, capStart = { depth: 0, steps: 1 }, capEnd = { depth: 0, steps: 1 }, weightFn }) {
  const last = rings.length - 1;
  const axisAt = (i) => normalize(sub(rings[Math.min(i + 1, last)].c, rings[Math.max(i - 1, 0)].c));
  const domeRings = (ring, dir, cap) => {
    const out = [];
    for (let k = 1; k < cap.steps; k++) {
      const phi = (k / cap.steps) * (Math.PI / 2);
      out.push({ ...ring, c: add(ring.c, scale(dir, cap.depth * Math.sin(phi))), a: ring.a * Math.cos(phi), b: ring.b * Math.cos(phi) });
    }
    return out;
  };
  const startDir = scale(axisAt(0), -1);
  const endDir = axisAt(last);
  const all = [...domeRings(rings[0], startDir, capStart).reverse(), ...rings, ...domeRings(rings[last], endDir, capEnd)];

  const positions = [];
  const skin = [];
  for (const r of all) {
    const p = 2 / (r.n || 2);
    for (let j = 0; j < S; j++) {
      const th = (2 * Math.PI * j) / S;
      const pos = add(r.c, add(scale(r.u, r.a * spow(Math.cos(th), p)), scale(r.v, r.b * spow(Math.sin(th), p))));
      positions.push(pos);
      skin.push(weightFn(pos, r.s));
    }
  }
  const startPole = add(rings[0].c, scale(startDir, capStart.depth));
  const endPole = add(rings[last].c, scale(endDir, capEnd.depth));
  const iStart = positions.length;
  positions.push(startPole);
  skin.push(weightFn(startPole, rings[0].s));
  const iEnd = positions.length;
  positions.push(endPole);
  skin.push(weightFn(endPole, rings[last].s));

  const tris = [];
  const R = all.length;
  for (let i = 0; i < R - 1; i++) {
    for (let j = 0; j < S; j++) {
      const a = i * S + j;
      const b = i * S + ((j + 1) % S);
      const c = (i + 1) * S + ((j + 1) % S);
      const d = (i + 1) * S + j;
      tris.push([a, b, c], [a, c, d]);
    }
  }
  const lastRing = (R - 1) * S;
  for (let j = 0; j < S; j++) {
    tris.push([iStart, (j + 1) % S, j]);
    tris.push([iEnd, lastRing + j, lastRing + ((j + 1) % S)]);
  }

  // Make the winding counter-clockwise seen from outside (positive signed volume).
  let vol = 0;
  for (const [a, b, c] of tris) vol += dot(positions[a], cross(positions[b], positions[c]));
  if (vol < 0) for (const t of tris) [t[1], t[2]] = [t[2], t[1]];

  return { positions, tris, skin };
}

/** Area-weighted smooth vertex normals. */
export function computeNormals(positions, tris) {
  const acc = positions.map(() => [0, 0, 0]);
  for (const [a, b, c] of tris) {
    const n = cross(sub(positions[b], positions[a]), sub(positions[c], positions[a]));
    for (const i of [a, b, c]) {
      acc[i][0] += n[0];
      acc[i][1] += n[1];
      acc[i][2] += n[2];
    }
  }
  return acc.map(normalize);
}

/** Keep the 4 largest influences per vertex and normalise them to sum 1. */
export function packSkin(skin) {
  const joints = new Uint16Array(skin.length * 4);
  const weights = new Float32Array(skin.length * 4);
  skin.forEach((list, i) => {
    const top = [...list].sort((x, y) => y[1] - x[1]).slice(0, 4);
    const sum = top.reduce((s, [, w]) => s + w, 0);
    top.forEach(([j, w], k) => {
      joints[i * 4 + k] = j;
      weights[i * 4 + k] = w / sum;
    });
  });
  return { joints, weights };
}

/** Flatten a mesh into typed arrays ready for a glTF primitive. */
export function toBuffers({ positions, tris, skin }) {
  const normals = computeNormals(positions, tris);
  const { joints, weights } = packSkin(skin);
  return {
    position: new Float32Array(positions.flat()),
    normal: new Float32Array(normals.flat()),
    indices: new Uint16Array(tris.flat()),
    joints,
    weights,
    triangleCount: tris.length,
  };
}
