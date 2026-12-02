# Implementation Plan: AI Pipeline

## Overview

Language: JavaScript ES modules (Node.js serverless functions in `api/`, browser modules in `src/ai/`). Everything is built and tested in Mock_Mode first. No task makes a real API call except the last one, which the owner runs. Every task ends with `npm test` and `npm run build` passing and a `DEVLOG.md` entry (date, task, what was built, what is mocked or not done, how Kiro helped). Existing pages, styles, legacy code and legacy tests are not touched.

## Tasks

- [x] 1. Project setup: env file, test wiring, local dev server, setup guide
  - [x] 1.1 Create `.env.example` and check `.gitignore`
    - List every variable from Requirement 2.1 with empty values, except `MOCK_AI=1`, `TRIPO_MODEL_VERSION=v3.1-20260211`, `GOOGLE_CLOUD_LOCATION=global`
    - Include `LIMIT_IMAGES_PER_DAY`, `LIMIT_IMAGES_PER_MONTH`, `LIMIT_TRIPO_TASKS_PER_DAY` and `LIMIT_UPLOADS_PER_IP` with empty values; their defaults (25 / 120 / 2 / 8) live in code through `parseNonNegativeInt`, like the other limits
    - Confirm `.gitignore` already excludes `.env.local` (it does); add nothing else
    - Create `DEVLOG.md` if it does not exist and add the first entry
    - _Requirements: 2.1, 2.2, 9.12_

  - [x] 1.2 Make sure `tests/ai-pipeline/` is picked up by `npm test`
    - Add a trivial passing test `tests/ai-pipeline/smoke.test.js` and run `npm test` to confirm the existing glob `tests/**/*.test.js` runs it
    - Only if it is not picked up, adjust the `test` script in `package.json` to include it, without dropping existing tests
    - Add `tests/helpers/ai-env.mjs`: forces `MOCK_AI=1`, `MOCK_DELAY_*=0`, `TOKEN_SECRET` empty (dev secret), and no Upstash variables
    - Add `tests/helpers/no-network.mjs`: patches global `fetch` and `http`/`https` `request` to throw an error naming the blocked host, unless the host is `localhost`
    - Import both helpers at the top of each AI-pipeline test file
    - _Requirements: 9.1, 9.2, 9.13_

  - [x] 1.3 Add the local dev script and `docs/pipeline-setup.md`
    - Add `"dev:api": "vercel dev"` to `package.json` scripts (no new dependency; the Vercel CLI is installed globally by the owner)
    - Write `docs/pipeline-setup.md` with the owner steps in order: install the Vercel CLI (exact command), link or skip the project, copy `.env.example` to `.env.local`, set `MOCK_AI=1`, run the dev server; include the `node --test` fallback if the CLI is missing
    - Add a short section on adding Upstash through the Vercel Marketplace and which variable pairs are read
    - _Requirements: 1.1, 1.2, 1.3, 1.6_

- [x] 2. Shared server basics: env, errors, schema, prompts
  - [x] 2.1 Implement `api/_lib/env.js` and `api/_lib/errors.js`
    - `isMockMode`, `requireEnv`, `getUpstashVarPair`, `getStoreKind`, `listEnvStatus`, `parseNonNegativeInt(value, default)`; names only, never values
    - `FriendlyError`, `CODES`, and `sendFriendlyError(res, e)` that hides raw errors and stacks
    - Unit tests: missing env names the variable and never prints its value; unknown errors become `internal_error`; `parseNonNegativeInt` handles 0, empty, negative, fractional and non-numeric
    - _Requirements: 2.7, 2.8, 6.3, 9.11_

  - [ ]* 2.2 Write property test for delay and limit parsing
    - **Property 14: Mock delay parsing is total and defaulted**
    - **Validates: Requirements 2.3, 2.4, 6.3**

  - [x] 2.3 Implement `api/_lib/schema.js` and `api/_lib/prompts.js`
    - `validateConcept`, `serializeConcept`, `parseConcept` following the Concept shape in `.kiro/steering/ai-pipeline.md` (read that file first)
    - `prompts.js` holds the system instruction and the concept, front, side and alteration prompt templates from `ai-pipeline.md`, including the content rules from `product.md`
    - Unit tests: at least 3 valid and 5 invalid Concepts (missing field, wrong type, over-length text, empty string, unknown extra value)
    - _Requirements: 3.3, 9.3_

  - [ ]* 2.4 Write property test for the Concept round trip
    - **Property 1: Concept round-trip**
    - **Validates: Requirements 3.10**

