// Distance queries against triangle meshes for offline garment fitting and checks.
// No dependencies beyond @gltf-transform/core (for reading GLBs). Units are metres.
//
// buildField(meshes) indexes triangles in a uniform grid and answers:
//   closest(p)  -> { d, cp, n }  unsigned distance, closest point, face normal there
//   signed(p)   -> { d, cp, n, inside }  d < 0 inside any closed mesh (ray parity per mesh)
// For a point outside the union of closed meshes the nearest surface point is on the
// union boundary, so outside distances are exact. Inside depths are a lower bound when
// meshes overlap (the nearest surface may be an overlapped inner wall).
import { NodeIO } from '@gltf-transform/core';

/** Read all mesh primitives of a GLB: [{ node, mesh, prim, index, material, extras, positions, indices }]. */
export async function readMeshes(file) {
  const doc = await new NodeIO().read(file);
  const out = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    mesh.listPrimitives().forEach((prim, index) => {
      const pos = prim.getAttribute('POSITION');
      const idx = prim.getIndices();
      const positions = pos.getArray();
      const indices = idx ? idx.getArray() : Uint32Array.from({ length: pos.getCount() }, (_, i) => i);
      out.push({
        node: node.getName(),
        mesh: mesh.getName(),
        prim,
        index,
        material: prim.getMaterial()?.getName() ?? null,
        extras: { ...node.getExtras() },
        primExtras: { ...prim.getExtras() },
        skin: node.getSkin(),
        positions,
        indices,
      });
    });
  }
  return { doc, meshes: out };
}

function closestOnTriangle(p, t, o) {
  // Ericson, Real-Time Collision Detection 5.1.5. t: Float64Array, o: offset of the triangle.
  const ax = t[o], ay = t[o + 1], az = t[o + 2];
  const bx = t[o + 3], by = t[o + 4], bz = t[o + 5];
  const cx = t[o + 6], cy = t[o + 7], cz = t[o + 8];
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const acx = cx - ax, acy = cy - ay, acz = cz - az;
  const apx = p[0] - ax, apy = p[1] - ay, apz = p[2] - az;
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) return [ax, ay, az];
  const bpx = p[0] - bx, bpy = p[1] - by, bpz = p[2] - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return [bx, by, bz];
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return [ax + v * abx, ay + v * aby, az + v * abz];
  }
  const cpx = p[0] - cx, cpy = p[1] - cy, cpz = p[2] - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return [cx, cy, cz];
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return [ax + w * acx, ay + w * acy, az + w * acz];
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return [bx + w * (cx - bx), by + w * (cy - by), bz + w * (cz - bz)];
  }
  const denom = 1 / (va + vb + vc);
  const v = vb * denom;
  const w = vc * denom;
  return [ax + abx * v + acx * w, ay + aby * v + acy * w, az + abz * v + acz * w];
}

// Fixed, slightly skewed ray direction so rays rarely graze edges or vertices exactly.
const RAY = (() => {
  const d = [0.5773, 0.5871, 0.5679];
  const l = Math.hypot(...d);
  return d.map((x) => x / l);
})();

function rayHits(p, t, o) {
  // Moller-Trumbore, counts hits with t > 0.
  const e1x = t[o + 3] - t[o], e1y = t[o + 4] - t[o + 1], e1z = t[o + 5] - t[o + 2];
  const e2x = t[o + 6] - t[o], e2y = t[o + 7] - t[o + 1], e2z = t[o + 8] - t[o + 2];
  const px = RAY[1] * e2z - RAY[2] * e2y;
  const py = RAY[2] * e2x - RAY[0] * e2z;
  const pz = RAY[0] * e2y - RAY[1] * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-14) return false;
  const inv = 1 / det;
  const sx = p[0] - t[o], sy = p[1] - t[o + 1], sz = p[2] - t[o + 2];
  const u = (sx * px + sy * py + sz * pz) * inv;
  if (u < 0 || u > 1) return false;
  const qx = sy * e1z - sz * e1y;
  const qy = sz * e1x - sx * e1z;
  const qz = sx * e1y - sy * e1x;
  const v = (RAY[0] * qx + RAY[1] * qy + RAY[2] * qz) * inv;
  if (v < 0 || u + v > 1) return false;
  return (e2x * qx + e2y * qy + e2z * qz) * inv > 0;
}

