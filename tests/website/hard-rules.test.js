// Static checks for the website spec's hard rules (task 14.3).
// Reads source files only; nothing is imported or run, so this finishes in well under a second.
// Covers: Req 1.1 (copy through t()), 8.2 (forge calls only in src/ai/), 11.1 (video preload),
// 11.4 (three only through src/scenes/loading.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SRC = join(ROOT, 'src');

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (name.endsWith('.js')) out.push(p);
  }
  return out;
}
const rel = (p) => relative(ROOT, p).split(sep).join('/');
const read = (p) => readFileSync(p, 'utf8');
const ALL = walk(SRC).map((p) => ({ path: rel(p), text: read(p) }));

// Strip block comments and whole-line / trailing `//` comments (not `://` in URLs).
function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\w])\/\/.*$/gm, '$1');
}

// ── Legacy classification ────────────────────────────────────
// src/engine/* and src/data/* are the old 2D renderer and outfit catalogue.
// src/pages/create.js and src/pages/wardrobe.js are old pages: src/main.js routes the
// directory versions (create/index.js, wardrobe/index.js) instead (checked below).
// src/pages/discover.js and about.js are still routed but belong to the old design.
const LEGACY_ENGINE = (p) => p.startsWith('src/engine/') || p.startsWith('src/data/');
const UNROUTED_LEGACY_PAGES = ['src/pages/create.js', 'src/pages/wardrobe.js'];
const LEGACY_PAGES = [...UNROUTED_LEGACY_PAGES, 'src/pages/discover.js', 'src/pages/about.js'];

test('exclusion list matches src/main.js routes', () => {
  const main = read(join(SRC, 'main.js'));
  const imports = [...main.matchAll(/from\s+'(\.\/pages\/[^']+)'/g)].map((m) => m[1]);
  for (const legacy of UNROUTED_LEGACY_PAGES) {
    const asImport = './' + legacy.slice('src/'.length);
    assert.ok(!imports.includes(asImport), `${legacy} is routed, so it is not unrouted legacy`);
  }
  assert.ok(imports.includes('./pages/create/index.js'));
  assert.ok(imports.includes('./pages/wardrobe/index.js'));
});

// ── Req 8.2: forge calls only from src/ai/ ───────────────────
test('forgeCostume and /api/forge appear only under src/ai/', () => {
  const offenders = ALL
    .filter((f) => !f.path.startsWith('src/ai/'))
    .filter((f) => /forgeCostume|\/api\/forge/.test(f.text))
    .map((f) => f.path);
  assert.deepEqual(offenders, []);
});

// ── Req 11.4: three is never imported statically ─────────────
// Excluded: src/scenes/loading.js (the one module allowed to load three, dynamically).
// Legacy src/engine/* and src/data/* are scanned too, only as an allowance: they may use it.
test("no static `from 'three'` outside src/scenes/loading.js and legacy code", () => {
  const staticImport = /(?:^|\n)\s*(?:import|export)\s[^;]*?from\s*['"]three(?:\/[^'"]*)?['"]|(?:^|\n)\s*import\s*['"]three(?:\/[^'"]*)?['"]/;
  const offenders = ALL
    .filter((f) => f.path !== 'src/scenes/loading.js' && !LEGACY_ENGINE(f.path))
    .filter((f) => staticImport.test(stripComments(f.text)))
    .map((f) => f.path);
  assert.deepEqual(offenders, []);
});

// ── Req 11.1: video preload="none" ───────────────────────────
// New pages = the files this spec created. Each video must either carry preload="none" in its
// markup or be handed to mountLazyVideo (which sets preload="none").
// Excluded: the home hero video (src/pages/home.js). It is the above-the-fold background and
// tests/website/home.test.js asserts preload="auto" for it, so it cannot follow Req 11.1.
const HERO_EXCLUDED = ['src/pages/home.js'];

function isNewCode(p) {
  return p === 'src/pages/home.js'
    || p.startsWith('src/pages/home/')
    || p.startsWith('src/pages/create/')
    || p.startsWith('src/pages/wardrobe/')
    || ['src/components/navbar.js', 'src/components/mute-toggle.js', 'src/components/overlay.js'].includes(p);
}
const NEW_FILES = ALL.filter((f) => isNewCode(f.path));