- [x] 3. Fixtures and mock helpers
  - [x] 3.1 Create fixtures in `fixtures/`
    - `concept.json` (valid Concept), `view-front.jpg`, `view-right.jpg`, `view-back.jpg`, `view-left.jpg` (each a real JPEG, at most 1 MB; generate small placeholder JPEGs with a Node script that uses no new dependency, or ask the owner for images), and a small valid `model.glb` (glTF binary header; may be built with the existing `@gltf-transform/core`)
    - No keys or user data in fixtures
    - _Requirements: 2.3, 9.8_

  - [x] 3.2 Implement `api/_lib/mock.js`
    - `loadFixture(name)` (cached), `mockDelay(stage)` using `MOCK_DELAY_CONCEPT_MS` / `_VIEW_MS` / `_FORGE_MS` with defaults 1000 / 2000 / 10000 ms, `mockProgress(startedAt, now, totalMs)`
    - Unit tests: delay 0 returns without waiting; bad values fall back to defaults; every fixture JPEG has the JPEG magic bytes and is at most 1 MB; the GLB starts with `glTF` magic
    - _Requirements: 2.3, 2.4, 2.5, 9.8, 9.10_

  - [ ]* 3.3 Write property test for mock forge progress
    - **Property 15: Mock forge progress is monotonic and bounded**
    - **Validates: Requirements 2.5**

- [x] 4. Paint_Token
  - [x] 4.1 Implement `api/_lib/token.js`
    - `issueToken`, `verifyToken` (HMAC-SHA256, `timingSafeEqual`), `decrementToken` helper, concept hash over canonical JSON, expiry 1 hour, 6 calls
    - Fixed dev secret only when `MOCK_AI=1` and `TOKEN_SECRET` is empty; refused when Mock_Mode is off
    - Unit tests: valid token accepted; missing, forged, expired, other-Concept and exhausted (7th call) tokens rejected; dev-secret token refused when `MOCK_AI` is not `1`; rejection changes no counter
    - _Requirements: 3.9, 4.6, 4.7, 2.6, 2.7, 9.4_

  - [ ]* 4.2 Write property test for token validity
    - **Property 5: Paint_Token validity is exactly its four conditions**
    - **Validates: Requirements 4.6, 9.4**

