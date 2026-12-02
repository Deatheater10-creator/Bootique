# Requirements Document

## Introduction

This spec covers the BOOtique back-end pipeline: wish to costume concept (Gemini text), concept to four painted views (Nano Banana), and four views to a 3D model (Tripo v3 API, `https://openapi.tripo3d.ai/v3`), plus browser helpers and a plain developer test page. Everything is built and tested in mock mode first, so no credits are spent. Website design, real pages, layout, animations and final wording belong to a later spec. The existing pages, styles, legacy code and legacy tests stay untouched.

Three design rules shape every requirement below:

- **Small payloads.** Every view is stored and sent as a JPEG of at most about 1 MB, and every API request and response stays under the Vercel 4.5 MB limit.
- **Protected paint.** `/api/concept` hands out a signed Paint_Token, and `/api/paint` refuses requests without a valid token that still has paint calls left.
- **Limits per visitor, per IP and global.** Counters live in Upstash Redis when it is configured, and in memory for local development and tests.

## Decisions

- **Q1. How the GLB reaches the browser (decided).** The browser first tries to download the GLB directly from the Tripo result link. If that does not work (blocked cross-origin, link needs authentication, or link expires), the fallback is to ask Tripo for a lighter GLB (lower detail or compressed settings, as the Tripo docs allow) so that it fits through a function. No blob storage is added. The real-call check reports which case applies.
- **Q2. Where usage counters live (decided).** The Upstash Redis free tier, added through the Vercel Marketplace, is the persistent Counter_Store. An in-memory store stays for local development and tests. The store is selected by whether the Upstash environment variables are set. The owner approves the one new dependency for the Upstash client; no other dependency is added by this spec.
- **Q3. Tripo documentation points (decided).** The design confirmed the Tripo v3 API (`https://openapi.tripo3d.ai/v3`, docs at developers.tripo3d.ai) endpoints for file upload, task creation (`multiview_to_model`, `files` in the order front, left, back, right), task status, balance and model versions, and records endpoints, field names, status values, `model_version` and lighter-GLB options in the design. The model version is read from `TRIPO_MODEL_VERSION` (default `v3.1-20260211` in `.env.example`). Forge uses non-HD settings by default. The credit cost is shown as "about 20–55 credits" until the real-call check (Requirement 10) measures the exact cost. No endpoint, field name or cost is guessed in code.
- **Q4. Image reference support on Vertex AI (decided).** Whether the model named in `IMAGE_MODEL` accepts a reference image is confirmed in the real-call check, using the right, back and left views.
- **Q5. JPEG encoding (decided).** The design first checks whether the image model can return JPEG directly and requests JPEG output. If it cannot, the browser converts the image to JPEG with a canvas before storing or sending a view. The server never converts images. No image library is added without asking the owner.
- **Q6. TOKEN_SECRET (decided).** The fixed development signing value is allowed only when `MOCK_AI` equals `1`.
- **Q7. Upstash variable names (decided).** The API reads the `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` pair, and the older `KV_REST_API_URL` and `KV_REST_API_TOKEN` pair that the Vercel Marketplace integration may inject. `/api/health` reports which pair was found. Per-IP defaults of 6/10/2 and fail-closed behaviour when Upstash is unreachable are approved.
- **Q8. Concept request cap and refusals (decided).** Every `/api/concept` request counts against a per-visitor daily cap (default 15) to protect the free Gemini quota, and that count is never released. A refused Concept does not use a daily new-costume or alteration slot. A refused paint call does use one of the Paint_Token's 6 calls.
- **Q9. Budget, on-demand views, upload cap and health privacy (decided).** (a) Every image model call counts against a global daily cap (`LIMIT_IMAGES_PER_DAY`, default 25) and a global monthly cap (`LIMIT_IMAGES_PER_MONTH`, default 120, monthly bucket is the UTC `YYYY-MM`); when either is reached `/api/paint` answers `limit_reached` with scope `global` and the message "the boutique is closed tonight". The global daily Tripo task cap is `LIMIT_TRIPO_TASKS_PER_DAY`, default 2. (b) After a concept or alteration only the front view is painted; right, back and left are painted on demand (the "360° views" action or Forge in 3D), and the Paint_Token still allows 6 paint calls. (c) Forge upload requests have a per-Visitor_IP daily cap `LIMIT_UPLOADS_PER_IP`, default 8, counted on every validated upload and never released. (d) Outside Mock_Mode, `/api/health` returns exactly `mockMode`, `storeKind` and `imagesEnabled` to any caller that is not localhost; the real-call check runs locally and still sees the full list.
- **Q10. Gemini text step (decided).** (a) Gemini text calls set API version `v1beta` explicitly, because the installed @google/genai 3.6.1 defaults AI Studio clients to `v1`, where preview models answer 404. (b) The call sends a `responseJsonSchema` (`api/_lib/concept-json-schema.js`) with the Concept keys, types and array sizes, and the prompt names the exact keys; `schema.js` stays the authority for word counts, hex format and content rules. (c) On HTTP 503 or 429 from Gemini, wait about 2 s and retry the same model once; if still busy and the optional server-only `TEXT_MODEL_FALLBACK` is set, try that model once; then answer `busy`. Invalid output gets one retry on the same model only, and a busy retry does not use it up. (d) One overall deadline (`CONCEPT_TIMEOUT_MS`, default 30 s) covers the whole request, so a request makes at most 4 model calls.

