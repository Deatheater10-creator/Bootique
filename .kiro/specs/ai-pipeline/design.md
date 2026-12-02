# Design Document

## Overview

The pipeline is three serverless functions plus a shared `_lib` layer:

1. `api/concept.js` — wish (or wish + current + alteration) → Concept JSON + Paint_Token (Gemini text, `TEXT_MODEL`).
2. `api/paint.js` — Concept + Paint_Token + view → one View_Image (Vertex AI image model, `IMAGE_MODEL`).
3. `api/forge.js` + `api/forge-status.js` — four View_Images → Tripo task → GLB.
4. `api/health.js` — reports Mock_Mode, Counter_Store kind and `imagesEnabled` to everyone, and the Upstash variable pair and which env vars are set only in Mock_Mode or to local callers.

Everything above the HTTP boundary is pure, injectable functions in `api/_lib/`, so the whole
pipeline except the actual network calls is tested with `node --test` + `fast-check` in Mock_Mode,
with zero real network access. `src/ai/` mirrors the same contracts for the browser, and
`dev/pipeline.html` is a plain, unstyled page that exercises all three stages end to end.

## Architecture

```mermaid
flowchart TD
  subgraph Browser
    TP[dev/pipeline.html]
    CH[src/ai/*.js Client_Helpers]
  end
  subgraph Vercel Functions
    C[api/concept.js]
    P[api/paint.js]
    F[api/forge.js]
    FS[api/forge-status.js]
    H[api/health.js]
  end
  subgraph Shared lib api/_lib
    SCHEMA[schema.js]
    TOKEN[token.js]
    LIMIT[limiter.js]
    STORE[store.js]
    GEMINI[gemini.js]
    IMAGE[image.js]
    TRIPO[tripo.js]
    ERR[errors.js]
    MOCK[mock.js]
    ENV[env.js]
  end
  TP --> CH --> C & P & F & FS & H
  C --> SCHEMA & TOKEN & LIMIT & GEMINI & ERR & MOCK
  P --> TOKEN & LIMIT & IMAGE & ERR & MOCK
  F & FS --> LIMIT & TRIPO & ERR & MOCK
  LIMIT --> STORE
  STORE -->|env vars set| UpstashRedis[(Upstash Redis)]
  STORE -->|else| MemoryMap[(in-memory Map)]
  GEMINI -->|MOCK_AI=1| MOCK
  IMAGE -->|MOCK_AI=1| MOCK
  TRIPO -->|MOCK_AI=1| MOCK
```

Each handler is a thin adapter: parse request → call pure `_lib` functions → map result/error to
HTTP. This keeps `node --test` able to call the same `_lib` functions directly, and keeps handlers
small per the `structure.md` rule ("prompts and schemas live in `api/_lib/`, not inside handlers").

## Module layout

```
api/
  concept.js  paint.js  forge.js  forge-status.js  health.js
  _lib/
    env.js          # reads/validates env vars, never logs values
    errors.js       # Friendly_Error + Busy_Error builders, error codes
    schema.js        # Concept JSON Schema + validate()
    prompts.js        # system instruction + prompt templates (from ai-pipeline.md)
    token.js        # Paint_Token sign/verify (HMAC)
    store.js        # Counter_Store interface: memory.js, upstash.js, selectStore()
    limiter.js        # check/commit/release for visitor, IP, global
    gemini.js        # text model client (real + mock branch), API version v1beta
    concept-json-schema.js  # responseJsonSchema sent to Gemini (keys, types, array sizes)
    image.js        # image model client (real + mock branch)
    tripo.js        # upload/start/status/balance client (real + mock branch)
    mock.js        # fixture loading + mock delay/progress helpers
    ip.js          # extract Visitor_IP from headers; isLocalRequest(req) for /api/health
src/ai/
  client.js        # shared fetch wrapper, Visitor_Id, abort handling
  concept.js  paint.js  forge.js
  costs.js       # cost labels: concept/alteration 1 image, 360° 3 images, forge 3 images if sides missing + "about 20–55 credits"
  jpeg.js        # pure convertIfNeeded(image, convert) + size check
fixtures/
  concept.json  view-front.jpg  view-right.jpg  view-back.jpg  view-left.jpg  model.glb
dev/
  pipeline.html  pipeline.js
tests/
  ai-pipeline/
    schema.test.js  token.test.js  limiter.test.js  mock-delay.test.js
    concept.test.js  paint.test.js  forge.test.js  jpeg.test.js  flow.test.js
docs/
  pipeline-setup.md
scripts/
  real-call-check.mjs   # Requirement 10
```

## Research findings

### Confirmed (with sources)