- [x] 5. Counter store and limiter
  - [x] 5.1 Implement `api/_lib/store.js` with the in-memory store
    - Interface `incrWithLimit`, `decr`, `get`, `set`, `health`; memory implementation with lazy expiry; `selectStore()` chooses memory when no Upstash pair is set
    - Day buckets use UTC `YYYY-MM-DD`; add a month bucket helper (UTC `YYYY-MM`, TTL about 32 days); both accept an injectable `now`
    - _Requirements: 6.4, 6.9, 6.14_

  - [x] 5.2 Implement `api/_lib/ip.js` and `api/_lib/limiter.js`
    - `ip.js`: `getVisitorIp(req)` from `x-forwarded-for` / `x-real-ip`, else shared `unknown` bucket; `isLocalRequest(req)` true for client IP `127.0.0.1`, `::1`, `::ffff:127.0.0.1`, or host `localhost` / `127.0.0.1` (port stripped)
    - `countConceptRequest` (cap default 15, never released), `checkAndReserve` (visitor and IP counters, defaults 3/5/1 and 6/10/2), `release`, `checkOnly('forge', visitorId, ip)` (reads, never increments)
    - `reserveImageCall` / `releaseImageCall` over `global:images:{day}` (default 25) and `global:images_month:{YYYY-MM}` (default 120): day first, then month; a failure at either undoes both and returns scope `global`; release decrements both
    - `reserveForgeTask` over `global:forge:{day}` (default 2); `countUpload(ip)` over `ip:{ip}:uploads:{day}` (default 8), never released
    - All numbers from env via `parseNonNegativeInt`
    - Unit tests: each limit at N accepted and N+1 rejected with `limit_reached` and scope; visitor under limit with IP at limit gives scope `ip`; limit 0 blocks; day rollover resets counters; refusal releases new/alteration counts but not the concept-request count; failure releases counts
    - Unit tests for caps: daily image cap and monthly image cap each accepted at N and rejected at N+1; whichever cap hits first leaves both counters unchanged; each accepted call raises both by 1; month rollover resets the monthly counter while a day rollover resets only the daily one; defaults 25 / 120 / 2; Tripo daily cap; 8th upload accepted and 9th rejected with scope `ip`; an upload that failed validation is not counted; `checkOnly` does not change forge counts; `isLocalRequest` for each local form and a remote caller
    - _Requirements: 6.1–6.8, 6.11–6.16, 1.4, 9.5, 9.6, 9.9, 9.14, 9.15_

  - [ ]* 5.3 Write property tests for the limiter
    - **Property 11: Limiter accepts at the limit, rejects at limit+1**
    - **Property 12: Limiter counters are exact and released on failure**
    - **Property 13: Day and month rollover reset counters** (includes month rollover keeping daily and monthly counters independent)
    - **Property 16: Concept-request and upload caps are exact and never released**
    - **Property 17: Global image caps are exact and counted together**
    - **Validates: Requirements 6.1, 6.2, 6.4, 6.5, 6.6, 6.7, 6.8, 6.12, 6.14, 6.15, 6.16**

  - [x] 5.4 Add the Upstash store (`api/_lib/upstash.js`)
    - **Ask the owner before installing `@upstash/redis`** (already approved as the one dependency; confirm at install time)
    - `INCR` then `EXPIRE key ttl NX` when the value is 1; read `UPSTASH_REDIS_REST_*` first, then `KV_REST_API_*`
    - If Upstash is selected and a call fails, the limiter returns `store_unavailable` and makes no AI call; it never falls back to memory
    - Test with a fake client injected into the store; no network
    - _Requirements: 6.9, 6.10_

- [x] 6. Checkpoint - Ensure all tests pass
  - Ensure `npm test` and `npm run build` pass, ask the user if questions arise.

- [x] 7. Health and concept endpoints (mock first)
  - [x] 7.1 Implement `api/health.js`
    - Full response (`mockMode`, `storeKind`, `imagesEnabled`, `upstashVarPair`, per-variable booleans) only in Mock_Mode or when `isLocalRequest(req)` is true; otherwise exactly `mockMode`, `storeKind` and `imagesEnabled`; never values; works with no `.env.local`
    - Unit tests (Req 9.16): Mock_Mode off with a remote caller returns exactly `mockMode`, `storeKind` and `imagesEnabled`; Mock_Mode on, 127.0.0.1, `::1` and host `localhost` return the full response; no response contains a variable value; missing `.env.local` does not crash
    - _Requirements: 1.4, 1.5, 1.7, 1.8, 9.16_

  - [x] 7.2 Implement `api/concept.js` (mock branch plus injectable model)
    - Order: validate input (400), concept-request cap, env check, reserve new/alteration, model call (mock: `mockDelay` + `concept.json`), retry once on invalid JSON or schema, release on failure, refusal handling, issue token, seed `token:{id}:remaining` to 6
    - The model client is injected so tests can feed invalid JSON, refusals and 429s
    - Busy rule: on 503/429 wait about 2 s and retry the same model once, then `TEXT_MODEL_FALLBACK` once if set, then `busy` (usage released); invalid output retried once on the same model only; one `CONCEPT_TIMEOUT_MS` deadline; at most 4 model calls (Req 2.9, 3.4)
    - Unit tests: wish length gate; `current`/`alteration` pairing; invalid JSON retried exactly once then friendly error with no token; refusal returns no token, no retry, and releases the reservation; 429 gives `busy`, no retry, released; missing `TOKEN_SECRET` outside Mock_Mode names the variable and calls nothing; 16th request rejected even if earlier ones were refusals
    - _Requirements: 3.1–3.9, 2.9, 6.12, 6.13, 9.9, 9.11, 9.17_

  - [ ]* 7.3 Write property tests for concept validation and retries
    - **Property 2: Wish length gate is exact**
    - **Property 3: Alteration request pairing is exact**
    - **Property 4: Concept generation retries at most once**
    - **Validates: Requirements 3.1, 3.2, 3.4, 3.5, 3.7, 3.8**