## Glossary

- **Pipeline**: The set of `/api` functions for concept, paint and forge.
- **API**: The Vercel serverless functions in `api/` (`concept.js`, `paint.js`, `forge.js`, `forge-status.js`, `health.js`).
- **Concept**: The JSON costume description defined in `.kiro/steering/ai-pipeline.md`.
- **Concept_Service**: The `/api/concept` function.
- **Paint_Service**: The `/api/paint` function.
- **Forge_Service**: The `/api/forge` (upload and start) and `/api/forge-status` functions together.
- **View**: One painted image of the costume, named `front`, `right`, `back` or `left`.
- **View_Image**: A View stored and sent as a JPEG of at most 1 MB (1,048,576 bytes).
- **Paint_Token**: A signed string issued by the Concept_Service for one concept or one alteration. It contains a token id, a hash of the Concept, an expiry of 1 hour after issue, and an allowance of 6 paint calls (4 views plus 2 retries). It is signed with HMAC using `TOKEN_SECRET`.
- **Mock_Mode**: The state where the environment variable `MOCK_AI` equals `1`. All services return fixture data and call no external service.
- **Fixtures**: The files in `fixtures/`: one concept JSON, four View_Images and one small GLB.
- **Limiter**: The server module that counts usage and refuses actions above the limits.
- **Counter_Store**: The storage interface behind the Limiter and the Paint_Token allowance counts. It has an Upstash Redis implementation and an in-memory implementation.
- **Visitor_Id**: An anonymous identifier for one visitor, with no account behind it.
- **Visitor_IP**: The client IP address that the API reads from the request headers on the server.
- **Upload_Reference**: The value Tripo returns for one uploaded View_Image, used to start a task. Its exact form is read from the Tripo docs in design.
- **Client_Helpers**: The browser modules in `src/ai/` that call the API.
- **Test_Page**: The developer page `dev/pipeline.html`.
- **Dev_Server**: The local process that serves the Vite site and the `api/` functions together.
- **Friendly_Error**: A JSON error with a themed, human-readable message and a machine-readable code, containing no raw error text or keys.
- **Busy_Error**: A Friendly_Error with code `busy` and HTTP 429, telling the visitor to try again in a minute.

## Requirements

### Requirement 1: Run the API locally

**User Story:** As the owner, I want the `/api` functions to run on my computer, so that I can develop and test the pipeline without deploying.

#### Acceptance Criteria

1. WHEN the owner runs the `package.json` script for local development, THE Dev_Server SHALL start the Vite site and the functions in `api/` using the Vercel CLI (`vercel dev`) and serve both from one local address printed in the terminal.
2. WHEN the Dev_Server is running and the owner opens a Vite page, THE Dev_Server SHALL answer requests from that page to `/api/*` on the same address, so the browser makes no cross-origin request.
3. THE Pipeline SHALL include a setup guide (`docs/pipeline-setup.md`) listing in order: installing the Vercel CLI, linking or skipping the Vercel project, copying `.env.example` to `.env.local`, setting `MOCK_AI=1`, starting the Dev_Server.
4. WHEN the owner requests `/api/health` WHILE Mock_Mode is on, or from localhost (client address 127.0.0.1 or `::1`, or host `localhost`), THE API SHALL return JSON within 1 second stating whether Mock_Mode is on (true/false), whether the Counter_Store in use is Upstash or memory, whether painting is switched on through `IMAGES_ENABLED` (`imagesEnabled`, true/false), which Upstash variable pair was found (`UPSTASH_REDIS_REST_*`, `KV_REST_API_*` or none), and, for each variable listed in `.env.example`, whether it is set (true/false), and SHALL NOT include any value.
5. IF `MOCK_AI` is unset or not equal to `1`, THEN THE API SHALL report Mock_Mode as off in `/api/health`.
6. IF the Vercel CLI is not installed, THEN THE setup guide SHALL give the exact install command and describe the fallback of testing handlers with `node --test` only.
7. IF `.env.local` is missing when the Dev_Server starts, THEN `/api/health` requested from localhost SHALL report every variable as not set, Mock_Mode as off and the memory Counter_Store, and THE API SHALL still respond without crashing.
8. IF Mock_Mode is off AND a request to `/api/health` is not from localhost, THEN THE API SHALL return exactly `mockMode`, `storeKind` and `imagesEnabled` (a true/false flag that says whether painting is switched on through `IMAGES_ENABLED`), with no per-variable list and no Upstash variable pair information.

### Requirement 2: Environment file, mock mode and shared errors

**User Story:** As the owner, I want a safe environment file, a mock mode and one consistent way of reporting service trouble, so that everything works without spending credits or exposing keys.

#### Acceptance Criteria

