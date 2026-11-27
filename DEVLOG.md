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

## 2026-11-25 — ai-pipeline task 4.1: Paint_Token
- **Built:** `api/_lib/token.js`: `issueToken`, `verifyToken` (HMAC-SHA256, `timingSafeEqual`, never throws, pure), `decrementToken(remaining)` (floors at 0), `conceptHash` (sha256 of sorted-key canonical JSON), `resolveTokenSecret(env)`. Tokens last 1 hour and allow 6 calls. Reasons: `missing`, `malformed`, `bad_signature`, `expired`, `concept_mismatch`, `exhausted` (the caller passes the store's `remaining`). The dev secret is used only when `MOCK_AI=1` and `TOKEN_SECRET` is empty. Outside mock mode an empty `TOKEN_SECRET` throws `missing_env`, and the dev secret is refused even if set in `TOKEN_SECRET`. Tests in `tests/ai-pipeline/token.test.js`.
- **Owner fixes first:** `parseConcept` now strips a code fence that wraps the whole reply (`schema.js`, tests changed and added; prose around a fence is still invalid). DEVLOG.md was checked for mojibake: the file on disk is already clean UTF-8 with no BOM (the odd characters only appear when PowerShell 5 displays it), so nothing needed replacing.
- **Not done / mocked:** no counter store yet; `token:{id}:remaining` is task 5.x/8.1. `npm test`: 318 pass, 0 fail.
- **How Kiro helped:** Kiro read the design and errors/env helpers, wrote the module, tests and this entry.
## 2026-11-25 — ai-pipeline task 5.1: in-memory Counter_Store
- **Built:** `api/_lib/store.js`: `createMemoryStore({ now })` (async `incrWithLimit`, `decr`, `get`, `set`, `health`; lazy expiry; TTL set at key creation and not refreshed), `getStore()` singleton, `createTestStore()`, `selectStore({ env, createUpstash })`, `dayBucket` / `monthBucket` (UTC, injectable `now`) and TTL constants (day 25 h, month 32 days, token 1 h). `incrWithLimit` undoes its own increment when refused and returns the value before the attempt, so callers never `decr` after a refusal. `selectStore` throws `store_unavailable` (503) when an Upstash pair is set and no factory is given; it never falls back to memory. Tests in `tests/ai-pipeline/store.test.js`.
- **Not done / mocked:** the Upstash store is task 5.4 and the limiter is 5.2. `npm test`: 325 pass, 0 fail.
- **How Kiro helped:** Kiro read the design and env/error helpers, wrote the module, tests and this entry.

## 2026-11-25 — ai-pipeline task 5.2: IP helpers and limiter

- **Built:** `api/_lib/ip.js` (`getVisitorIp`: first `x-forwarded-for`, then `x-real-ip`, then the socket, else `unknown`; `normalizeIp` strips ports and brackets and cleans the key; `isLocalRequest`: loopback client IP or Host `localhost` / `127.0.0.1` / `[::1]`, port stripped) and `api/_lib/limiter.js` (`createLimiter({ store, env, now })`, `getLimiter()`, `limitError`, `sanitizeVisitorId`). Methods: `countConceptRequest` (15, never released), `checkAndReserve` / `release` / `checkOnly` (visitor 3/5/1, IP 6/10/2), `countUpload` (8), `reserveImageCall` / `releaseImageCall` (day 25 then month 120; a failure leaves both unchanged), `reserveForgeTask` (2). All numbers come from env through `parseNonNegativeInt` at call time. Store errors become `store_unavailable` (503), so a later Upstash outage fails closed. Visitor ids outside `[A-Za-z0-9_-]{1,100}` share an `unknown` bucket. Tests in `tests/ai-pipeline/limiter.test.js` and `ip.test.js`.
- **Not done / mocked:** no handler uses the limiter yet; Upstash is task 5.4. `npm test`: 355 pass, 0 fail.
- **How Kiro helped:** Kiro read the design, requirements and store, wrote the modules, tests and this entry.
## 2026-11-25 — ai-pipeline task 5.4: Upstash store
- **Built:** `api/_lib/upstash.js`: `createUpstashStore({ env, client })` with the same interface as the memory store. `incrWithLimit` does INCR, then `expire(key, ttl, 'NX')` only when the value is 1, and DECRs to undo when over the limit (returns the value from before). `decr` floors at 0 (DECR, then `set(key, 0, { keepTtl: true })` if negative). `set` uses `{ ex }`; `health` pings and never throws. Credentials: `UPSTASH_REDIS_REST_*` first, then `KV_REST_API_*`; none throws `store_unavailable`; the URL and token are never logged or put in errors. The real client is built lazily with `retry: false` and a 4 s `AbortSignal.timeout` per request. `selectStore()` now returns the Upstash singleton when a pair is set (never memory); `resetUpstashStore(fakeClient)` is the test hook. Tests in `tests/ai-pipeline/upstash.test.js` use a fake in-memory client (no network); one existing `store.test.js` case changed from "throws with a pair and no factory" to "returns an Upstash store".
- **Dependency:** `@upstash/redis` 1.41.1 (owner approved), runtime dependency.
- **Known limits:** concurrent increments can briefly exceed the limit before undoing; a crash between INCR and EXPIRE leaves a key without TTL. Not tested against a real Upstash database. `npm test`: 364 pass, 0 fail. `npm run build` passes.
- **How Kiro helped:** Kiro checked the SDK typings for `expire` NX, retry and signal options, wrote the module, tests and this entry.