- [x] 8. Paint endpoint (mock first)
  - [x] 8.1 Implement `api/paint.js` (mock branch plus injectable image client)
    - Order: validate view, Concept, alteration, JPEG reference at most 1 MB (400); verify token and remaining count (403, no counter change); `reserveImageCall()` (daily and monthly caps) before the token decrement; if capped return `limit_reached`, 429, scope `global`, "the boutique is closed tonight", with no model call and no counter change; then decrement the token count; call the image model (mock: `mockDelay('view')` + matching fixture); return `{ view, dataUrl, jpeg, bytes }`
    - Non-front view without a front image gives 400 and no model call; safety refusal gives "the spirits won't sew that one" and is not refunded; 60 s timeout gives `timeout`; 429 gives `busy` and releases the reservation and the token decrement
    - Unit tests for each case above, including the 7th call rejected, response size under 4.5 MB, and a capped request leaving the token count and both image counters unchanged
    - _Requirements: 4.1–4.12, 6.4, 6.6, 6.15, 9.4, 9.8, 9.11, 9.14_

  - [ ]* 8.2 Write property tests for paint
    - **Property 6: A token allows at most 6 paint calls**
    - **Property 7: Non-front paint requires a front image**
    - **Property 8: View_Image size cap**
    - **Validates: Requirements 3.9, 4.5, 4.7, 4.8**

- [x] 9. Forge endpoints (mock first, Tripo v3 shape)
  - [x] 9.1 Implement `api/forge.js` (upload and start) in mock mode
    - Upload order: validate view name, JPEG, at most 1 MB (400, no conversion, no Tripo call, not counted) → `countUpload(ip)` (never released) → `checkOnly('forge', visitorId, ip)` (does not increment) → Tripo upload → Upload_Reference
    - Start: require exactly four distinct non-empty references; reserve visitor, IP and global forge counts; check balance (mock balance available); return a task id
    - Unit tests: non-JPEG upload rejected without conversion and not counted; 9th upload from one IP rejected with scope `ip` and no Tripo call; upload leaves forge counts unchanged; missing or duplicated view rejected with no task; limit reached gives 429; balance too low or unreadable gives a friendly error and releases counts
    - _Requirements: 5.1–5.4, 5.10, 6.5, 6.6, 6.7, 6.16, 9.8, 9.15_

  - [x] 9.2 Implement `api/forge-status.js` in mock mode
    - `?taskId=` returns status, integer progress and balance; `?balance=1` returns balance only; unknown or empty id gives a friendly error; on success returns the GLB link, `sizeBytes` and `tooLargeForFunction`
    - Mock GLB link is served from `fixtures/model.glb` through the dev server (for example a small `api/mock-model.js`, mock mode only)
    - _Requirements: 5.6, 5.7, 5.8, 5.9, 2.5_

  - [x] 9.3 Implement the Tripo client `api/_lib/tripo.js` (real branch, not called yet)
    - Before writing, read the current docs at developers.tripo3d.ai (File Upload, Multiview to 3D Model, Task Query, Account). Use only confirmed endpoints and fields; if anything is unclear, ask the owner
    - `upload`, `startMultiviewTask` (view-key `inputs`, `model` from `TRIPO_MODEL_VERSION`, non-HD, `texture:false` and `compress:'geometry'` when `TRIPO_LIGHT_GLB=1`), `status`, `balance`; 10 s timeout; 429 maps to `busy`; `Authorization: Bearer` header with the key read from env only
    - Unit tests with an injected fake `fetch`: request shape, header present, timeout, 429, missing `TRIPO_API_KEY` or `TRIPO_MODEL_VERSION` names the variable; no real call
    - _Requirements: 5.3, 5.5, 5.11, 5.12, 2.7, 2.8, 2.9_