| Area | Finding | Source |
|---|---|---|
| Tripo base URL / auth | `https://openapi.tripo3d.ai/v3`, header `Authorization: Bearer {api_key}` on every call. | [Multiview to 3D Model](https://developers.tripo3d.ai/en/docs/generation-multiview-to-model/standard) |
| File upload | `POST` (multipart `file`) to the upload endpoint → `{ code:0, data:{ file_token } }`. Images: JPEG/PNG, max 20 MB. | [File Upload](https://developers.tripo3d.ai/en/docs/files) |
| multiview_to_model inputs | `inputs` takes one of three mutually-exclusive forms. We use **view-key**: array of `{front\|left\|back\|right: file_token}` objects; "Order does not matter; the server canonicalizes to `[front, left, back, right]`." Front cannot be omitted; at least 2 images required. | [Multiview to 3D Model](https://developers.tripo3d.ai/en/docs/generation-multiview-to-model/standard) |
| Legacy positional form | Older docs describe exactly 4 positional strings `[front, left, back, right]`, `""` to skip. Both forms exist; view-key is "recommended" per the current docs. | [Multiview to model (H3)](https://docs.tripo3d.ai/model-generation/multiview-to-model-v3-0-v3-1.html), [Multiview to 3D Model](https://developers.tripo3d.ai/en/docs/generation-multiview-to-model/standard) |
| model_version / credit cost | `model` required; `v3.1-20260211` recommended, `v3.0-20250812` stable, `v2.5-20250123` balanced. Pricing page lists Multiview to 3D at 20–30 credits (exact figure depends on options); `texture:false` saves 10 credits (older H3 page). | [Multiview to 3D Model](https://developers.tripo3d.ai/en/docs/generation-multiview-to-model/standard), [Tripo Developers pricing](https://developers.tripo3d.ai/en) |
| Lighter-GLB options | `texture:false` (cheaper, no textures) and `compress:"geometry"` (meshopt-style compression) both reduce output size; `face_limit` caps polycount; `quad:true` forces FBX output (not usable for our GLB path). | [Multiview to 3D Model](https://developers.tripo3d.ai/en/docs/generation-multiview-to-model/standard) |
| Task status | `GET` task query returns `status` (`queued`\|`running`\|`success`\|`failed`\|`cancelled`), `progress` (0-100), `output.model_url` (and `rendered_image_url`) only on success, `error_code`/`error_message` on failure. `banned`/`expired` show as `failed`. | [Task Query](https://developers.tripo3d.ai/en/docs/task-query) |
| Poll interval / timeout | Tripo recommends polling every 1-2s with a bounded max wait (they suggest ~5 minutes); we poll from the browser every 3s (Requirement 7.4) and give up after 300s (Requirement 10.7). | [Task lifecycle](https://developers.tripo3d.ai/fr/docs/task-lifecycle) |
| Model URL expiry | "Model URLs expire after 5 minutes. Download immediately after the task succeeds." Confirms Q1's need for an immediate browser download attempt. | [Quick Start](https://developers.tripo3d.ai/en/docs/quick-start) |
| Balance endpoint | `GET /v3/account/balance` → `{ code:0, data:{ balance, frozen } }`, decimals with 2 places. | [Account](https://developers.tripo3d.ai/en/docs/account), [Billing (es)](https://developers.tripo3d.ai/es/docs/billing) |
| Credit freeze model | Credits are frozen at task creation, deducted on success, released on failure/cancel — matches Requirement 6.8 (release counts on failure) applied to Tripo credits too. | [Billing (es)](https://developers.tripo3d.ai/es/docs/billing) |
| Error envelope | Errors: `{ code, message, suggestion }`; HTTP 429 is used for code 1007 (rate limit) and 2000 (generation limit); HTTP 403 for 2010 (insufficient credit). | [Errors](https://docs.tripo3d.ai/get-started/errors-and-error-handling.html) |
| Response envelope | Successful responses wrap data as `{ code: 0, data: {...} }`. | [File Upload](https://developers.tripo3d.ai/en/docs/files), [Account](https://developers-staging.tripo3d.ai/en/docs/account) |
| @google/genai image config | `ImageConfig.outputMimeType` and `outputCompressionQuality` exist and are documented as "not supported in Gemini API" — i.e. they are Vertex-AI-only fields, which matches our Vertex AI usage. `aspectRatio` supports `"3:4"` directly (ai-pipeline.md's required ratio). | [ImageConfig](https://googleapis.github.io/js-genai/release_docs/interfaces/types.ImageConfig.html) |
| Vercel body limit | Request and response bodies on standard Vercel Functions are capped at 4.5 MB (a 20 MiB beta exists but is not assumed here). | [Vercel Functions Limits](https://vercel.com/docs/functions/limitations), [FUNCTION_PAYLOAD_TOO_LARGE](https://vercel.com/docs/errors/function_payload_too_large) |
| Vercel max duration | Hobby plan: 300s is both the default and the maximum function duration. | [Vercel Functions Limits](https://vercel.com/docs/functions/limitations) |
| Client IP header | Vercel sets `x-forwarded-for` (and `x-real-ip`) from the real client and "overwrites" any value a caller tries to spoof — safe to trust server-side. | [Request headers](https://vercel.com/docs/headers/request-headers) |
| `vercel dev` + Vite | `vercel dev` replicates the Vercel deployment locally (serves both the Vite build output and `/api/*` functions) once the project is linked (`vercel link`) or run unlinked for zero-config detection. | [vercel dev](https://vercel.com/docs/cli/dev), [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite) |
| Upstash env var names | The Vercel Marketplace Upstash integration injects `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` (confirmed current names); some older Vercel KV integrations instead/also inject `KV_REST_API_URL` / `KV_REST_API_TOKEN` pointing at the same database. We read both pairs and prefer `UPSTASH_REDIS_REST_*` (Q7). | [Upstash Vercel integration](https://upstash.com/docs/redis/howto/vercelintegration), [Next.js + Redis tutorial](https://upstash.com/docs/redis/tutorials/nextjs_with_redis) |
| Atomic counters | `INCR` on a key followed by `EXPIRE key ttl NX` (set TTL only if the key has none yet) is the standard atomic fixed-window counter pattern — first request in the window starts the clock, later ones leave it alone. | [Redis rate limiting in Go](https://dev.to/yusufihsangorgel/redis-rate-limiting-in-go-incr-the-expiry-race-and-a-limiter-core-that-knows-nothing-about-redis-52h3), [Where's the race condition in MULTI;INCR;EXPIRE NX](https://stackoverflow.com/questions/69548526/wheres-the-race-condition-in-multi-incr-expire-nx-exec) |
| @google/genai API version | The installed @google/genai 3.6.1 defaults AI Studio clients to API version `v1`, where preview models answer 404, so `gemini.js` sets `v1beta` explicitly (Q10). Found in the real-call check. | Real-call check output |

### To confirm in the real-call check (Requirement 10) — never guessed in code

- **Exact credit cost** of our specific `multiview_to_model` call (texture on/off, our chosen model_version) — the docs give 20–30 credits for standard multiview and the owner saw 55 credits for HD on Tripo's pricing. The Test_Page label is "about 20–55 credits" (`src/ai/costs.js`) until the check prints the exact credits used (balance before − balance after, accounting for `frozen`), read via `/api/forge-status?balance=1`.
- **Whether `IMAGE_MODEL` on Vertex AI actually returns JPEG** when `outputMimeType: "image/jpeg"` is requested, since the SDK type exists but behavior is model-specific (Q5).
- **Whether `IMAGE_MODEL` accepts a reference image** for the right/back/left views (Q4).
- **Whether the Tripo GLB `output.model_url` can be fetched directly by a browser** (CORS, auth, and whether it survives past the stated 5-minute expiry in practice) (Q1).
- **Exact Upstash env var pair present** in this Vercel project once the integration is added (Q7) — code supports both naming conventions; the check's `/api/health` output states which pair was found.
- Any Tripo error code not in the table above encountered live.

## Components and Interfaces

### `api/_lib/env.js`
- `isMockMode()` → `process.env.MOCK_AI === '1'`.
- `requireEnv(names[])` → returns `{ ok: true }` or `{ ok: false, missing: [name] }`. Never includes values.
- `getUpstashVarPair()` → `'UPSTASH_REDIS_REST'` when `UPSTASH_REDIS_REST_URL` and `_TOKEN` are both set, else `'KV_REST_API'` when `KV_REST_API_URL` and `_TOKEN` are both set, else `null`. Names only, never values.
- `getStoreKind()` → `'upstash'` when `getUpstashVarPair()` is not `null`, else `'memory'`.
- `/api/health` response shape is described under `api/health.js` below.
- `listEnvStatus()` → `{ [name]: boolean }` for every name in `.env.example`, for `/api/health`.

### `api/_lib/ip.js`
- `getVisitorIp(req)` → first address in `x-forwarded-for` (or `x-real-ip`), or `'unknown'` (Requirement 6.11).
- `isLocalRequest(req)` → true when the client IP is `127.0.0.1`, `::1` or `::ffff:127.0.0.1`, or the `Host` header (port stripped) is `localhost` or `127.0.0.1`. On Vercel the Host header is the deployment host and the IP comes from Vercel, so remote callers never match. The real-call check runs locally with `vercel dev`.

### `api/health.js`
- When Mock_Mode is on, or `isLocalRequest(req)` is true: `{ mockMode, storeKind, imagesEnabled, upstashVarPair, env: listEnvStatus() }` (Requirement 1.4).
- Otherwise (Mock_Mode off and not local): `{ mockMode, storeKind, imagesEnabled }` only (Requirement 1.8). `imagesEnabled` is `true` unless `IMAGES_ENABLED` is `0` or `false`.
- With a missing `.env.local` the local response reports every variable as not set, Mock_Mode off and `storeKind` `memory`, and the handler does not crash (Requirement 1.7). No response ever contains a value.

### `api/_lib/errors.js`
```js
// FriendlyError(code, message, httpStatus, extra?) — serializes to { code, message, ...extra }
export const CODES = {
  BAD_REQUEST: 'bad_request',        // 400
  INVALID_TOKEN: 'invalid_token',    // 403
  LIMIT_REACHED: 'limit_reached',    // 429
  BUSY: 'busy',                      // 429
  TIMEOUT: 'timeout',                // 504 (handler maps to a themed message)
  REFUSED: 'refused',                // 200 (not an HTTP error — part of Concept result)
  MISSING_ENV: 'missing_env',        // 500
  STORE_UNAVAILABLE: 'store_unavailable', // 503
  INTERNAL_ERROR: 'internal_error',  // 500
};
```
Every handler catches `FriendlyError` and writes `{ code, message, ...extra }` with the matching
HTTP status; any other thrown error becomes a generic `FriendlyError` with no raw text or stack
leaked to the client (logged server-side only).

### `api/_lib/schema.js`
`validateConcept(obj)` → `{ valid: true, concept }` or `{ valid: false, errors: string[] }`, checked
against the `Concept` shape in `ai-pipeline.md`. `serializeConcept`/`parseConcept` round-trip through
`JSON.stringify`/`JSON.parse` plus `validateConcept`.

### `api/_lib/token.js` — Paint_Token

Format: base64url(payload) + `.` + base64url(HMAC-SHA256(payload, TOKEN_SECRET)), where payload is
`{ id, conceptHash, exp, remaining }` as compact JSON. `conceptHash` is `sha256` of the canonical
(stable-key-order) JSON of the Concept.

- `issueToken(concept, { secret, now })` → signs a fresh token, `remaining = 6`, `exp = now + 1h`.
- `verifyToken(token, concept, { secret, now })` → `{ valid: true, payload }` or
  `{ valid: false, reason }` (`malformed`, `bad_signature`, `expired`, `concept_mismatch`, `exhausted`).
  Signature comparison uses Node's `crypto.timingSafeEqual` (constant-time) on equal-length buffers;
  unequal lengths short-circuit to `false` without a timing-sensitive compare of partial data.
- `decrementToken(token, { secret, now })` → re-signs the same payload with `remaining - 1`, returned
  to the caller; `api/paint.js` stores the *new* token's remaining count in the Counter_Store keyed by
  token `id` (not by re-issuing a new token to the client — the client keeps the same literal token
  string; the Paint_Service tracks remaining calls server-side in the Counter_Store under
  `token:{id}:remaining`, seeded to 6 when first seen, so a stolen/replayed token cannot reset its
  own counter by discarding the response).
- In Mock_Mode with empty `TOKEN_SECRET`, sign/verify use the fixed string
  `"mock-dev-secret-do-not-use-in-prod"` (Requirement 2.6); outside Mock_Mode this value is explicitly
  rejected even if somehow presented (Requirement 2.7, 3.9's test in Requirement 9.4).

### `api/_lib/store.js` — Counter_Store

```js
// Interface (both implementations satisfy this):
// incrWithLimit(key, limit, ttlSeconds) -> { allowed: boolean, value: number }  (atomic)
// decr(key) -> void   // release on failure
// get(key) -> number
// set(key, value, ttlSeconds) -> void
// health() -> Promise<boolean>  // used by /api/health and by the limiter's fail-closed check
```
- `memory.js`: a `Map<string, {value, expiresAt}>` guarded by a module-level mutex-free counter
  (Node has no real concurrency within one function invocation, so a plain object suffices); lazily
  evicts expired keys on read.
- `upstash.js`: thin wrapper over `@upstash/redis`'s REST client. `incrWithLimit` runs
  `INCR key` then, only when the returned value is `1`, `EXPIRE key ttl NX` — this is the atomic
  fixed-window pattern from the research table. If the post-increment value exceeds `limit`, the
  caller (limiter) treats the action as not allowed and calls `decr` to undo its own increment
  (Requirement 6.8); the key's TTL is untouched by `decr`.
- `selectStore()` picks `upstash` when `getStoreKind() === 'upstash'`, else `memory`. If Upstash is
  selected but a call throws or times out, the limiter surfaces `store_unavailable` and makes no
  external AI call (Requirement 6.10) — it does NOT silently fall back to memory, since that would
  let the per-visitor/IP/global caps reset unexpectedly.

### `api/_lib/limiter.js`

```js
// countConceptRequest(visitorId) -> { ok: true } | { ok:false, scope:'visitor' }   // never released
// checkAndReserve(kind, visitorId, ip) -> { ok: true } | { ok:false, scope: 'visitor'|'ip'|'global' }
// release(kind, visitorId, ip) -> void   // undo a successful reserve after a downstream failure
// checkOnly(kind, visitorId, ip) -> { ok: true } | { ok:false, scope:'visitor'|'ip' }  // reads, never increments (forge upload)
// countUpload(ip) -> { ok: true } | { ok:false, scope:'ip' }   // never released
// reserveImageCall() -> { ok: true } | { ok:false, scope:'global' }   // daily + monthly image caps
// releaseImageCall() -> void                                          // decrements both
// reserveForgeTask() -> { ok:true } | { ok:false, scope:'global' }   // global Tripo daily cap
```
`kind` is `'new_costume' | 'alteration' | 'forge'`. `checkAndReserve` reads the day bucket
(`YYYY-MM-DD` UTC) and calls `incrWithLimit` for the visitor key and the IP key; if either reports
`allowed:false` it calls `decr` on whichever one(s) it already incremented and returns the first
scope that failed (visitor checked first, per Requirement 9.5's example "visitor under limit, IP at
limit" — IP is reported as the failing scope). All limit/cap numbers come from env with defaults per
Requirement 6.1/6.2, parsed by the same `parseNonNegativeInt(value, default)` helper used for mock
delays (Requirement 6.3, shared with Requirement 2.4).

**Global image caps (Requirements 6.4, 6.15).** `LIMIT_IMAGES_PER_DAY` (default 25) applies to
`global:images:{day}` and `LIMIT_IMAGES_PER_MONTH` (default 120) to `global:images_month:{YYYY-MM}`
(the UTC month, TTL about 32 days). `reserveImageCall()` runs `incrWithLimit` on the day key; if
that reports not allowed it calls `decr` on the day key and fails. Otherwise it runs `incrWithLimit`
on the month key; if that reports not allowed it calls `decr` on both keys and fails. The two
steps are separate store calls, not a transaction, which is accurate enough for caps this small.
`releaseImageCall()` decrements both keys. A failed reservation returns scope `global` and leaves
both counters as they were; the error builder turns scope `global` on an image call into the
message "the boutique is closed tonight". `reserveForgeTask()` uses `global:forge:{day}` with
`LIMIT_TRIPO_TASKS_PER_DAY` (default 2).

**Upload cap (Requirement 6.16).** `countUpload(ip)` increments `ip:{ip}:uploads:{day}` against
`LIMIT_UPLOADS_PER_IP` (default 8), is called after request validation and before any Tripo call,
and is never released. `checkOnly('forge', ...)` reads the visitor and IP forge counters and
rejects when either is already at its limit, without incrementing (Requirement 6.6).

### `api/_lib/gemini.js`, `image.js`, `tripo.js`

Each exports a real implementation (constructed lazily, only when `isMockMode()` is false, so
missing keys never throw during module load) and is swapped for `_lib/mock.js` fixtures by the
handler, not by the lib module itself — handlers decide once, at the top, based on `isMockMode()`,
which keeps the "zero network calls in Mock_Mode" guarantee easy to audit (Requirement 2.6, tested
by Requirement 9.1/9.2 failing any test that reaches a real fetch).

`gemini.js` sets the API version `v1beta` explicitly (Q10) and sends a `responseJsonSchema` from
`concept-json-schema.js`; the prompt also names the exact keys. `schema.js` stays the authority
for word counts, hex format and content rules. Model IDs come from `TEXT_MODEL` and the optional,
server-only `TEXT_MODEL_FALLBACK` (listed in `.env.example` as `gemini-3.5-flash-lite`); the only
model-ID variables are `TEXT_MODEL`, `TEXT_MODEL_FALLBACK`, `IMAGE_MODEL`, `CF_IMAGE_MODEL` and
`TRIPO_MODEL_VERSION`.

`image.js` requests `imageConfig: { outputMimeType: 'image/jpeg', aspectRatio: '3:4' }` on every
call; the response is inspected for the mime type actually returned and `jpeg` is set accordingly
— the server never converts (Requirement 4.5, 5a/Q5).

`tripo.js` encodes the view-key `inputs` form (`[{front:tok},{left:tok},{back:tok},{right:tok}]`),
`model: process.env.TRIPO_MODEL_VERSION` (read from env only; the default `v3.1-20260211` lives
in `.env.example`, never in code), non-HD settings (no HD/ultra options), `texture: true` unless
`TRIPO_LIGHT_GLB === '1'`, in which case `texture: false, compress: 'geometry'`.

### `scripts/real-call-check.mjs` (Requirement 10)

- The text step goes through the real Concept_Service, so it follows the busy and invalid-output retries (up to 4 calls) and prints each retry, "answered by: <model id>" and the number of real text calls.
- `--text-only` runs only the text step (needs only `GEMINI_API_KEY` and `TEXT_MODEL`, creates no image or Tripo client, one approval, image and Tripo "not run (--text-only)"). `--use-fixture-concept` skips Gemini, validates `fixtures/concept.json`, issues a real Paint_Token and continues with the usual approvals. Both together is an error with zero calls. Flags are read from `process.argv` and from npm's own config, because Windows PowerShell piping drops the `--`.
- On failure it prints provider, HTTP status, provider error code and message; for non-HTTP failures it adds per-attempt diagnostics (error type and message, `finishReason`, `blockReason`, empty `response.text`, JSON parse error, failed schema fields, response length, first 80 characters, never the full response). These details travel as non-enumerable properties on the error and are never serialised, so visitor responses are unchanged.
- Every printed line is redacted: env secret values, URL query strings, `key=`/`token=`/`sig=` parameters, Bearer tokens, `AIza…` keys and long token-like strings.
- Variables already set (non-empty) in the shell win over `.env` and `.env.local`. Outputs go to the git-ignored `real-check-output/<run start time>/`.

### `api/_lib/mock.js`

- `mockDelay(stage)` → reads `MOCK_DELAY_CONCEPT_MS` / `_VIEW_MS` / `_FORGE_MS` through
  `parseNonNegativeInt`, `await`s that many ms (0 → no delay, immediate resolve).
- `mockProgress(startedAt, now, totalMs)` → `Math.min(100, Math.floor(100 * (now - startedAt) / totalMs))`,
  clamped so it never decreases when called with non-decreasing `now`.
- `loadFixture(name)` reads from `fixtures/` once and caches the buffer.

### `api/concept.js`

1. Parse body. Validate wish/alteration lengths (trim first) → 400 `bad_request` with no model call and no counter change.
2. `limiter.countConceptRequest(visitorId)` (Req 6.12) → 429 `limit_reached`, scope `visitor`, no model call, if the cap (default 15, `LIMIT_CONCEPT_REQUESTS_PER_VISITOR`) is exceeded. This count is never released, for any outcome below.
3. Mock_Mode: if `TOKEN_SECRET` is empty, use the fixed dev secret. Real mode:
   `requireEnv(['GEMINI_API_KEY','TEXT_MODEL','TOKEN_SECRET'])` → `missing_env`, no external call;
   the dev secret is never used or accepted.
4. `limiter.checkAndReserve('new_costume'|'alteration', visitorId, ip)` → 429 `limit_reached` if not ok.
5. Call `gemini.generateConcept(...)` (or `mock.loadFixture('concept.json')` after `mockDelay`).
   Busy rule: on HTTP 503 or 429 from Gemini, wait about 2 s and retry the same model once; if still busy and `TEXT_MODEL_FALLBACK` is set, one try with that model; then release the new_costume/alteration reservation and return `busy` (Requirement 2.9).
   On invalid JSON/schema failure → retry once on the same model, never the fallback (2 calls for invalid output) → still invalid → release
   the reservation, return a Friendly_Error ("the costume could not be designed"). A busy retry does not use up the invalid-output retry.
   One deadline (`CONCEPT_TIMEOUT_MS`, default 30 s) covers the whole request, so it makes at most 4 model calls.
6. If `concept.refused` → release the new_costume/alteration reservation for both Visitor_Id and Visitor_IP (Req 6.13), leave the concept-request count unchanged, return the refusal reason and `alternative_wish` with no token and no retry.
7. Else `token.issueToken(concept, {secret, now})`, seed `token:{id}:remaining = 6` in the store, and
   return `{ concept, paintToken }`.

### `api/paint.js`

1. Validate `view`, Concept shape, optional `alteration` length, optional reference image
   JPEG/size → 400 on failure, no model call.
2. `token.verifyToken(...)` against the posted Concept; check `token:{id}:remaining > 0` in the
   store → `invalid_token`/403 on any failure, no counter change (Requirement 4.6).
3. `limiter.reserveImageCall()` (global daily and monthly image caps only, no visitor/IP counters, Requirements 6.4, 6.6). If either cap is hit, return `limit_reached` (429, scope `global`, message "the boutique is closed tonight") with no model call and no counter change (Requirement 6.15).
4. Decrement `token:{id}:remaining` by 1 before calling the image model (Requirement 4.7).
   The cap is checked before the token is decremented, so a capped request changes no counter
   and burns neither an image count nor one of the token's 6 calls.
5. Call `image.paint({view, concept, alteration?, referenceImage?})` (mock: `mockDelay('view')` then
   the matching fixture JPEG). Handle: safety refusal → `refused`-flavoured Friendly_Error
   ("the spirits won't sew that one"); 60s timeout → `timeout`; Google 429 → release the image-call
   reservation and the token decrement, return `busy`.
6. Convert to JPEG only if the model did not return one — but per the research table, the server
   never converts (Requirement 4.5); if `jpeg:false` the server returns it as-is and the *client*
   (`src/ai/jpeg.js`) converts before use.

### `api/forge.js` (upload) and (start)

Two sub-paths on one file, distinguished by body shape: `{ view, image }` (upload) vs.
`{ uploads: {front,right,back,left} }` (start) — matches Requirement 5's two-step flow without a
second endpoint, keeping module count small per the hackathon-lean constraint.

- Upload: validate view name + JPEG + ≤1MB (requests that fail validation are not counted) → `limiter.countUpload(ip)` (default cap 8 per IP per day, never released; exceeded → `limit_reached`, 429, scope `ip`, no Tripo call; Requirement 6.16) → `limiter.checkOnly('forge', visitorId, ip)` → `tripo.upload(image)` → `{ uploadRef }`. The forge limits are only
  checked here, not increased (Requirement 6.6); the increment happens at start.
- Start: validate exactly 4 distinct Upload_References → `limiter.checkAndReserve('forge', ...)` →
  `limiter.reserveForgeTask()` (global cap) → check Tripo balance via `tripo.balance()`, abort with
  Friendly_Error if below the documented per-task cost or unreadable (releasing both reservations)
  → `tripo.startMultiviewTask(uploadRefs, { lightGlb: TRIPO_LIGHT_GLB === '1' })` → `{ taskId }`.

### `api/forge-status.js`

`GET ?taskId=...` → `tripo.status(taskId)` → `{ status, progress, balance }`; `GET ?balance=1` →
`{ balance }` only. Unknown/missing id → Friendly_Error, no status (Requirement 5.7). On success,
include `{ modelUrl, sizeBytes, tooLargeForFunction: sizeBytes > 4*1024*1024 }` (Requirement 5.9).

### `src/ai/*.js` (Client_Helpers)

- `client.js`: `getVisitorId()` (localStorage, falls back to an in-memory module-level string if
  `localStorage` throws/is unavailable), `postJSON(path, body, {signal})` same-origin fetch wrapper
  that throws a normalized `{code, message}` error for network failures or non-Friendly_Error bodies.
- `concept.js`: `createConcept(wish, {signal})`, `alterConcept(current, alteration, paintToken, {signal})`.
- `paint.js` exports two functions. `paintFront({concept, paintToken, frontImage?, alteration?, onView, convert, signal})` requests only the front view (new, or edited when `alteration` and `frontImage` are given), calls `onView('front', img)`, and throws on failure (Requirements 4.4, 7.2, 7.6).
  `paintSides({concept, paintToken, frontImage, missing, onView, onViewError, convert, signal})` fires one request per name in `missing` (a subset of `right`/`back`/`left`) in parallel with
  `Promise.allSettled`, using `frontImage` as reference and calling `onView`/`onViewError` per settlement, independent of arrival order. One failed view is retried by calling it with `missing: [view]` and the same token
  (Requirements 7.2, 7.3, Property 10). Each image is piped through `jpeg.js`'s
  `ensureJpeg(image, convertFn)` before `onView` fires (Requirements 7.9, 7.10).
- `forge.js`: `forgeCostume({concept, paintToken, views, onView, onViewError, onProgress, convert, signal})` — if any of right/back/left is missing it first calls `paintSides` for them (Requirement 7.4), then makes 4 sequential upload calls, then start,
  then `setInterval`-free recursive `setTimeout` poll every 3000ms calling `onProgress(percent)`,
  stopping on `success`/`failed` or abort.
- `jpeg.js`: `export function ensureJpeg(image, convert)` — pure except for calling the injected
  `convert` (a `(blob) => Promise<Blob>` using a canvas in real use, a stub in tests); returns the
  original image untouched when `image.jpeg === true`.

### `dev/pipeline.html` / `pipeline.js`

Behaviour (Requirements 8.1, 8.4, 8.9): on load the page calls `/api/health` (5 s timeout) and
shows Mock_Mode on, off or "unknown", and "unknown" for any detail the response leaves out (a
remote caller with Mock_Mode off gets only `mockMode`, `storeKind` and `imagesEnabled`). After a concept or
alteration the page calls `paintFront` and shows the front view only. A "Paint 360° views" button
calls `paintSides` for the missing sides. "Forge in 3D" calls `forgeCostume`, which paints missing
sides first. While Mock_Mode is off or unknown, each action shows its cost from `src/ai/costs.js`:
concept and front view 1 image, alteration 1 image, "Paint 360° views" 3 images, forge 3 images
when sides are missing (otherwise 0) plus "about 20–55 credits" of Tripo credits until the
real-call check records the exact figure.

Plain unstyled buttons/inputs/labels wired to `src/ai/*`; shows JSON + plain text concept, shows
each view `<img>` with `alt="{view} view"` as it arrives, a version list (`<select>` of prior
versions kept in a page-lifetime array), a Forge button that lazy-`import()`s a thin viewer wrapper
around `dev/lib/poc-3d.js`'s GLTFLoader/dispose pattern and `OrbitControls` usage already proven in
`dev/3d-poc.js` (reused, not reimplemented — the loader, controls construction/disposal and camera
fit logic are lifted into a small `dev/pipeline-viewer.js` that imports `distanceForZoom` from
`dev/lib/poc-3d.js` for the same zoom mapping, and a disposal routine that calls `.geometry.dispose()`
/ `.material.dispose()` on every mesh plus `controls.dispose()` and `renderer.dispose()` before
loading a new GLB, mirroring the pattern at `dev/3d-poc.js` lines 111-155 and the mesh/skeleton
disposal idioms in `dev/lib/poc-3d.js`).

## Data Models

```ts
type Concept = {
  refused: null | { reason: string, alternative_wish: string },
  name: string, tagline: string, wish_quote: string, why_this_is_you: string,
  palette: { name: string, hex: string }[],     // 3-5
  pieces: { name: string, material: string, colour: string }[], // 3-8
  visual_brief: string, safety_notes: string[],
  change_summary: string | null,
}

type PaintTokenPayload = { id: string, conceptHash: string, exp: number, remaining: number }

type ViewImage = { view: 'front'|'right'|'back'|'left', dataUrl: string, jpeg: boolean, bytes: number }

type ForgeStatus = {
  status: 'queued'|'running'|'success'|'failed',
  progress: number,                 // 0-100
  balance: number,
  modelUrl?: string, sizeBytes?: number, tooLargeForFunction?: boolean,
}

type FriendlyError = { code: string, message: string, [extra: string]: unknown }
```

Counter_Store keys (all `YYYY-MM-DD` UTC suffixed, TTL ~25h so a slow request near midnight still
expires):
`visitor:{id}:new:{day}`, `visitor:{id}:alt:{day}`, `visitor:{id}:forge:{day}`,
`visitor:{id}:concept_req:{day}` (cap from `LIMIT_CONCEPT_REQUESTS_PER_VISITOR`, default 15, never released),
`ip:{ip}:new:{day}`, `ip:{ip}:alt:{day}`, `ip:{ip}:forge:{day}`,
`ip:{ip}:uploads:{day}` (cap `LIMIT_UPLOADS_PER_IP`, default 8, never released),
`global:images:{day}` (cap `LIMIT_IMAGES_PER_DAY`, default 25), `global:forge:{day}` (cap
`LIMIT_TRIPO_TASKS_PER_DAY`, default 2), `token:{id}:remaining` (TTL 1h, matches token expiry).
`global:images_month:{YYYY-MM}` is suffixed with the UTC month, not the day (cap
`LIMIT_IMAGES_PER_MONTH`, default 120, TTL about 32 days).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a
system — essentially, a formal statement about what the system should do. Properties serve as the
bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Concept round-trip

For all valid `Concept` objects, serializing to JSON and parsing/validating again produces an
object deeply equal to the original.

**Validates: Requirements 3.10**

### Property 2: Wish length gate is exact

For all strings, the wish is accepted if and only if its trimmed length is between 1 and 500
characters inclusive; the function never calls the model for a rejected wish.

**Validates: Requirements 3.1, 3.7**

### Property 3: Alteration request pairing is exact

For all request bodies, an alteration request is accepted if and only if it has both `current` (a
valid Concept) and a non-empty `alteration` of at most 500 trimmed characters; any other
combination of present/absent/invalid `current`/`alteration` is rejected before any model call.

**Validates: Requirements 3.2, 3.8**

### Property 4: Concept generation retries at most once

For all sequences of model responses (valid or invalid JSON/schema), the Concept_Service makes at
most 2 model calls per request, succeeds if and only if one of the first two responses is schema-valid,
and never returns a token when it does not succeed.

**Validates: Requirements 3.4, 3.5**

### Property 5: Paint_Token validity is exactly its four conditions

For all tokens and concepts, `verifyToken` accepts the token if and only if it is well-formed, its
signature matches, it has not expired, its bound concept hash equals the hash of the given concept,
and its remaining-calls counter is greater than zero; any single violated condition alone is enough
to reject, and a rejection never changes any counter.

**Validates: Requirements 4.6, 9.4**

### Property 6: A token allows at most 6 paint calls

For all sequences of paint requests against one token, at most 6 of them are ever accepted, and the
7th and later are rejected with `invalid_token` regardless of their order or which views they request.

**Validates: Requirements 3.9, 4.7, 9.4**

### Property 7: Non-front paint requires a front image

For all paint requests whose `view` is not `front`, the Paint_Service rejects the request with no
model call whenever no front View_Image is supplied, and only ever calls the model when one is.

**Validates: Requirements 4.8**

### Property 8: View_Image size cap

For all images the Paint_Service or Forge_Service accepts as input or returns as output, the byte
size is at most 1,048,576 (1 MB) when the `jpeg` flag is (or is required to be) true, mirrored by
the client's `ensureJpeg`, which never stores or sends an image above that size.

**Validates: Requirements 4.5, 7.9, 7.11**

### Property 9: Canvas conversion is applied exactly when needed

For all images and injected `convert` functions, `ensureJpeg` calls `convert` if and only if
`image.jpeg === false`, returns the original object unchanged when `image.jpeg === true`, and
surfaces a per-view error (never storing/sending the result) whenever `convert` throws or returns
a result over 1 MB.

**Validates: Requirements 7.9, 7.10, 7.11**

### Property 10: Parallel side-view delivery is order-independent

For all subsets `missing` of right/back/left and all orderings in which the `paintSides` responses settle, the final set of delivered
views (via `onView`) and errors (via `onViewError`) is the same, and a failure of one view never
prevents the other two from being delivered.

**Validates: Requirements 4.4, 7.2, 7.3**

### Property 11: Limiter accepts at the limit, rejects at limit+1

For all per-visitor limits, per-IP limits and global caps, and for all sequences of that many
actions, the Nth action (N = limit) is accepted and the (N+1)th is rejected with `limit_reached`
naming the scope that was first exceeded; a visitor under their own limit but sharing an IP that is
at its limit is rejected with scope `ip`.

**Validates: Requirements 6.1, 6.2, 6.5, 6.7**

### Property 12: Limiter counters are exact and released on failure

For all accepted actions, both the visitor counter and the IP counter increase by exactly 1; for
all actions that are counted but whose downstream call then fails, the Limiter's release restores
both counters to their pre-reservation values.

**Validates: Requirements 6.5, 6.8, 6.13**

### Property 13: Day and month rollover reset counters

For all counters and any two UTC calendar days, a counter's value at the start of a new UTC day is
0 regardless of its value at the end of the previous day, and an action rejected at the old day's
limit is accepted again at the start of the new day under the same limit. For all pairs of
timestamps in different UTC months, `global:images_month:{YYYY-MM}` starts at 0 in the new month;
for timestamps in the same month but different days, the day rollover resets only the daily
counters and leaves the monthly image counter unchanged.

**Validates: Requirements 6.4, 6.14**

### Property 14: Mock delay parsing is total and defaulted

For all string/number/undefined inputs, the mock-delay parser returns a non-negative integer:
the input's integer value when it is a non-negative whole number, and the stage's documented
default otherwise (missing, empty, non-numeric, negative, or fractional).

**Validates: Requirements 2.3, 2.4, 6.3**

### Property 15: Mock forge progress is monotonic and bounded

For all non-decreasing sequences of poll times, the reported progress is a non-decreasing integer
in [0, 100], and it equals 100 only once the task is finished.

**Validates: Requirements 2.5**

### Property 16: Concept-request and upload caps are exact and never released

For all limits N and all sequences of validated concept requests from one visitor in one UTC day,
the first N are accepted and every later one is rejected with `limit_reached` (scope `visitor`)
and no model call; for all outcomes of an accepted request (success, refusal, model failure), the
concept-request count is not decreased. The same holds for the upload cap: for all limits M and
all sequences of validated upload requests from one Visitor_IP in one UTC day, the first M are
accepted and every later one is rejected with `limit_reached` (scope `ip`) and no Tripo call, no
outcome decreases the upload count, and requests that fail validation are not counted.

**Validates: Requirements 6.12, 6.16**

### Property 17: Global image caps are exact and counted together

For all daily caps D, monthly caps N and all sequences of image reservations, `reserveImageCall`
accepts a reservation if and only if both `global:images:{day}` is below D and
`global:images_month:{YYYY-MM}` is below N; each accepted reservation increases both counters by
exactly 1; each rejected reservation (whichever cap is hit first) leaves both counters unchanged
and returns scope `global`; and `releaseImageCall` after an accepted reservation restores both
counters.

**Validates: Requirements 6.4, 6.6, 6.15**

### Reflection on property redundancy

Several initially-separate properties were merged: a property about "paint token decrements by 1"
is subsumed by Property 6 (allows exactly 6 calls total, which already implies each accepted call
decrements by exactly 1 — tested directly by asserting the remaining count after each of N calls).
A property about "limiter increases visitor and IP counters separately" was merged into Property 12
rather than kept as two near-identical properties for visitor vs. IP. A property about "token
rejection doesn't change counters" was folded into Property 5 rather than stated separately, since
the no-side-effect clause is a restatement of the same "if invalid, reject" branch.

## Error Handling

| Code | HTTP | Trigger | Retry? | Counter effect |
|---|---|---|---|---|
| `bad_request` | 400 | malformed/out-of-range input, invalid view, non-JPEG/oversized upload | no | none (nothing reserved yet) |
| `invalid_token` | 403 | missing/forged/expired/mismatched/exhausted Paint_Token | no | none |
| `limit_reached` | 429 | per-visitor, per-IP or global cap hit (scope `visitor`, `ip` or `global`). Global image cap (daily or monthly) uses the message "the boutique is closed tonight" | no (client may wait until the next UTC day or month) | no counter changes: any increment taken by the failed check is undone |
| `busy` | 429 | Vertex AI, Cloudflare or Tripo answered 429, or Gemini text stayed 503/429 after the same-model retry and the optional fallback try | no (one friendly message) | any reservation made for this request is released |
| `timeout` | 504 | image model > 60s, Tripo start > 10s. The 300s Tripo task limit is not a server timeout: it applies only to the real-call check (Req 10.7), and the Test_Page gives up after 5 minutes (Req 8.8) | no | views already saved stay; the in-flight reservation is released |
| `refused` | 200 | model safety refusal (concept or paint) | no | concept: no token issued; paint: token call already decremented is **not** refunded (a refusal still consumed one of the 6 calls, since the model was in fact called) |
| `missing_env` | 500 | required env var absent while `MOCK_AI≠1` | no | none, no external call made |
| `store_unavailable` | 503 | Upstash unreachable | no | none, no external AI call made |
| `internal_error` | 500 | any thrown error that is not a FriendlyError | no | any reservation made for this request is released |

All handlers wrap their body in `try { ... } catch (e) { return sendFriendlyError(res, e) }`; only
`FriendlyError` instances produce their declared code. Any other error is logged server-side with
`console.error` (never including secret values) and returned as an HTTP 500 Friendly_Error with
code `internal_error` and a themed message ("something went bump in the server"), with no
internals leaked.

## Testing Strategy

**Unit tests** (`node --test`, one file per `_lib` module) cover: schema valid/invalid examples
(≥3 valid, ≥5 invalid per Requirement 9.3), the exhausted-token 7th-call example, the refusal
example, the missing-front-image example, the 429→busy example, the missing-env example, and the
Tripo non-JPEG-upload rejection example — each an EXAMPLE/EDGE_CASE per the acceptance-criteria
classification, not a property.

**Property tests** (`fast-check`, ≥100 runs each, one test per property above) cover Properties 1-17.
Each test is tagged with a comment:
`// Feature: ai-pipeline, Property N: <property title>`.
Expensive dependencies (the image/text/Tripo clients, the Upstash store) are replaced with
in-memory fakes or fast-check-generated fake sequences so every property test runs with zero
network access and finishes in milliseconds.

**Flow test** (`tests/ai-pipeline/flow.test.js`, EXAMPLE-style, Requirement 9.7): one full mock-mode
run — concept → front view only → `paintSides` for right, back, left in parallel (asserted order-independent by running it
with `Promise.all` and checking final state, not call order) → one alteration (front view only, new version) → forge (paints any missing sides first, then 4 uploads,
start, poll to `success`) → GLB buffer starts with the 4-byte glTF binary magic `0x46546C67`.

**Budget, upload and health tests** (Requirements 9.14, 9.15, 9.16, EXAMPLE-style plus Properties 16-17):
the defaults 25 per day, 120 per month and 2 Tripo tasks per day; the daily cap and the monthly cap
each accepted at the limit and rejected at limit+1 with `limit_reached`, 429, scope `global`, the
message "the boutique is closed tonight" and no image model call; the month rollover. The 9th
validated upload from one IP is rejected with scope `ip` and no Tripo call, an invalid upload is
not counted, and an upload checks but does not increase the forge counts. `/api/health` is called
with Mock_Mode off from 127.0.0.1, `::1`, `::ffff:127.0.0.1`, host `localhost` and host
`127.0.0.1` (full response), and from a remote IP with another host (exactly `mockMode`, `storeKind` and
`imagesEnabled`); no response contains a variable value.

**Network lockdown** (Requirement 9.1/9.2): `tests/helpers/` gets a new `no-network.mjs` helper that
monkey-patches global `fetch` (and Node's `http`/`https` `request`) to throw
`Error("network call to <host> blocked in tests")` unless the host is `localhost`/an injected fake;
imported by every test via the existing `register.mjs` hook or an explicit `import` at the top of
each AI-pipeline test file. `MOCK_AI`, the three `MOCK_DELAY_*` vars, and `TOKEN_SECRET` are forced
in `tests/helpers/env.mjs`, loaded the same way.

**Build order** (keeps `npm test` and `npm run build` green after every task):
1. `_lib/env.js`, `_lib/errors.js` (no deps) → unit tests.
2. `_lib/schema.js`, `_lib/token.js` → property tests 1-6.
3. `_lib/store.js` (memory only first) → `_lib/limiter.js` → property tests 11-13 and 16-17.
4. `_lib/mock.js` → property tests 14-15; fixtures added under `fixtures/`.
5. `api/health.js`, `api/concept.js` (mock branch only) → wire real Gemini branch behind
   `isMockMode()` guard (no owner-approved call made).
6. `api/paint.js` mock branch → real Vertex AI branch behind the guard.
7. `_lib/store.js` Upstash branch (owner approves `@upstash/redis` dependency here) →
   `api/forge.js` / `forge-status.js` mock branch → real Tripo branch behind the guard.
8. `src/ai/*` Client_Helpers + property tests 8-10.
9. `dev/pipeline.html`/`pipeline.js` wired to mock endpoints.
10. `scripts/real-call-check.mjs` (Requirement 10), run only on explicit owner approval.
11. `docs/pipeline-setup.md`, `DEVLOG.md` entries throughout.

Every step ends with `npm test` and `npm run build` passing before moving to the next.

## Resolved decisions

No open items remain. Each point below matches `requirements.md`.

1. **`TRIPO_MODEL_VERSION`** is read from the environment only. Its default `v3.1-20260211` lives in `.env.example`, not in code. Missing `TRIPO_MODEL_VERSION` or `TRIPO_API_KEY` with Mock_Mode off gives `missing_env` for forge and forge-status (Req 2.7).
2. **Upstash variable names (Q7).** Both pairs are read, `UPSTASH_REDIS_REST_*` first. `/api/health` reports `upstashVarPair` (Req 1.4, 6.9).
3. **Refused concept** releases the new_costume/alteration reservation for visitor and IP, and keeps the concept-request count (Req 3.6, 6.13).
4. **Refused paint** consumes one of the token's 6 calls and is not refunded (Req 4.10).
5. **Forge cost label** is the constant "about 20–55 credits" in `src/ai/costs.js` until the real-call check measures credits used (balance before minus balance after, `frozen` included) (Req 8.9, 10.6).
6. **Concept-request cap** (default 15 per visitor per day) is counted on every validated request and never released (Req 6.12).
7. **Tripo v3 `inputs`** view-key form is what requirements Q3 calls `files`. Task requests use non-HD settings by default; `TRIPO_LIGHT_GLB=1` adds `texture:false` and `compress:'geometry'`.
8. **Budget caps (Q9a).** Global image caps are 25 per day and 120 per month (UTC `YYYY-MM`), and Tripo tasks are capped at 2 per day. Reaching an image cap gives `limit_reached`, scope `global`, "the boutique is closed tonight" (Req 6.4, 6.15).
9. **On-demand views (Q9b).** Only the front view is painted after a concept or alteration. `paintSides` and Forge in 3D paint the rest (Req 4.4, 7.2, 7.4).
10. **Upload cap (Q9c).** `LIMIT_UPLOADS_PER_IP` defaults to 8 per IP per day, is counted after validation and is never released (Req 6.16).
11. **Health privacy (Q9d).** With Mock_Mode off, non-local callers of `/api/health` get exactly `mockMode`, `storeKind` and `imagesEnabled` (Req 1.8).
