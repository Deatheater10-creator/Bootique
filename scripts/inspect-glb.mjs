// Read back a GLB and print its stats.  Usage: node scripts/inspect-glb.mjs <file.glb> [--primitives]
// Per-primitive lines (material, triangles) print for multi-primitive meshes, or always with --primitives.
// Exits with code 1 if a skin sanity check fails.
import { statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';

const file = process.argv[2];
if (!file) {
  console.error('usage: node scripts/inspect-glb.mjs <file.glb>');
  process.exit(2);
}
const doc = await new NodeIO().read(file);
const root = doc.getRoot();
const problems = [];

console.log(`file: ${file} (${statSync(file).size} bytes)`);

let total = 0;
for (const node of root.listNodes()) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  let tris = 0;
  const box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  const primLines = [];
  for (const [p, prim] of mesh.listPrimitives().entries()) {
    const idx = prim.getIndices();
    const pos = prim.getAttribute('POSITION');
    const primTris = (idx ? idx.getCount() : pos.getCount()) / 3;
    tris += primTris;
    const pe = prim.getExtras();
    primLines.push(`    primitive ${p}: material=${prim.getMaterial()?.getName() ?? 'none'}, ${primTris} tris, ${pos.getCount()} verts${Object.keys(pe).length ? `, extras ${JSON.stringify(pe)}` : ''}`);
    for (let i = 0; i < 3; i++) {
      box.min[i] = Math.min(box.min[i], pos.getMin([])[i]);
      box.max[i] = Math.max(box.max[i], pos.getMax([])[i]);
    }
    const j = prim.getAttribute('JOINTS_0');
    const w = prim.getAttribute('WEIGHTS_0');
    const skin = node.getSkin();
    if (j && w && skin) {
      const n = skin.listJoints().length;
      const jv = [];
      const wv = [];
      for (let i = 0; i < w.getCount(); i++) {
        j.getElement(i, jv);
        w.getElement(i, wv);
        const sum = wv.reduce((a, b) => a + b, 0);
        if (Math.abs(sum - 1) > 1e-3) problems.push(`${node.getName()} vertex ${i}: weight sum ${sum}`);
        jv.forEach((ji, k) => {
          if (ji >= n || (wv[k] > 0 && ji < 0)) problems.push(`${node.getName()} vertex ${i}: joint index ${ji} >= ${n}`);
        });
      }
    }
  }
  total += tris;
  const f = (v) => v.map((x) => x.toFixed(3)).join(', ');
  console.log(`  mesh node ${node.getName()} (extras ${JSON.stringify(node.getExtras())}): ${tris} tris, bbox [${f(box.min)}] .. [${f(box.max)}]`);
  if (primLines.length > 1 || process.argv.includes('--primitives')) primLines.forEach((l) => console.log(l));
}
console.log(`total triangles: ${total}`);

for (const skin of root.listSkins()) {
  const names = skin.listJoints().map((n) => n.getName());
  console.log(`skin ${skin.getName()}: ${names.length} joints, skeleton=${skin.getSkeleton()?.getName()}`);
  console.log(`  joints: ${names.join(', ')}`);
  const missing = ['head', 'spine', 'handL', 'handR'].filter((n) => !names.includes(n));
  console.log(`  required joints missing: ${missing.length ? missing.join(', ') : 'none'}`);
}

console.log(`animations: [${root.listAnimations().map((a) => a.getName()).join(', ')}]`);
console.log(`materials: ${root.listMaterials().length} (${root.listMaterials().map((m) => `${m.getName()} base=${m.getBaseColorFactor().map((x) => x.toFixed(3))} rough=${m.getRoughnessFactor()} metal=${m.getMetallicFactor()}`).join('; ')})`);
console.log(`textures: ${root.listTextures().length}`);

const allNames = root.listNodes().map((n) => n.getName());
const dupes = allNames.filter((n, i) => allNames.indexOf(n) !== i);
console.log(`nodes: ${allNames.length}, duplicate names: ${dupes.length ? dupes.join(', ') : 'none'}`);

if (problems.length) {
  console.log(`SKIN PROBLEMS (${problems.length}):`);
  problems.slice(0, 20).forEach((p) => console.log(`  ${p}`));
  process.exit(1);
}
console.log('skin check: all weight sums ~1, all joint indices in range');