- [x] 10. Real Gemini and Vertex branches (wired, never called)
  - [x] 10.1 Implement `api/_lib/gemini.js` and `api/_lib/image.js`
    - Check whether `@google/genai` is in `package.json`; if not, **ask the owner before installing it** (required by `tech.md`)
    - Text client: AI Studio key, `TEXT_MODEL` from env, JSON output. Image client: `vertexai: true`, project, location, service-account credentials from `GOOGLE_SERVICE_ACCOUNT_JSON`, `IMAGE_MODEL` from env, `imageConfig` `outputMimeType: 'image/jpeg'`, `aspectRatio: '3:4'`; report the mime type actually returned in `jpeg`
    - Clients are created lazily so missing keys never fail at import; handlers choose mock or real once by `isMockMode()`
    - Text client sets API version `v1beta` and sends `responseJsonSchema` from `api/_lib/concept-json-schema.js`; `schema.js` stays the authority for content rules; `TEXT_MODEL_FALLBACK` read from env only (Q10)
    - Unit tests with injected fake SDK objects only; no network
    - _Requirements: 2.8, 4.5, 4.10, 4.11, 2.9_

- [x] 11. Checkpoint - Ensure all tests pass
  - Ensure `npm test` and `npm run build` pass, ask the user if questions arise.

- [x] 12. Browser helpers in `src/ai/`
  - [x] 12.1 Implement `src/ai/client.js`, `src/ai/concept.js` and `src/ai/costs.js`
    - `getVisitorId` (localStorage, in-memory fallback), `postJSON` same-origin wrapper that throws `{code, message}` errors and supports `AbortSignal`
    - `createConcept`, `alterConcept` keep the Paint_Token for later paint calls
    - `costs.js`: concept and alteration 1 image, "Paint 360° views" 3 images, forge 3 images when sides are missing (otherwise 0) plus the constant label "about 20–55 credits"
    - Unit tests (jsdom): Visitor_Id reused; localStorage unavailable falls back; network error and non-Friendly_Error response give a generic friendly error; abort cancels
    - _Requirements: 7.1, 7.5, 7.6, 7.7, 7.8, 8.9_

  - [x] 12.2 Implement `src/ai/jpeg.js` and `src/ai/paint.js`
    - `ensureJpeg(image, convert)`: converts only when `jpeg === false`; error if conversion throws or result is over 1 MB
    - `paintFront`: requests only the front view (new, or edited when `alteration` and `frontImage` are given), calls `onView('front', ...)`, throws on failure
    - `paintSides`: requests the views in a `missing` subset of right/back/left in parallel with `Promise.allSettled`, front image as reference, `onView`/`onViewError` per arrival in any order, single-view retry with `missing: [view]` and the same token
    - Unit tests with a stub converter and a fake fetch: conversion only for `jpeg:false`; failed or oversized conversion reports an error and stores nothing; front failure requests no sides; one failed side does not block the others; retry of one view; abort stops callbacks
    - _Requirements: 4.4, 7.2, 7.3, 7.6, 7.9, 7.10, 7.11, 9.8_

  - [ ]* 12.3 Write property tests for client helpers
    - **Property 9: Canvas conversion is applied exactly when needed**
    - **Property 10: Parallel side-view delivery is order-independent** (for any `missing` subset passed to `paintSides`)
    - **Validates: Requirements 4.4, 7.2, 7.3, 7.9, 7.10, 7.11**

  - [x] 12.4 Implement `src/ai/forge.js`
    - `forgeCostume`: if any of right/back/left is missing, call `paintSides` for them first; then four sequential uploads, start, then recursive `setTimeout` polling every 3000 ms (injectable timer for tests), `onProgress(percent)` integer 0–100, stop on success, failure or abort
    - Unit tests with fake timers and a fake fetch: missing sides painted before any upload; no paint call when all views exist; poll interval, progress callbacks, no further calls after failure or abort
    - _Requirements: 7.4, 7.6, 7.8_

