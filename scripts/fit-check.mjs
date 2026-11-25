// Offline fit checker: garment GLBs vs public/assets/models/avatar.glb in rest pose.
// Usage: node scripts/fit-check.mjs [--json] [profileId ...]
// Profiles live in scripts/lib/fit-profiles.mjs. Exits with code 1 if any gating check fails.
import { runFitCheck } from './lib/fit-check.mjs';
import { FIT_PROFILES, AVATAR_FILE } from './lib/fit-profiles.mjs';

const args = process.argv.slice(2);
const json = args.includes('--json');
const ids = args.filter((a) => !a.startsWith('--'));
const unknown = ids.filter((id) => !FIT_PROFILES.some((p) => p.id === id));
if (unknown.length) {
  console.error(`unknown fit profile: ${unknown.join(', ')} (known: ${FIT_PROFILES.map((p) => p.id).join(', ')})`);
  process.exit(2);
}
const profiles = ids.length ? FIT_PROFILES.filter((p) => ids.includes(p.id)) : FIT_PROFILES;
const r = await runFitCheck(profiles, AVATAR_FILE);

if (json) {
  console.log(JSON.stringify(r, null, 2));
} else {
  const status = (c) => (!c.gating ? 'info' : c.pass ? 'PASS' : 'FAIL');
  const table = (title, checks) => {
    console.log(`\n${title}`);
    const rows = checks.map((c) => [status(c), c.label, c.limit, c.message]);
    const w = [0, 1, 2].map((i) => Math.max(...rows.map((row) => row[i].length)));
    for (const row of rows) console.log(`  ${row.slice(0, 3).map((x, i) => x.padEnd(w[i])).join('  ')}  ${row[3]}`);
  };
  table(`Avatar ${r.avatar.stats.file}`, r.avatar.checks);
  for (const g of r.garments) {
    table(`Garment ${g.id} (${g.file}), rule ${g.rule}, ${g.measurements.vertices} vertices, ${g.measurements.triangles} triangles`, g.checks);
  }
  console.log(`\n${r.pass ? 'fit check: all checks pass' : 'fit check: FAIL'}`);
}
process.exit(r.pass ? 0 : 1);
