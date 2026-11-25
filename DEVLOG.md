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