- [x] 13. Developer test page
  - [x] 13.1 Create `dev/pipeline.html`, `dev/pipeline.js` and `dev/pipeline-viewer.js`
    - Plain unstyled page with real buttons and labels, keyboard operable; no change to existing pages or stylesheets
    - Mock/real banner from `/api/health` (5 s timeout shows "unknown", and "unknown" for any detail the response leaves out); wish form with length checks that keep typed text; Concept as JSON and plain text
    - After a concept or alteration, paint and show the front view only; a "Paint 360° views" button paints the missing right, back and left views in parallel, each shown as it arrives with alt text naming the view; per-view retry; alteration form and a version list kept until the page closes
    - Cost labels from `src/ai/costs.js` while Mock_Mode is off or unknown
    - Forge button paints missing sides first, then shows progress, 5-minute give-up, error messages that name the cause, Concept and views stay on screen
    - `pipeline-viewer.js` lazy-loads Three.js with dynamic `import()` only when forging finishes, reuses the GLB loading, orbit controls and disposal patterns from `dev/3d-poc.js` and `dev/lib/poc-3d.js` / `dev/lib/poc-view.js`, and disposes geometry, materials, controls and renderer before loading another GLB
    - Unit test (jsdom) for the pure parts: wish length validation message, version list behaviour
    - _Requirements: 8.1–8.10_

- [x] 14. Full mock flow and wrap-up
  - [x] 14.1 Write `tests/ai-pipeline/flow.test.js`
    - One run in Mock_Mode with the in-memory store: concept, front view only, "Paint 360° views" through `paintSides` (right/back/left in parallel; assert final state, not arrival order), one alteration giving a new version with a front view only, forge that first paints the missing sides, then four uploads, start and polling to `success`, GLB buffer starts with the glTF magic `0x46546C67`
    - Assert paint and forge requests and responses stay under 4.5 MB and zero network calls happen
    - _Requirements: 9.1, 9.7, 9.8_

  - [x] 14.2 Final check of mock mode and docs
    - Run `npm test` and `npm run build`; confirm all legacy tests still pass
    - Update `docs/pipeline-setup.md` with the final commands and `DEVLOG.md` with a summary stating what is mocked (all services) and not done (no real call made yet)
    - _Requirements: 9.12, 9.13_

- [x] 15. Checkpoint - Ensure all tests pass
  - Ensure `npm test` and `npm run build` pass, ask the user if questions arise.