/**
 * meshes: [{ positions: Float32Array (xyz), indices: Uint*Array }]. Each mesh is treated as a
 * closed surface for the inside test. cell: grid cell size in metres.
 */
export function buildField(meshes, cell = 0.04) {
  let count = 0;
  for (const m of meshes) count += m.indices.length / 3;
  const tris = new Float64Array(count * 9);
  const normals = new Float64Array(count * 3);
  const ranges = [];
  let k = 0;
  for (const m of meshes) {
    const start = k;
    const box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    for (let i = 0; i < m.indices.length; i += 3, k++) {
      for (let c = 0; c < 3; c++) {
        const v = m.indices[i + c] * 3;
        for (let a = 0; a < 3; a++) {
          const x = m.positions[v + a];
          tris[k * 9 + c * 3 + a] = x;
          if (x < box.min[a]) box.min[a] = x;
          if (x > box.max[a]) box.max[a] = x;
        }
      }
      const o = k * 9;
      const ux = tris[o + 3] - tris[o], uy = tris[o + 4] - tris[o + 1], uz = tris[o + 5] - tris[o + 2];
      const vx = tris[o + 6] - tris[o], vy = tris[o + 7] - tris[o + 1], vz = tris[o + 8] - tris[o + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      normals[k * 3] = nx / l;
      normals[k * 3 + 1] = ny / l;
      normals[k * 3 + 2] = nz / l;
    }
    ranges.push({ start, end: k, box });
  }

  const grid = new Map();
  const key = (x, y, z) => `${x},${y},${z}`;
  const cellOf = (v) => Math.floor(v / cell);
  for (let t = 0; t < count; t++) {
    const o = t * 9;
    const lo = [0, 1, 2].map((a) => cellOf(Math.min(tris[o + a], tris[o + 3 + a], tris[o + 6 + a])));
    const hi = [0, 1, 2].map((a) => cellOf(Math.max(tris[o + a], tris[o + 3 + a], tris[o + 6 + a])));
    for (let x = lo[0]; x <= hi[0]; x++)
      for (let y = lo[1]; y <= hi[1]; y++)
        for (let z = lo[2]; z <= hi[2]; z++) {
          const kk = key(x, y, z);
          let list = grid.get(kk);
          if (!list) grid.set(kk, (list = []));
          list.push(t);
        }
  }

  const stamp = new Uint32Array(count);
  let epoch = 0;

  /** Unsigned closest point within maxR (Infinity distance when nothing is that close). */
  function closest(p, maxR = 0.4) {
    epoch++;
    const c = p.map(cellOf);
    let best = Infinity;
    let bestCp = null;
    let bestT = -1;
    const rMax = Math.ceil(maxR / cell);
    for (let r = 0; r <= rMax; r++) {
      for (let x = c[0] - r; x <= c[0] + r; x++)
        for (let y = c[1] - r; y <= c[1] + r; y++)
          for (let z = c[2] - r; z <= c[2] + r; z++) {
            if (Math.max(Math.abs(x - c[0]), Math.abs(y - c[1]), Math.abs(z - c[2])) !== r) continue;
            const list = grid.get(key(x, y, z));
            if (!list) continue;
            for (const t of list) {
              if (stamp[t] === epoch) continue;
              stamp[t] = epoch;
              const q = closestOnTriangle(p, tris, t * 9);
              const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
              if (d < best) {
                best = d;
                bestCp = q;
                bestT = t;
              }
            }
          }
      // Every triangle outside the cube of radius r is further than r * cell.
      if (best <= r * cell) break;
    }
    if (bestT < 0) return { d: Infinity, cp: null, n: null, tri: -1 };
    return { d: best, cp: bestCp, n: [normals[bestT * 3], normals[bestT * 3 + 1], normals[bestT * 3 + 2]], tri: bestT };
  }

  function insideMesh(p, range) {
    const { box } = range;
    for (let a = 0; a < 3; a++) if (p[a] < box.min[a] || p[a] > box.max[a]) return false;
    let hits = 0;
    for (let t = range.start; t < range.end; t++) if (rayHits(p, tris, t * 9)) hits++;
    return hits % 2 === 1;
  }

  /** Signed distance: negative inside any of the closed meshes. */
  function signed(p, maxR = 0.4) {
    const q = closest(p, maxR);
    const inside = ranges.some((r) => insideMesh(p, r));
    return { ...q, inside, d: inside ? -q.d : q.d };
  }

  return { closest, signed, triangleCount: count };
}
