---
inclusion: always
---

# Tech stack and rules

## Stack (keep what exists)
- **Vite** + **vanilla JavaScript ES modules** (no frontend framework), existing CSS in `src/styles/`.
- **GSAP** and **Lenis** are already installed for animation and smooth scrolling.
- **Three.js** for the 3D viewer, loaded lazily with dynamic `import()` only on pages that need it.
- **Vercel** hosting (free Hobby plan): the Vite site plus **serverless functions in `/api`**
  (Node.js). All calls to Gemini and Tripo go through these functions.
- Tests: `node --test` (existing setup with fast-check and jsdom).

## AI services
| Purpose | Service | Access | Cost |
|---|---|---|---|
| Understand the wish, write concept and prompts | Gemini Flash (text) | Google AI Studio API key | Free tier |
| Paint the 4 views and alterations | Cloudflare Workers AI, FLUX.2 [klein] 4B (default, `IMAGE_PROVIDER=cloudflare`) | REST with Cloudflare account id + API token | Free daily allocation |
| Paint (alternative, kept) | Nano Banana (Gemini Flash Image), only with `IMAGE_PROVIDER=vertex` | Vertex AI, Google Cloud project with the owner's monthly Google AI Pro credits | Paid from credits |
| Forge in 3D | Tripo API (`https://openapi.tripo3d.ai/v3`) | Tripo API key | Free monthly credits, very limited |

- Use the **@google/genai** SDK for Gemini text (AI Studio key) and for Vertex images only
  (`vertexai: true` with project, location and service-account credentials). Cloudflare images
  use plain `fetch` (multipart REST), no SDK.
- **Model IDs come from environment variables**, never hard-coded in logic.
- Gemini text uses API version **v1beta** (set explicitly in `api/_lib/gemini.js`: @google/genai
  3.6.x defaults AI Studio clients to `v1`, where preview models answer 404). The call sends a
  `responseJsonSchema` (`api/_lib/concept-json-schema.js`); `schema.js` still validates the result.
- Gemini busy rule (429 or 503): wait about 2 s, retry the same model once; if still busy and
  `TEXT_MODEL_FALLBACK` is set, one try with that model; then `busy`. Invalid JSON/schema gets
  one retry on the same model (never on the fallback). One 30 s deadline covers the whole step.
- For Tripo, the API version is v3. Read the current official docs at developers.tripo3d.ai
  (docs.tripo3d.ai is the older docs) before writing code. Do not guess
  endpoint paths, task types or field names; if something is unclear, ask the owner.

## Secrets — strict
- Keys live only in `.env.local` (git-ignored) and in Vercel project settings.
- Never put a key in client code, in a `VITE_` variable, in logs, in test fixtures, in commits
  or in chat output. Commit a `.env.example` with empty values.
- Environment variables:
  `GEMINI_API_KEY`, `TEXT_MODEL` (e.g. `gemini-3.5-flash-lite`), `TEXT_MODEL_FALLBACK` (optional,
  server only, e.g. `gemini-3.5-flash-lite`),
  `IMAGE_PROVIDER` (`cloudflare` default, or `vertex`), `CLOUDFLARE_ACCOUNT_ID`,
  `CLOUDFLARE_API_TOKEN`, `CF_IMAGE_MODEL`, `IMAGES_ENABLED` (`0`/`false` turns painting off),
  `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION` (default `global`),
  `GOOGLE_SERVICE_ACCOUNT_JSON`, `IMAGE_MODEL` (the last four only for `IMAGE_PROVIDER=vertex`),
  `TRIPO_API_KEY`, `TRIPO_MODEL_VERSION`,
  `MOCK_AI` (`1` = mock mode), plus the limit values below.

## Mock mode (`MOCK_AI=1`)
Every `/api` function returns realistic fixture data (concept JSON, four view images, a small GLB)
without calling any paid or limited service. Use mock mode for all development and automated
tests. Real calls happen only when the owner turns mock mode off.

## Cost and abuse limits (judging lasts weeks; every image costs real credits)
- Per visitor per day (defaults, configurable by env): 3 new costumes, 5 alterations,
  1 Forge in 3D.
- Global daily caps for images and Tripo tasks; when a cap is reached the app says so politely
  and keeps working with what already exists.
- Limits are enforced **on the server**. If persistent storage is needed for counters, propose
  a free option to the owner before adding it.

## Conventions
- Small, focused modules. Validate every AI JSON response against a schema; on failure retry once,
  then return a friendly error.
- Long jobs (painting, Tripo) never block the UI: show progress, render each view as it arrives.
- Accessible by default: real buttons and labels, keyboard support, alt text on every image,
  respect `prefers-reduced-motion`.
- Keep the existing test suite passing. Tests that only cover legacy code being removed may be
  deleted in a dedicated cleanup task, with the owner's approval, never silently.
