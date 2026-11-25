// Write docs/3d-poc-report.md: every Requirement 14 value, measured or not, with pass/fail.
// Usage: node scripts/poc-report.mjs [bench.json ...] [--memory-mb N] [--memory-before-mb N]
//        [--owner-note "text" ...] [--out docs/3d-poc-report.md]
// Benchmark JSON comes from /dev/3d-poc.html?bench=60 (see docs/hd520-benchmark.md). Software-rendered
// runs are listed but never count as the HD 520 result. --memory-mb is the owner's Edge Task Manager
// reading (peak during the run minus before the run).
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { runFitCheck } from './lib/fit-check.mjs';
import { FIT_PROFILES, AVATAR_FILE } from './lib/fit-profiles.mjs';
import { readMeshes } from './lib/clearance.mjs';
import { analyseCape } from './lib/cape-checks.mjs';
import { CAPE } from './lib/cape-spec.mjs';
import { classifyBench, ownerMemory, buildRows, overall, pickHd520 } from './lib/poc-report.mjs';

const args = process.argv.slice(2);
let memoryMb = null;
let memoryBeforeMb = null;
let out = 'docs/3d-poc-report.md';
const files = [];
const ownerNotes = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--memory-mb') {
    memoryMb = Number(args[++i]);
    if (!Number.isFinite(memoryMb)) { console.error('--memory-mb needs a number of megabytes, e.g. --memory-mb 120'); process.exit(2); }
  } else if (args[i] === '--memory-before-mb') {
    memoryBeforeMb = Number(args[++i]);
    if (!Number.isFinite(memoryBeforeMb)) { console.error('--memory-before-mb needs a number of megabytes, e.g. --memory-before-mb 58'); process.exit(2); }
  } else if (args[i] === '--owner-note') {
    const note = args[++i];
    if (!note) { console.error('--owner-note needs a text, e.g. --owner-note "typed average 60.5 fps"'); process.exit(2); }
    ownerNotes.push(note);
  } else if (args[i] === '--out') out = args[++i];
  else if (args[i].startsWith('--')) { console.error(`unknown option ${args[i]}`); process.exit(2); }
  else files.push(args[i]);
}

const classified = files.map((f) => {
  let b;
  try {
    b = JSON.parse(readFileSync(f, 'utf8'));
  } catch (err) {
    console.error(`could not read ${f}: ${err.message}`);
    process.exit(2);
  }
  if (b.schema !== 'kiroween-poc-bench/1') console.warn(`warning: ${f} has schema ${b.schema}, expected kiroween-poc-bench/1`);
  return classifyBench(b, basename(f));
});

const fit = await runFitCheck(FIT_PROFILES, AVATAR_FILE);
const assetFiles = [];
for (const file of [AVATAR_FILE, CAPE.file]) {
  const { doc, meshes } = await readMeshes(file);
  assetFiles.push({
    file,
    bytes: statSync(file).size,
    triangles: meshes.reduce((s, m) => s + m.indices.length / 3, 0),
    textures: doc.getRoot().listTextures().length,
  });
}
const cape = await analyseCape();
const memory = ownerMemory(memoryMb, classified, memoryBeforeMb);
const rows = buildRows({ fit, assets: { files: assetFiles }, cape, classified, memory });
const o = overall(rows);
const hd = pickHd520(classified);

const esc = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const lines = [];
lines.push('# 3D proof of concept: Requirement 14 report', '');
lines.push(`Generated ${new Date().toISOString()} by \`node scripts/poc-report.mjs${args.length ? ` ${args.join(' ')}` : ''}\`. Do not edit by hand; re-run the script.`, '');
lines.push(`Known limitations and conventions: [3d-poc-notes.md](3d-poc-notes.md). Owner benchmark steps: [hd520-benchmark.md](hd520-benchmark.md).`, '');
lines.push('## Verdict', '');
if (o.verdict === 'PASS') lines.push('**PASS**: every Requirement 14 value that was measured passes, and the HD 520 performance and memory values are measured.');
else if (o.verdict === 'FAIL') lines.push(`**FAIL**: ${o.failed.map((r) => `${r.req} ${r.item}`).join('; ')}.`);
else lines.push(`**INCOMPLETE**: nothing measured fails, but these target-hardware values are not measured yet: ${o.missing.map((r) => `${r.req} ${r.item}`).join('; ')}.`);
lines.push('');
lines.push(hd
  ? `HD 520 result: ${hd.name} (${hd.label}, ${hd.timestamp}).`
  : 'HD 520 result: **not measured**. No benchmark JSON from the Intel HD Graphics 520 laptop has been supplied, so the HD 520 performance rows below stay "not measured".');