1. THE project SHALL contain a committed `.env.example` listing every variable named in `tech.md` (`GEMINI_API_KEY`, `TEXT_MODEL`, `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`, `GOOGLE_SERVICE_ACCOUNT_JSON`, `IMAGE_MODEL`, `TRIPO_API_KEY`, `TRIPO_MODEL_VERSION`, `MOCK_AI`, `IMAGE_PROVIDER`, `IMAGES_ENABLED`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `CF_IMAGE_MODEL`, and each limit variable) plus these new variables: `TEXT_MODEL_FALLBACK` (optional, server only, value `gemini-3.5-flash-lite`), `CONCEPT_TIMEOUT_MS`, `TOKEN_SECRET`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `KV_REST_API_URL`, `KV_REST_API_TOKEN`, `LIMIT_NEW_COSTUMES_PER_VISITOR`, `LIMIT_ALTERATIONS_PER_VISITOR`, `LIMIT_FORGES_PER_VISITOR`, `LIMIT_CONCEPT_REQUESTS_PER_VISITOR`, `LIMIT_NEW_COSTUMES_PER_IP`, `LIMIT_ALTERATIONS_PER_IP`, `LIMIT_FORGES_PER_IP`, `LIMIT_IMAGES_PER_DAY`, `LIMIT_IMAGES_PER_MONTH`, `LIMIT_TRIPO_TASKS_PER_DAY`, `LIMIT_UPLOADS_PER_IP`, `TRIPO_LIGHT_GLB`, `MOCK_DELAY_CONCEPT_MS`, `MOCK_DELAY_VIEW_MS` and `MOCK_DELAY_FORGE_MS`, each with an empty value, except `TEXT_MODEL_FALLBACK=gemini-3.5-flash-lite`, `MOCK_AI=1`, `IMAGE_PROVIDER=cloudflare`, `IMAGES_ENABLED=1`, `CF_IMAGE_MODEL=@cf/black-forest-labs/flux-2-klein-4b`, `TRIPO_MODEL_VERSION=v3.1-20260211` (these defaults live in `.env.example`, not in code) and `GOOGLE_CLOUD_LOCATION=global`.
2. THE `.gitignore` SHALL exclude `.env.local`.
3. WHILE Mock_Mode is on, THE API SHALL return Fixtures after a delay read from `MOCK_DELAY_CONCEPT_MS`, `MOCK_DELAY_VIEW_MS` and `MOCK_DELAY_FORGE_MS`, with defaults of 1000 ms for concept, 2000 ms for each view and 10000 ms for forge in total, each within ±20%.
4. IF a `MOCK_DELAY_*` variable is missing, empty, non-numeric, negative or not a whole number, THEN THE API SHALL use that stage's default, and a value of 0 SHALL be accepted and produce no delay.
5. WHILE Mock_Mode is on and a forge task is running, THE API SHALL report integer progress 0-100 that never decreases between status checks and reaches 100 only when the task is finished.
6. WHILE Mock_Mode is on, THE API SHALL make zero network calls to Gemini, Vertex AI, Tripo or Upstash and SHALL not require any key variable, and WHEN `MOCK_AI` equals `1` and `TOKEN_SECRET` is empty THE API SHALL sign and accept Paint_Tokens with a fixed, publicly known development value.
7. IF Mock_Mode is off and a variable required for the requested stage is missing or empty, THEN THE API SHALL return a Friendly_Error naming the missing variable (never a value) and SHALL make no external call, where `/api/concept` and `/api/paint` require `TOKEN_SECRET`, and `/api/forge` and `/api/forge-status` require `TRIPO_API_KEY` and `TRIPO_MODEL_VERSION`, and THE API SHALL NOT sign or accept any Paint_Token with the development value while Mock_Mode is off.
8. THE API SHALL read Mock_Mode only from `MOCK_AI`, treat `1` as on and any other value or unset as off, and SHALL read model IDs only from `TEXT_MODEL`, `TEXT_MODEL_FALLBACK`, `IMAGE_MODEL`, `CF_IMAGE_MODEL` and `TRIPO_MODEL_VERSION`, with no model ID string in API logic code.
9. IF Vertex AI, Cloudflare or Tripo answers a request with HTTP 429, THEN THE API SHALL return a Busy_Error with a message asking the visitor to try again in a minute, SHALL NOT retry the call, and SHALL release any usage count taken for that request (Requirement 6, criterion 8). IF Gemini text answers with HTTP 503 or 429, THEN THE Concept_Service SHALL wait about 2 seconds and retry the same model once, SHALL then try `TEXT_MODEL_FALLBACK` once WHERE it is set and the model is still busy, SHALL then return a Busy_Error, and SHALL release the usage count taken for that request.

### Requirement 3: Concept service

**User Story:** As a visitor, I want my wish turned into a costume concept, and to change that concept later, so that I get a costume that fits me.

#### Acceptance Criteria

1. WHEN a request contains a wish of 1 to 500 characters after trimming, THE Concept_Service SHALL return a Concept matching the schema in `ai-pipeline.md` and a Paint_Token.
2. WHEN a request contains `wish`, `current` and `alteration`, where `current` is a valid Concept and `alteration` is 1 to 500 characters after trimming, THE Concept_Service SHALL return an updated Concept with a `change_summary` of 1 to 300 characters after trimming and a new Paint_Token.
3. THE Concept_Service SHALL load the shared system instruction and prompts from `ai-pipeline.md` from files in `api/_lib/`, not from the handler.
4. IF the model response is not valid JSON or fails schema validation, THEN THE Concept_Service SHALL retry the model call once on the same model (never on `TEXT_MODEL_FALLBACK`) and make at most 2 model calls for invalid output. Busy retries are separate and do not use up this retry (Requirement 2, criterion 9); one overall deadline from `CONCEPT_TIMEOUT_MS` covers the request, so a request makes at most 4 model calls.
5. IF the retry also fails validation, THEN THE Concept_Service SHALL return a Friendly_Error saying the costume could not be designed and asking the visitor to try again, and SHALL NOT return a partial Concept or a Paint_Token.
6. IF the returned Concept has `refused` set, THEN THE Concept_Service SHALL return the refusal reason and `alternative_wish` with no Paint_Token, SHALL NOT retry, SHALL leave Paint_Service and Forge_Service uncalled, and SHALL NOT use a daily new-costume or alteration slot (Requirement 6, criterion 13).
7. IF the wish is missing, empty, whitespace-only or longer than 500 characters, THEN THE Concept_Service SHALL return a Friendly_Error with HTTP 400 stating the length rule and SHALL NOT call the model.
8. IF a request contains `current` or `alteration` but not both, or `alteration` is empty, whitespace-only or longer than 500 characters, or `current` is not a valid Concept, THEN THE Concept_Service SHALL return a Friendly_Error with HTTP 400 and SHALL NOT call the model.
9. THE Concept_Service SHALL sign each Paint_Token with HMAC using `TOKEN_SECRET`, binding the token id, a hash of the returned Concept, an expiry of 1 hour after issue and an allowance of 6 paint calls.
10. FOR ALL valid Concept objects, serialising to JSON and validating again SHALL produce an equal Concept (round-trip property).

