# DEVLOG

## 2026-11-25 — ai-pipeline task 1.1: `.env.example`

- **Built:** `.env.example` listing every environment variable of the pipeline (mock mode, Gemini, Vertex AI, Tripo, token secret, Upstash/KV, per-visitor, per-IP and global limits, mock delays), all empty except `MOCK_AI=1`, `TRIPO_MODEL_VERSION=v3.1-20260211`, `GOOGLE_CLOUD_LOCATION=global`. Confirmed `.gitignore` already excludes `.env.local`.
- **Mocked / not done:** nothing is wired up yet. No code reads these variables; limit defaults will live in code.
- **How Kiro helped:** Kiro read the requirements and design, chose the six per-visitor/per-IP limit names, and wrote the file and this entry.

## 2026-11-25 — ai-pipeline task 1.2: test wiring and helpers

- **Built:** `tests/ai-pipeline/smoke.test.js`, `tests/helpers/ai-env.mjs` (forces `MOCK_AI=1`, all `MOCK_DELAY_*_MS=0`, empty `TOKEN_SECRET`, removes the four Upstash/KV variables) and `tests/helpers/no-network.mjs` (patches `fetch` and `http`/`https` `request`/`get` so any non-local host throws an error naming that host; `localhost`, `127.0.0.1` and `::1` pass through). The existing glob `tests/**/*.test.js` already runs the new folder, so `package.json` was not changed. The helpers only affect test files that import them.
- **Mocked / not done:** no pipeline code exists yet; the smoke test only checks the helpers. Localhost pass-through is checked with stubbed original functions, not a live server.
- **How Kiro helped:** Kiro checked the existing test setup, wrote the helpers and smoke test, and ran `npm test` and `npm run build`.

## 2026-11-25 — ai-pipeline task 1.3: local dev script and setup guide

- **Built:** `"dev:api": "vercel dev"` in `package.json` (no new dependency, other scripts unchanged) and `docs/pipeline-setup.md` with the owner steps in PowerShell: install the Vercel CLI, run unlinked with `--local` or link, copy `.env.example` to `.env.local`, keep `MOCK_AI=1`, run the dev server, `npm test` fallback if the CLI is missing, and a section on Upstash through the Vercel Marketplace (variable pair order: `UPSTASH_REDIS_REST_*`, then `KV_REST_API_*`, else in-memory). The guide cites the Vercel `vercel dev` docs. No `vercel.json` was added; the docs do not require one for Vite.
- **Not done / mocked:** `vercel dev` was not run (the owner runs it). `/api` functions do not exist yet, so the dev server only shows the existing site. `npm test`: 250 pass, 0 fail. `npm run build` passes.
- **How Kiro helped:** Kiro checked the Vercel docs and `vite.config.js`, and wrote the script, the guide and this entry.

## 2026-11-25 — ai-pipeline task 2.1: env and error helpers

- **Built:** `api/_lib/env.js` (`isMockMode`, `requireEnv`, `assertEnv`, `getUpstashVarPair`, `getStoreKind`, `listEnvStatus`, `parseNonNegativeInt`; names only, never values; hard-coded `ENV_NAMES` list) and `api/_lib/errors.js` (`FriendlyError`, `CODES`, `busyError`, `missingEnvError`, `sendFriendlyError`; unknown errors become `internal_error` with no stack or raw message). Tests in `tests/ai-pipeline/env.test.js` (including a check that `ENV_NAMES` matches `.env.example`, and a fake-secret leak check) and `errors.test.js`. Message wording is placeholder text.
- **Not done / mocked:** no handlers use these helpers yet. `npm test`: 261 pass, 0 fail. `npm run build` was not re-run (no `src/` changes).
- **How Kiro helped:** Kiro read the design and `.env.example`, wrote the modules, tests and this entry.
## 2026-11-25 — ai-pipeline task 2.3: Concept schema and prompts
- **Built:** `api/_lib/schema.js` (`validateConcept(obj, { alteration })`, `serializeConcept`, `parseConcept`, exported `LIMITS`; rejects unknown keys at every level) and `api/_lib/prompts.js` (`SYSTEM_INSTRUCTION`, `buildConceptPrompt`, `buildAlterationPrompt`, `buildFrontPrompt`, `buildSidePrompt`, `buildAlterationImagePrompt`; wording copied from `ai-pipeline.md`, visitor text trimmed and JSON-quoted). Tests in `tests/ai-pipeline/schema.test.js` (4 valid, 12 invalid, alteration and parse cases) and `prompts.test.js`.
- **Choices:** a refused concept may have empty content fields; fenced JSON counts as invalid (goes through the single retry); max lengths are in `LIMITS`. No model IDs in the files.
- **Not done / mocked:** nothing calls these modules yet. `npm test`: 285 pass, 0 fail. `npm run build` not re-run (no `src/` changes).
- **How Kiro helped:** Kiro read the steering file and design, wrote the modules, tests and this entry.
## 2026-11-25 — ai-pipeline task 3.1: mock fixtures
- **Built:** `fixtures/concept.json` (original "Fangs a Latte" coffee-vampire costume, valid Concept, `refused: null`, `change_summary: null`), `fixtures/view-front|right|back|left.jpg` (192x256 baseline JPEGs, about 1.2-1.5 KB each) and `fixtures/model.glb` (a 932-byte box). `scripts/make-fixtures.mjs` regenerates the JPEGs and GLB deterministically: the JPEGs come from a small hand-written DC-only baseline encoder (no image library; a flat-colour mannequin on a gradient, with 1-4 dark squares marking the view), the GLB from the existing `@gltf-transform/core`. Tests in `tests/ai-pipeline/fixtures.test.js` (concept validates; JPEG SOI/SOF0 3:4/SOS/EOI and size; views differ; GLB magic, version 2, declared length).
- **Checked:** the JPEGs decode in Windows GDI+ (System.Drawing) with the expected colours. The GLB was not loaded in Three.js GLTFLoader in this task.
- **Not done / mocked:** the images are placeholders, not painted costumes. `api/_lib/mock.js` is task 3.2.
- **How Kiro helped:** Kiro wrote the concept, the encoder (fixing a Huffman code bug found by decoding), the script, tests and this entry.
## 2026-11-25 — ai-pipeline task 3.2: mock helpers
- **Built:** `api/_lib/mock.js` with `getMockDelayMs(stage, env)` (pure; `MOCK_DELAY_CONCEPT_MS` / `_VIEW_MS` / `_FORGE_MS`, defaults 1000 / 2000 / 10000 via `parseNonNegativeInt`, read at call time, unknown stage throws), `mockDelay(stage, { sleep })` (0 resolves with no timer), `mockProgress(startedAt, now, totalMs)` (integer 0-100, 100 only when the full time has passed, 0 before the start, 100 when `totalMs` is 0), `loadFixture(name)` (whitelist of the six fixture files, cached Buffer, path resolved from `import.meta.url`), `loadConceptFixture()` (fresh parsed copy) and `viewFixtureName(view)`. Delays are fixed, with no jitter. Tests in `tests/ai-pipeline/mock.test.js`.
- **Not done / mocked:** nothing calls these helpers yet. For Vercel deployment, functions bundle only files they reference statically, so `fixtures/` will probably need `includeFiles` in a `vercel.json` `functions` entry. Not added yet; check at deploy time. `npm test`: 307 pass, 0 fail. `npm run build` passes.
- **How Kiro helped:** Kiro read the design and `env.js`, wrote the module, tests and this entry, and ran the checks.
