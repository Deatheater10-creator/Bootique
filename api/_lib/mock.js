// Mock-mode helpers: fixture loading, fixed mock delays and mock forge progress.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseNonNegativeInt } from './env.js';

export const MOCK_STAGES = ['concept', 'view', 'forge'];

const STAGE_CONFIG = {
  concept: { envName: 'MOCK_DELAY_CONCEPT_MS', defaultMs: 1000 },
  view: { envName: 'MOCK_DELAY_VIEW_MS', defaultMs: 2000 },
  forge: { envName: 'MOCK_DELAY_FORGE_MS', defaultMs: 10000 },
};

export const FIXTURE_NAMES = [
  'concept.json',
  'view-front.jpg',
  'view-right.jpg',
  'view-back.jpg',
  'view-left.jpg',
  'model.glb',
];

const VIEWS = ['front', 'right', 'back', 'left'];

function stageConfig(stage) {
  if (!Object.prototype.hasOwnProperty.call(STAGE_CONFIG, stage)) {
    throw new Error(`Unknown mock stage: ${String(stage)}`);
  }
  return STAGE_CONFIG[stage];
}

/** Delay in ms for a stage. Missing or invalid env values fall back to the stage default. */
export function getMockDelayMs(stage, env = process.env) {
  const { envName, defaultMs } = stageConfig(stage);
  return parseNonNegativeInt(env[envName], defaultMs);
}

/** Waits the stage's mock delay. A delay of 0 resolves immediately without a timer. */
export async function mockDelay(stage, { sleep } = {}) {
  const ms = getMockDelayMs(stage);
  if (ms === 0) return;
  const wait = sleep || ((n) => new Promise((resolve) => setTimeout(resolve, n)));
  await wait(ms);
}

/** Integer 0-100. 100 only once totalMs has fully elapsed. */
export function mockProgress(startedAt, now, totalMs) {
  const elapsed = now - startedAt;
  if (!(elapsed > 0) && !(totalMs <= 0 && elapsed >= 0)) return 0;
  if (!(totalMs > 0)) return 100;
  if (elapsed >= totalMs) return 100;
  return Math.min(99, Math.floor((100 * elapsed) / totalMs));
}

const cache = new Map();

/** Returns the cached Buffer for a whitelisted fixture file. */
export function loadFixture(name) {
  if (typeof name !== 'string' || !FIXTURE_NAMES.includes(name)) {
    throw new Error(`Unknown fixture: ${String(name)}`);
  }
  let buf = cache.get(name);
  if (!buf) {
    buf = readFileSync(fileURLToPath(new URL(`../../fixtures/${name}`, import.meta.url)));
    cache.set(name, buf);
  }
  return buf;
}

/** Parsed concept fixture; a fresh object each call so callers cannot change the cache. */
export function loadConceptFixture() {
  return JSON.parse(loadFixture('concept.json').toString('utf8'));
}

/** Fixture file name for a view ('front' | 'right' | 'back' | 'left'). */
export function viewFixtureName(view) {
  if (!VIEWS.includes(view)) throw new Error(`Unknown view: ${String(view)}`);
  return `view-${view}.jpg`;
}