### Requirement 4: Paint service

**User Story:** As a visitor, I want the costume painted from four sides and repainted after alterations, so that I can see it turn.

#### Acceptance Criteria

1. WHEN a request contains a valid Concept, a valid Paint_Token and `view` front, THE Paint_Service SHALL return exactly one front View_Image generated with the front prompt from `ai-pipeline.md`, showing the costume on a faceless mannequin.
2. WHEN a request contains a valid Concept, a valid Paint_Token, a `view` of `right`, `back` or `left`, and a front View_Image, THE Paint_Service SHALL return exactly one View_Image of that view generated with the front View_Image as reference.
3. WHEN a request contains `alteration` (1 to 500 characters), a valid Concept, a valid Paint_Token and the current front View_Image, THE Paint_Service SHALL return exactly one edited front View_Image reflecting the alteration.
4. WHEN a concept (new or alteration) has been returned, THE client SHALL paint only the front View_Image, and WHEN the visitor asks for the 360° view or starts a forge with views missing, THE client SHALL request the missing views among `right`, `back` and `left` in parallel, one request per view, each using the current front View_Image as reference.
5. THE Paint_Service SHALL request JPEG output from the image model when the model supports it, SHALL return each image with a `jpeg` field (true or false) stating whether it is a JPEG, SHALL NOT convert images, and SHALL keep each request and each response under 4.5 MB, where every View_Image stored or sent by the client is a JPEG of at most 1 MB.
6. IF a request has no Paint_Token, or its Paint_Token is malformed, has an invalid signature, has expired, does not match the hash of the request's Concept, or has no paint calls left, THEN THE Paint_Service SHALL return a Friendly_Error with code `invalid_token` and HTTP 403, SHALL NOT call the image model, and SHALL NOT change any counter.
7. WHEN the Paint_Service accepts a request with a valid Paint_Token, THE Paint_Service SHALL reduce that token's remaining paint calls by exactly 1 in the Counter_Store before calling the image model, so that a token allows at most 6 calls including retries.
8. IF a non-front view has no front View_Image, THEN THE Paint_Service SHALL return a Friendly_Error with HTTP 400 and SHALL NOT call the image model.
9. IF a request has a view other than `front`/`right`/`back`/`left`, an invalid Concept, an alteration longer than 500 characters, or a reference image that is not a JPEG or is larger than 1 MB, THEN THE Paint_Service SHALL return a Friendly_Error with HTTP 400 and SHALL NOT call the image model.
10. IF the image model refuses for safety reasons, THEN THE Paint_Service SHALL return a Friendly_Error with the message "the spirits won't sew that one", SHALL count that refused call as one of the Paint_Token's 6 paint calls (the call was already deducted under criterion 7 and is not refunded), and the client SHALL keep all previously painted views and versions unchanged.
11. IF the image model does not answer within 60 seconds, THEN THE Paint_Service SHALL return a Friendly_Error with code `timeout`, and the client SHALL keep all previously painted views and versions unchanged.
12. THE Paint_Service SHALL handle exactly one view per request, so each request completes within the Vercel function time limit.

### Requirement 5: Forge service

**User Story:** As a visitor, I want to turn my four views into a 3D model, so that I can inspect the costume from every angle.

#### Acceptance Criteria

