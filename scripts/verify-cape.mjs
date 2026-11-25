// Report the PoC cape's fit and budget numbers.  Usage: node scripts/verify-cape.mjs
// Exits with code 1 if any limit from scripts/lib/cape-spec.mjs fails.
import { analyseCape } from './lib/cape-checks.mjs';
import { LIMITS } from './lib/cape-spec.mjs';

const r = await analyseCape();
const mm = (m) => `${(m * 1000).toFixed(1)} mm`;
const v = (a) => a.map((x) => x.toFixed(3)).join(', ');

console.log(`file: ${r.file} (${r.bytes} bytes)`);
for (const p of r.primitives) {
  console.log(`  ${p.node} [${p.part}] material=${p.material}: ${p.triangles} tris, ${p.vertices} verts, weights ${p.skin.ok ? 'ok' : `${p.skin.bad} bad`}`);
}
console.log(`triangles: ${r.triangles}; materials: ${r.materials.join(', ')}; textures: ${r.textures}`);
console.log(`bbox: [${v(r.bbox.min)}] .. [${v(r.bbox.max)}]`);
console.log(`size: width ${mm(r.size[0])}, height ${mm(r.size[1])}, depth ${mm(r.size[2])}`);
console.log(`hem: lowest y ${mm(r.hemMinY)}, bottom band max y ${mm(r.hemMaxY)}`);
console.log(`edge thickness (lining to outer shell): min ${mm(r.edgeThickness.min)}, max ${mm(r.edgeThickness.max)}`);
const c = r.clearance;
console.log(`clearance over ${c.checkedVertices} vertices: min ${mm(c.minAll)}, min outside contact region (y < ${c.contactRegion.minY}) ${mm(c.minOutsideContact)} at [${v(c.worstOutsideAt)}], max penetration ${mm(c.maxPenetration)}`);
console.log(`joints: ${r.joints.cape.length} (same order as avatar: ${r.joints.sameOrder}; missing from avatar: ${r.joints.missingFromAvatar.join(', ') || 'none'})`);

const fails = [];
if (r.triangles >= LIMITS.maxTriangles) fails.push('triangle budget');
if (r.bytes > LIMITS.maxBytes) fails.push('file size');
if (r.hemMinY < LIMITS.hemMin || r.hemMinY > LIMITS.hemMax) fails.push('hem height');
if (r.edgeThickness.min < LIMITS.minEdgeThickness) fails.push('edge thickness');
if (c.minOutsideContact < LIMITS.minClearance) fails.push('clearance outside contact region');
if (c.maxPenetration > LIMITS.maxPenetration) fails.push('penetration');
if (r.joints.missingFromAvatar.length || !r.joints.cape.length) fails.push('joint names');
if (!r.weightsValid) fails.push('skin weights');
if (r.meshExtents.some((m) => m.extent.some((e) => e < LIMITS.minExtent))) fails.push('flat mesh');
console.log(fails.length ? `FAIL: ${fails.join(', ')}` : 'all cape checks pass');
process.exit(fails.length ? 1 : 0);