- [x] 16. Real-call check (the owner runs it)
  - [x] 16.1 Write `scripts/real-call-check.mjs` and add a `real-check` script to `package.json`
    - The coding agent only writes the script and tests its logic with injected fakes (approval prompt, declines, step ordering, output redaction). The agent does not run it against real services
    - **The owner runs this script. At that moment Kiro states the cost of each step (1 text call, 1 image, 3 images, one Tripo task in credits) and asks the owner for approval.** Nothing real is called before the owner types explicit approval for that run
    - Flow: print planned steps and costs; wait for typed approval (decline or no answer means zero real calls and "run cancelled"); one text step through the real concept service (up to 4 text calls with the app's busy and invalid-output retries), then exactly one real front-view image call with `MOCK_AI` off for this run only (`.env.local` untouched); report whether the image model returned JPEG directly
    - Optional 3-view step, separately approved after showing its cost of 3 images: paint right, back and left with the front view as reference (answers Q4). If declined, failed, or any image is not a JPEG: no Tripo step, mark it "not run", no conversion, report format and size of a non-JPEG
    - Optional Tripo step, separately approved after showing its credit cost, only if four JPEG views exist: upload the four views, start one task, poll up to 300 s (timeout keeps the task id in the output); print exact credits used (balance before minus balance after, including frozen credits where reported) and GLB size in KB; these numbers become the confirmed forge cost in `src/ai/costs.js` after the owner agrees
    - At the end print answers for Q1 (GLB link downloadable by a browser, needs auth, or expires), Q3, Q4 and Q5, marking unknown ones "not revealed in this run"; print only pass or fail per service (text, image, Tripo); never print keys, tokens or service-account content
    - Apart from the text step's own retries, any real call that fails stops the run without retry and marks the remaining services "not run"
    - Text step runs through the real Concept_Service: follows the busy and invalid-output retries (up to 4 text calls), prints each retry, "answered by: <model id>" and the real text call count (replaces the old "exactly one text call" rule)
    - Flags: `--text-only` (only `GEMINI_API_KEY` and `TEXT_MODEL`, no image or Tripo client, one approval, others "not run (--text-only)"); `--use-fixture-concept` (skip Gemini, validate `fixtures/concept.json`, real Paint_Token, usual approvals); both together is an error with zero calls; flags read whether npm passes them through or keeps them as its own config
    - On failure print provider, HTTP status, provider error code and message; for non-HTTP failures per-attempt diagnostics (error type and message, `finishReason`, `blockReason`, empty `response.text`, parse error, failed schema fields, response length, first 80 characters, never the full response); all lines redacted; details stay in the check, visitor responses unchanged
    - Shell variables already set (non-empty) win over `.env` and `.env.local`; outputs saved in the git-ignored `real-check-output/<run start time>/`
    - The script runs locally, so `/api/health` shows full details. Every real image call counts against the global daily and monthly image caps like any other (1 image for the front view, 3 more for the optional 3-view step); if a cap is reached the run stops with the `limit_reached` message and marks the remaining services "not run"
    - _Requirements: 10.1–10.10, 8.9, 6.4, 6.15, 9.18_

## Notes

- Tasks marked with `*` are optional property tests and can be skipped for a faster MVP. Core unit tests are required.
- `@upstash/redis` (task 5.4) and `@google/genai` (task 10.1, only if missing) are the only dependencies to add, and each needs the owner's confirmation at install time. No image library is added.
- Task 16.1 is the only place a real service is called, and only when the owner runs it and approves the costs.
- Each task references the requirements it covers; property tests reference the design's Properties 1–17.
- Default limits (visitor, IP, 25 images per day, 120 per month, 2 Tripo tasks per day, 8 uploads per IP) live in code through `parseNonNegativeInt`; `.env.example` holds empty values.
- After a concept or alteration only the front view is painted; the other three views are painted on demand by "Paint 360° views" or Forge in 3D.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "2.1"] },
    { "id": 1, "tasks": ["1.2", "2.2", "2.3", "3.1"] },
    { "id": 2, "tasks": ["1.3", "2.4", "3.2", "4.1", "5.1"] },
    { "id": 3, "tasks": ["3.3", "4.2", "5.2"] },
    { "id": 4, "tasks": ["5.3", "5.4", "7.1", "7.2"] },
    { "id": 5, "tasks": ["7.3", "8.1", "9.1"] },
    { "id": 6, "tasks": ["8.2", "9.2", "9.3", "10.1"] },
    { "id": 7, "tasks": ["12.1"] },
    { "id": 8, "tasks": ["12.2", "12.4"] },
    { "id": 9, "tasks": ["12.3", "12.4"] },
    { "id": 10, "tasks": ["13.1"] },
    { "id": 11, "tasks": ["14.1"] },
    { "id": 12, "tasks": ["14.2"] },
    { "id": 13, "tasks": ["16.1"] }
  ]
}
```