1. WHEN an upload request to `/api/forge` contains exactly one View_Image and its view name, THE Forge_Service SHALL upload that image to Tripo and return its Upload_Reference.
2. IF an upload request has a view name other than `front`/`right`/`back`/`left`, an image that is not a JPEG, an image larger than 1 MB, or no image, THEN THE Forge_Service SHALL make no Tripo call, SHALL NOT convert the image, and SHALL return a Friendly_Error with HTTP 400 naming the invalid part.
3. WHEN a start request to `/api/forge` contains four Upload_References, one each for front, right, back and left, THE Forge_Service SHALL start one Tripo `multiview_to_model` task with the references mapped to the Tripo order front, left, back, right, request a textured GLB with the model version from `TRIPO_MODEL_VERSION` and non-HD settings (no HD or ultra options, changeable later through configuration only), and return the task id.
4. IF a start request has fewer or more than four Upload_References, a missing or duplicated view, or an empty reference, THEN THE Forge_Service SHALL start no task, spend no Tripo credits, and return a Friendly_Error naming the missing or invalid view.
5. WHERE `TRIPO_LIGHT_GLB` equals `1`, THE Forge_Service SHALL start the task with the lighter-GLB options that the Tripo docs allow (lower detail or compression, chosen in design), so the GLB is more likely to fit through a function.
6. WHEN a request to `/api/forge-status` contains a task id, THE Forge_Service SHALL return the status (`queued`, `running`, `success` or `failed`) and an integer progress 0-100, and SHALL return the remaining Tripo credit balance with each status response and with a separate `/api/forge-status?balance=1` request.
7. IF `/api/forge-status` receives a missing, empty or unknown task id, THEN THE Forge_Service SHALL return a Friendly_Error and no status.
8. WHEN a Tripo task finishes successfully, THE Forge_Service SHALL return the GLB link from Tripo and the GLB size in bytes, and THE browser SHALL load the GLB from that link.
9. IF the GLB size is above 4 MB, THEN THE Forge_Service SHALL set `too_large_for_function` to true in the result as information only, SHALL still return the Tripo link, and SHALL NOT use blob storage.
10. IF the Tripo balance is below the cost of one task or cannot be read, THEN THE Forge_Service SHALL start no task and return a Friendly_Error.
11. IF a Tripo task fails or Tripo does not answer within 10 seconds, THEN THE Forge_Service SHALL return a Friendly_Error, keep the painted views unchanged and usable, and allow the visitor to request the Forge again.
12. THE Forge_Service SHALL use only Tripo endpoints, task types and fields confirmed in the official Tripo documentation, and each unconfirmed item SHALL stay listed under Q3.

### Requirement 6: Usage limits

**User Story:** As the owner, I want server-side limits per visitor, per IP address and global, so that nobody can use up my credits during judging.

#### Acceptance Criteria

1. THE Limiter SHALL allow each Visitor_Id per day at most 3 new costumes, 5 alterations and 1 forge by default, each overridable by its own environment variable.
2. THE Limiter SHALL allow each Visitor_IP per day at most 6 new costumes, 10 alterations and 2 forges by default (higher than the per-visitor values because several visitors can share one IP), each overridable by its own environment variable.
3. IF a limit or cap environment variable is missing, empty, non-numeric, negative or not a whole number, THEN THE Limiter SHALL use the default and SHALL NOT fail the request. A value of 0 SHALL be accepted and block that action for every visitor.
4. THE Limiter SHALL enforce a global daily cap on images (`LIMIT_IMAGES_PER_DAY`, default 25), a global monthly cap on images (`LIMIT_IMAGES_PER_MONTH`, default 120, bucketed by UTC `YYYY-MM`) and a global daily cap on Tripo tasks (`LIMIT_TRIPO_TASKS_PER_DAY`, default 2), and SHALL count every image model call against both the daily and the monthly image cap.
5. WHEN a visitor starts a new costume (concept without `current`), an alteration (concept with `alteration`) or a forge start, THE Limiter SHALL check the Visitor_Id counter and the Visitor_IP counter separately, accept the action only if both are below their limits, and then increase both by exactly 1.
6. WHEN a paint request carries a valid Paint_Token, THE API SHALL NOT increase any per-visitor or per-IP counter, and SHALL increase the global daily and the global monthly image counters by exactly 1 each for each image model call. WHEN a forge upload request arrives, THE API SHALL check that the Visitor_Id and Visitor_IP forge limits are not yet reached and SHALL NOT increase them.
7. IF a per-visitor limit, per-IP limit or global cap is reached, THEN THE API SHALL return a Friendly_Error with code `limit_reached` and HTTP 429 saying which kind (visitor, ip or global), and SHALL NOT increase any counter or change any existing result.
8. IF a counted request fails before producing a result, THEN THE Limiter SHALL release the counts it took.
9. THE Limiter SHALL keep counters behind the Counter_Store interface, and SHALL use the Upstash Redis implementation WHEN either the pair `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` or the pair `KV_REST_API_URL` and `KV_REST_API_TOKEN` is fully set (the `UPSTASH_REDIS_REST_*` pair taking precedence) and the in-memory implementation otherwise.
10. IF the Upstash Redis store cannot be reached, THEN THE API SHALL return a Friendly_Error and SHALL NOT call any external AI service for that request.
11. THE Limiter SHALL read the Visitor_IP from the request headers on the server, and IF no IP can be determined THEN THE Limiter SHALL count the request under one shared `unknown` IP bucket.
12. THE Limiter SHALL count every `/api/concept` request that passes input validation, of any kind (new, alteration, refused, failed or retried), against a per-Visitor_Id daily cap set by `LIMIT_CONCEPT_REQUESTS_PER_VISITOR` with a default of 15, SHALL check that cap before any model call, and SHALL NOT release that count for any outcome. IF the cap is exceeded, THEN THE API SHALL return a Friendly_Error with code `limit_reached`, HTTP 429 and scope `visitor`, and SHALL NOT call the model.
13. WHEN the Concept_Service returns a refusal, THE Limiter SHALL release the new-costume or alteration count that the request took, for both the Visitor_Id and the Visitor_IP, and SHALL leave the concept-request count from criterion 12 unchanged.
14. THE Limiter SHALL define a day as one UTC calendar day, with all daily counters resetting at 00:00:00 UTC and the monthly image counter resetting at the start of each UTC month, and SHALL apply the same limits and caps WHILE Mock_Mode is on as when it is off.
15. IF the global daily image cap or the global monthly image cap is reached, THEN THE Paint_Service SHALL return a Friendly_Error with code `limit_reached`, HTTP 429, scope `global` and the message "the boutique is closed tonight", SHALL NOT call the image model, and SHALL NOT increase either image counter.
16. THE Limiter SHALL count every `/api/forge` upload request that passes validation against a per-Visitor_IP daily cap set by `LIMIT_UPLOADS_PER_IP` with a default of 8, SHALL check that cap before any Tripo call, and SHALL NOT release that count for any outcome. IF the cap is exceeded, THEN THE API SHALL return a Friendly_Error with code `limit_reached`, HTTP 429 and scope `ip`, and SHALL NOT call Tripo.