test('every video made by the new pages has preload="none" or goes through mountLazyVideo', () => {
  const offenders = [];
  let videos = 0;
  for (const f of NEW_FILES) {
    if (HERO_EXCLUDED.includes(f.path)) continue;
    const code = stripComments(f.text);
    const tags = [...code.matchAll(/<video\b[^>]*>/g)].map((m) => m[0]);
    const created = [...code.matchAll(/createElement\(\s*['"]video['"]\s*\)/g)];
    if (!tags.length && !created.length) continue;
    videos += tags.length + created.length;
    const lazy = /\b(?:mountLazyVideo|mountVideo)\s*\(/.test(code);
    for (const tag of tags) {
      if (!/preload\s*=\s*["']none["']/.test(tag) && !lazy) offenders.push(`${f.path}: ${tag}`);
    }
    if (created.length && !lazy && !/preload\s*=\s*['"]none['"]/.test(code)) offenders.push(`${f.path}: createElement('video')`);
  }
  assert.ok(videos > 0, 'expected to find videos in the new pages');
  assert.deepEqual(offenders, []);
});

// ── Req 1.1: visible strings go through t() ──────────────────
// Review aid: prints every offender; fails only for the new files.
// Heuristic: (1) text between tags in template literals, (2) literal values of aria-label, alt,
// title and placeholder attributes, (3) string literals assigned to textContent/innerText.
// Ignored: comments, `${...}` expressions (that is where t() lives), <svg>, <style>, <script>
// blocks, entities, strings with no letters.
function visibleStrings(source) {
  const code = stripComments(source);
  const found = [];
  const add = (s) => {
    const clean = s.replace(/&[#\w]+;/g, ' ').replace(/\u0000/g, ' ').trim();
    if (/[A-Za-z]/.test(clean)) found.push(s.replace(/\s+/g, ' ').trim());
  };
  for (const m of code.matchAll(/`([^`]*)`/g)) {
    // Mask ${...} (one nesting level of braces) so t('x') and other expressions are not text.
    let tpl = m[1].replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, '\u0000');
    if (!/<[a-zA-Z]/.test(tpl)) continue;
    tpl = tpl
      .replace(/<svg\b[\s\S]*?<\/svg>/gi, '')
      .replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, '');
    for (const t of tpl.matchAll(/>([^<>]+)</g)) add(t[1]);
    for (const a of tpl.matchAll(/\b(?:aria-label|alt|title|placeholder)\s*=\s*"([^"]*)"/g)) add(a[1]);
  }
  for (const m of code.matchAll(/\.(?:textContent|innerText)\s*\+?=\s*(?:'([^'\n]*)'|"([^"\n]*)"|`([^`$]*)`)/g)) {
    add(m[1] ?? m[2] ?? m[3] ?? '');
  }
  for (const m of code.matchAll(/setAttribute\(\s*['"](?:aria-label|title|alt|placeholder)['"]\s*,\s*(?:'([^'\n]*)'|"([^"\n]*)")\s*\)/g)) {
    add(m[1] ?? m[2] ?? '');
  }
  return found;
}

test('visible strings in src/pages/** and src/components/** are read through t()', () => {
  const scanned = ALL.filter((f) => f.path.startsWith('src/pages/') || f.path.startsWith('src/components/'));
  const failing = [];
  const reported = [];
  for (const f of scanned) {
    const strings = visibleStrings(f.text);
    if (!strings.length) continue;
    const line = `${f.path}: ${strings.map((s) => JSON.stringify(s)).join(', ')}`;
    if (isNewCode(f.path)) failing.push(line);
    else reported.push(line);
  }
  if (reported.length) {
    console.log(`[copy review aid] legacy files (reported, not failing; legacy list: ${LEGACY_PAGES.join(', ')}):\n  ` + reported.join('\n  '));
  }
  assert.deepEqual(failing, [], 'hard-coded visible text in new files; move it to src/content/copy.js and use t()');
});
