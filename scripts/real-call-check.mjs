#!/usr/bin/env node
// Real-call check, command line wrapper. The owner runs it:
//   npm run real-check               (asks for typed approval before any real call)
//   npm run real-check -- --dry-run  (prints plan, costs and which .env names are set; no call)
// All logic lives in scripts/lib/real-call-check.mjs. This file only wires real services,
// reads .env and .env.local into a copy of the environment, and talks to the terminal.
import { createInterface } from 'node:readline';
import * as fs from 'node:fs';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCheck, loadEnvCopy } from './lib/real-call-check.mjs';
import { createOutputSaver, makeRunId } from './lib/output-dir.mjs';
import { createTextModel } from '../api/_lib/gemini.js';
import { createImageClient } from '../api/_lib/image.js';
import { createTripoClient } from '../api/_lib/tripo.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dryRun = process.argv.slice(2).includes('--dry-run');

const readText = (name) => {
  try { return readFileSync(resolve(root, name), 'utf8'); } catch { return null; }
};
const env = loadEnvCopy({ base: process.env, readText });

// Terminal input as a queue of lines; null means the input ended.
const rl = createInterface({ input: process.stdin });
const lines = [];
const waiting = [];
let closed = false;
rl.on('line', (l) => (waiting.length ? waiting.shift()(l) : lines.push(l)));
rl.on('close', () => {
  closed = true;
  while (waiting.length) waiting.shift()(null);
});
const ask = (question) => {
  process.stdout.write(question);
  if (lines.length) return Promise.resolve(lines.shift());
  if (closed) return Promise.resolve(null);
  return new Promise((r) => waiting.push(r));
};

const deps = {
  textModel: (e) => createTextModel({ env: e }),
  imageClient: (e, { onDebug } = {}) => createImageClient({ env: e, onDebug }),
  tripo: (e) => createTripoClient({ env: e, timeoutMs: 30_000 }),
  fetch: (...args) => globalThis.fetch(...args),
  saveFile: createOutputSaver({ root, runId: makeRunId(new Date()), fs }),
};

try {
  await runCheck({ env, ask, print: (line) => console.log(line), deps, dryRun });
} finally {
  rl.close();
}