### Requirement 7: Browser helpers

**User Story:** As a front-end developer, I want browser helpers for the pipeline, so that any page can show each result as it arrives.

#### Acceptance Criteria

1. THE Client_Helpers SHALL expose four functions (concept, paint, alteration, forge) in `src/ai/`, send requests only to same-origin `/api/*` paths, keep the Paint_Token returned by the concept call, and send it with each paint request.
2. THE Client_Helpers SHALL expose `paintFront` and `paintSides`, WHERE `paintFront` requests only the front view (new or edited) and calls `onView('front', image)` when it arrives, and `paintSides` requests the missing views among right, back and left in parallel, using the current front View_Image as reference, and calls `onView(view, image)` once per view as each response arrives, in any order.
3. IF one of the parallel views fails, THEN THE Client_Helpers SHALL call `onViewError(view, error)` for that view only, let the other views finish, and allow a retry of that single view with the same Paint_Token.
4. WHEN a forge is running, THE Client_Helpers SHALL first call `paintSides` if any of right, back or left is missing, and then SHALL upload the four View_Images one per request, then send the start request with the four Upload_References, then poll `/api/forge-status` every 3 seconds, call `onProgress(percent)` with an integer 0-100 after each poll, and stop polling when the task is finished or failed.
5. WHEN the first request is made and `localStorage` holds no Visitor_Id, THE Client_Helpers SHALL create an anonymous Visitor_Id, store it, and send the same id with every later request. IF `localStorage` is unavailable, THEN THE Client_Helpers SHALL keep a Visitor_Id in memory for the page session and continue.
6. IF the front view fails, the concept call fails, or a forge step fails, THEN THE Client_Helpers SHALL throw an error carrying the Friendly_Error code and message, SHALL request no further views or forge steps for that operation, and SHALL NOT call `onView` or `onProgress` again for it.
7. IF a request fails by network error or returns a response that is not a valid Friendly_Error, THEN THE Client_Helpers SHALL throw an error with a generic code and friendly message and leave already delivered views unchanged.
8. WHEN the caller aborts, THE Client_Helpers SHALL cancel in-flight requests, send no further requests or polls, call no further callbacks, and reject with an abort error.
9. WHEN the Paint_Service marks a returned image with `jpeg` false, THE Client_Helpers SHALL convert it to a JPEG of at most 1 MB with a canvas before calling `onView`, storing it or sending it, and SHALL leave images marked `jpeg` true unconverted.
10. THE Client_Helpers SHALL keep the conversion decision and size check in a pure function that receives the canvas conversion as a parameter, so tests can replace the canvas conversion with a stub.
11. IF the conversion fails or the result is larger than 1 MB, THEN THE Client_Helpers SHALL call `onViewError(view, error)` for that view and SHALL NOT store or send the unconverted image.

### Requirement 8: Developer test page

**User Story:** As the owner, I want a plain test page, so that I can try the whole pipeline before any real design exists.

#### Acceptance Criteria

1. WHEN the page finishes loading, THE Test_Page SHALL show a banner stating whether Mock_Mode is on or off from `/api/health`. IF `/api/health` does not answer within 5 seconds or errors, THEN THE Test_Page SHALL show "unknown", keep actions enabled, and treat Mock_Mode as off for cost labels. IF `/api/health` did not return a detail (the per-variable list or the Upstash pair), THEN THE Test_Page SHALL show "unknown" for that detail.
2. WHEN the owner submits a wish of 1 to 500 characters, THE Test_Page SHALL show the Concept as formatted JSON and as plain text.
3. IF the owner submits an empty wish, a wish over 500 characters, or an alteration that is empty or over 500 characters, THEN THE Test_Page SHALL NOT call the server, SHALL show the allowed length, and SHALL keep the typed text.
4. WHEN a Concept exists, THE Test_Page SHALL request only the front view and show it as soon as it arrives, and SHALL offer a "Paint 360° views" button; WHEN the owner presses that button, THE Test_Page SHALL request the missing right, back and left views in parallel and show each as soon as it arrives in any order. WHEN the owner presses "Forge in 3D" with views missing, THE Test_Page SHALL paint the missing views first. Each shown view SHALL have non-empty alt text naming the view.
5. IF a view request fails, a limit message returns, or the Paint_Token is refused, THEN THE Test_Page SHALL show a message naming the cause (including the `busy` message when Google answers 429), keep views already shown, and offer a retry button for that view.
6. WHEN the owner submits a valid alteration, THE Test_Page SHALL show the updated Concept and repainted views and add the previous version to a list of earlier versions kept until the page closes, and WHEN the owner selects an earlier version, THE Test_Page SHALL show that version's Concept and views.
7. WHEN the owner presses "Forge in 3D", THE Test_Page SHALL show progress until the task finishes, then show the GLB in a Three.js viewer loaded with dynamic `import()` only at that moment, loading the GLB from the Tripo link and reusing GLB loading, orbit controls and disposal code from `dev/lib/poc-3d.js` and `dev/lib/poc-view.js`.
8. IF the forge fails, is refused by a limit, does not finish within 5 minutes, or the browser cannot download the GLB from the Tripo link, THEN THE Test_Page SHALL stop progress, show a message naming the cause, and keep the Concept and views on screen.
9. WHILE Mock_Mode is off or unknown, THE Test_Page SHALL show next to each action its cost: images for concept-and-front-view (1), images for alteration (1), images for "Paint 360° views" (3), images for forge (3 when sides are missing, otherwise 0) and Tripo credits for forge, taken from a config value that reads "about 20–55 credits" until the real-call check (Requirement 10) confirms the exact cost.
10. THE Test_Page SHALL use real buttons and labels, be operable by keyboard, and not change any existing page or stylesheet.