lines.push('');
lines.push('## Benchmark files', '');
if (!classified.length) lines.push('None supplied.');
for (const c of classified) {
  const b = c.bench;
  lines.push(`- \`${c.name}\`: ${c.label}; ${b.timestamp}; ${b.durationS} s after a ${b.warmupS} s warm-up; page verdict ${b.pass ? 'PASS' : 'FAIL'}${c.kind === 'hd520' ? '' : ' (does not count as the HD 520 result)'}.`);
  if (c.software) lines.push('  - **Software rendering — not target hardware.** The browser drew the scene on the CPU, so the frame rates say nothing about the HD 520.');
  const env = b.environment ?? {};
  lines.push(`  - Canvas ${env.canvas?.width ?? '?'} x ${env.canvas?.height ?? '?'} px, devicePixelRatio ${env.devicePixelRatio ?? '?'}, applied pixel ratio ${env.pixelRatio ?? '?'}; vendor ${env.gpu?.vendor ?? 'n/a'} (${env.gpu?.source ?? 'n/a'}).`);
  lines.push(`  - User agent: ${env.userAgent ?? 'n/a'}`);
}
lines.push('');
lines.push('## Requirement 14 values', '');
lines.push('"measured" = read in a browser (device and browser in Source); "measured offline" = computed from the GLB files by Node; "estimated" = from code or unit tests, not timed; "not measured" = no data yet.', '');
lines.push('| Req | Value | Limit | Result | Status | Measured value | Source (device / browser) |');
lines.push('| --- | --- | --- | --- | --- | --- | --- |');
for (const r of rows) lines.push(`| ${esc(r.req)} | ${esc(r.item)} | ${esc(r.limit)} | ${esc(r.result)} | ${esc(r.status)} | ${esc(r.value)} | ${esc(r.source)} |`);
lines.push('');
lines.push('## Fit check (offline, rest pose)', '');
lines.push('| Check | Result | Limit | Detail |', '| --- | --- | --- | --- |');
const status = (c) => (!c.gating ? 'info' : c.pass ? 'PASS' : 'FAIL');
for (const c of fit.avatar.checks) lines.push(`| ${esc(c.label)} | ${status(c)} | ${esc(c.limit)} | ${esc(c.message)} |`);
for (const g of fit.garments) for (const c of g.checks) lines.push(`| ${esc(`${g.id}: ${c.label}`)} | ${status(c)} | ${esc(c.limit)} | ${esc(c.message)} |`);
lines.push('', `Fit check overall: ${fit.pass ? 'PASS' : 'FAIL'}.`, '');
lines.push('## Asset files', '');
lines.push('| File | Bytes | Triangles | Textures |', '| --- | --- | --- | --- |');
for (const f of assetFiles) lines.push(`| \`${f.file}\` | ${f.bytes.toLocaleString('en-GB')} | ${f.triangles.toLocaleString('en-GB')} | ${f.textures} |`);
lines.push('');
if (ownerNotes.length) {
  lines.push('## Owner-reported figures and notes', '');
  lines.push('Supplied with `--owner-note`. The benchmark JSON stays the measured source for the table above.', '');
  for (const n of ownerNotes) lines.push(`- ${n}`);
  lines.push('');
}
lines.push('## Notes', '');
lines.push('- Draw calls, triangles per frame, textures and lights do not depend on the GPU, so a software-rendered run is accepted as a measurement of those counts. Frame rates are not.');
lines.push('- The per-frame triangle count includes the 48-triangle floor disc; the GLB count does not.');
lines.push('- Peak page memory increase (14.11) is read by the owner in Edge Task Manager (Shift+Esc); the JS heap is only part of it.');
lines.push('- Headless runs are not proof of laptop performance (tasks.md, Notes).');
lines.push('');
writeFileSync(out, lines.join('\n'));
console.log(`wrote ${out}: ${o.verdict}${hd ? '' : ' (HD 520 not measured)'}`);