### Requirement 9: Tests and progress log

**User Story:** As the owner, I want automated tests and a log, so that the pipeline stays correct and the hackathon submission shows the work.

#### Acceptance Criteria

1. WHEN `npm test` runs, THE tests SHALL execute with `node --test`, force Mock_Mode on, set `MOCK_DELAY_CONCEPT_MS`, `MOCK_DELAY_VIEW_MS` and `MOCK_DELAY_FORGE_MS` to 0, use the in-memory Counter_Store, and make zero network calls to Gemini, Vertex AI, Tripo or Upstash.
2. IF a test attempts a network call to a real service, THEN THE tests SHALL fail with an error naming the service.
3. THE tests SHALL cover the Concept validator with at least 3 valid and 5 invalid examples (missing field, wrong type, over-length text, empty string, unknown extra value), including the round-trip in Requirement 3, criterion 10.
4. THE tests SHALL cover Paint_Token validation: a valid token is accepted, and a missing token, a forged signature, an expired token, a token for a different Concept and an exhausted token (the 7th call) each return `invalid_token` with no image model call and no counter change, and a token signed with the development value is refused WHEN `MOCK_AI` is not `1`.
5. THE tests SHALL cover the Limiter for each per-visitor limit, each per-IP limit and the global caps, each at the limit (accepted) and limit+1 (rejected with 429 and a polite message), including the case where the Visitor_Id is under its limit and the Visitor_IP is at its limit.
6. THE tests SHALL cover the day rollover: after the day changes counters reset to 0 and a previously rejected request is accepted.
7. THE tests SHALL cover the full mock flow in order: concept, front view only, "Paint 360° views" (three sides in parallel), one alteration producing a new version with a front view only, and a forge that first paints the missing sides, then uploads one per view and starts, ending with a GLB with a valid GLB header, and SHALL NOT depend on the order in which the three parallel views arrive.
8. THE tests SHALL cover that every mock View_Image is a JPEG of at most 1 MB, that paint and forge requests and responses stay under 4.5 MB, that the Forge_Service rejects a non-JPEG upload without converting it, and, with a stubbed canvas conversion, that Client_Helpers convert only images marked `jpeg` false and report an error for a failed or oversized conversion.
9. THE tests SHALL cover the concept-request cap: the 15th request of one Visitor_Id in a day is accepted and the 16th is rejected with `limit_reached`, HTTP 429 and scope `visitor` and no model call, even when all 15 earlier requests were refused, and a refused Concept leaves the new-costume and alteration counts unchanged for both Visitor_Id and Visitor_IP.
10. THE tests SHALL cover that mock delays of 0 produce no delay, and that missing, negative or non-numeric `MOCK_DELAY_*` values fall back to their defaults.
11. THE tests SHALL cover and assert the observable result of: invalid JSON from the AI (retried exactly once, then friendly error), a model refusal (friendly error, no retry), a missing front image (error before other views are requested), a timeout (friendly error, no partial data saved), a missing environment variable including `TOKEN_SECRET` (error names the variable, never prints its value, and with `MOCK_AI` not `1` no token is signed or accepted with the development value), and an HTTP 429 from the image provider or Tripo (Busy_Error with code `busy`, no retry, usage count released); Gemini text busy answers follow criterion 17.
12. WHEN a task is finished, THE project SHALL add a `DEVLOG.md` entry with date, task name, what was built (stating what is mocked and not done) and how Kiro helped.
13. WHEN a task is finished, THE project SHALL pass `npm test` and `npm run build` with exit code 0, and previously existing tests not approved for removal SHALL still pass.
14. THE tests SHALL cover the global image caps: the monthly cap accepted at the limit and rejected at limit+1; the daily cap accepted at the limit and rejected at limit+1; whichever cap is hit first rejecting with `limit_reached`, HTTP 429, scope `global`, the message "the boutique is closed tonight" and no image model call; each image call increasing both counters by 1; the month rollover (UTC `YYYY-MM`) resetting the monthly counter while the day rollover resets only the daily counter; and the defaults 25 per day, 120 per month and 2 Tripo tasks per day.
15. THE tests SHALL cover the upload cap: the 8th validated upload request of one Visitor_IP in a day is accepted and the 9th is rejected with `limit_reached`, HTTP 429, scope `ip` and no Tripo call; a rejected-as-invalid upload does not count; the count is never released after a failure; and an upload checks but does not increase the visitor and IP forge counts.
16. THE tests SHALL cover `/api/health`: with Mock_Mode off and a non-localhost request exactly `mockMode`, `storeKind` and `imagesEnabled` are returned; with Mock_Mode on, or from 127.0.0.1, `::1` or host `localhost`, the full response is returned; and no response contains any variable value.
17. THE tests SHALL cover the Gemini text busy rule with a stubbed client: 503 or 429 then success on the same model after one wait (the wait stubbed); busy twice with `TEXT_MODEL_FALLBACK` set then success on the fallback; busy on all tries then `busy` with HTTP 429 and the usage count released; no fallback call WHEN `TEXT_MODEL_FALLBACK` is empty; invalid output retried once on the same model only and never on the fallback; a busy retry not using up the invalid-output retry; at most 4 model calls per request; and `v1beta` and the `responseJsonSchema` present in the client call.
18. THE tests SHALL cover the real-call check's command-line handling and output without any network call: `--text-only` creates no image or Tripo client and needs only `GEMINI_API_KEY` and `TEXT_MODEL`; `--use-fixture-concept` skips Gemini; both flags together fail with zero calls; flags are read whether npm passes them through or keeps them as its own config; shell variables win over `.env` and `.env.local`; and the redaction removes env secret values, URL query strings, `key=`, `token=` and `sig=` parameters, Bearer tokens, `AIza…` keys and long token-like strings from every printed line.

### Requirement 10: Real-call check

**User Story:** As the owner, I want one controlled check of the real services, so that I know my keys and models work before the demo.

#### Acceptance Criteria

1. WHEN the owner starts the real-call check, THE check SHALL print the cost of each planned step (one text call, up to 4 if Gemini is busy or returns invalid output, one front-view image call, the optional 3-view step, the optional Tripo task, in images or Tripo credits) and make no real call until the owner types explicit approval for that run.
2. IF the owner gives no approval or declines, THEN THE check SHALL make zero real calls and print that the run was cancelled.
3. WHEN approved, THE check SHALL run the text step through the real Concept_Service, so it follows the busy and invalid-output retries of Requirement 2, criterion 9 and Requirement 3, criterion 4 (up to 4 text calls), print each retry, the model ID that answered ("answered by: <model id>") and the number of real text calls made, then make exactly one real front-view image call, with `MOCK_AI` off for that run only and its value in `.env.local` unchanged afterwards, and SHALL report whether the image model returned JPEG directly. WHERE the owner passes `--text-only`, THE check SHALL run only the text step, require only `GEMINI_API_KEY` and `TEXT_MODEL`, create no image or Tripo client, ask one approval question, and show image and Tripo as "not run (--text-only)". WHERE the owner passes `--use-fixture-concept`, THE check SHALL skip Gemini, validate `fixtures/concept.json`, issue a real Paint_Token and continue to the image and Tripo steps with their usual separate approvals. IF both flags are passed, THEN THE check SHALL report an error and make zero calls. THE check SHALL read the flags whether npm passes them through or keeps them as its own config.
4. WHERE the owner separately approves the 3-view step after seeing its cost of 3 images, THE check SHALL paint right, back and left with the front View_Image as reference, which confirms Q4 and provides the four View_Images needed for the Tripo step.
5. IF the owner declines the 3-view step, the 3-view step fails, or any returned image is not a JPEG, THEN THE check SHALL NOT offer the Tripo step, SHALL mark it "not run", SHALL NOT convert any image, and, for a non-JPEG image, SHALL report its format and size.
6. WHERE all four View_Images exist as JPEGs and the owner separately approves a Tripo task after seeing its credit cost, THE check SHALL upload the four View_Images one per request, start exactly one real Tripo task, and when it finishes print the exact credits used (the Tripo balance before the task minus the balance after it, including frozen credits where the balance response reports them) and the GLB size in kilobytes, and these exact numbers SHALL become the confirmed forge cost used by the Test_Page cost label.
7. IF a Tripo task has not finished 300 seconds after it started, THEN THE check SHALL stop polling, report a Friendly_Error indicating timeout, and keep the task identifier in the output.
8. WHEN the run ends, THE check SHALL print the answers to Q1 (whether the Tripo GLB link can be downloaded directly by a browser, needs authentication or expires), Q3, Q4 and Q5 (whether the image model returned JPEG directly), marking any not revealed as "not revealed in this run".
9. THE check SHALL print pass or fail per service (text, image, Tripo), SHALL redact every printed line (env secret values, URL query strings, `key=`, `token=` and `sig=` parameters, Bearer tokens, `AIza…` keys and long token-like strings), and SHALL NOT print any key, token or service-account content. Variables already set (non-empty) in the shell environment SHALL win over `.env` and `.env.local` for the check. THE check SHALL save its outputs in the git-ignored folder `real-check-output/<run start time>/`.
10. IF any real call fails, THEN THE check SHALL make no retry beyond the Concept_Service retries in criterion 3, skip remaining calls, report a Friendly_Error indicating which service failed, and mark skipped services as "not run". On a failure THE check SHALL print the underlying provider error (provider, HTTP status, provider error code, message) and, for non-HTTP failures, per-attempt diagnostics: error type and message, `finishReason`, `blockReason`, whether `response.text` was empty, the JSON parse error, the schema fields that failed, the response length and its first 80 characters, and never the full response. These details exist only in the check; visitor responses are unchanged.
