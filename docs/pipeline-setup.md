# Pipeline setup (local, mock mode)

Steps for the owner, in PowerShell, from the project folder. Mock mode makes no paid or limited call.

Status: the owner confirmed that `/api/health` works locally and shows `mockMode: true`.

## Commands

```powershell
Copy-Item .env.example .env      # once; check MOCK_AI=1
npm test                         # all tests, mock mode, no network
npm run build                    # production build of the site
npm run dev:api -- --local       # dev server with /api (no Vercel link needed)
npm run dev:api                  # same, when the project is linked with `vercel link`
```

- Developer test page: http://localhost:3000/dev/pipeline.html (served by the dev server only, not part of the build).
- Health check: http://localhost:3000/api/health (shows `mockMode`, `imagesEnabled` and which services are configured).
- Real-call check (task 16.1). **Only the owner runs it**; it makes real, limited calls. Status: written and tested with fakes only, never run against real services yet.

  ```powershell
  npm run real-check -- --dry-run   # safe first try: prints plan, costs and which .env names are set (true/false); zero calls
  npm run real-check                # prints plan and costs, then waits for typed approval
  ```

  - It asks you to type exactly `yes` (any case) before any real call. Anything else, an empty line or end of input prints "run cancelled" with zero calls. The 3-view step and the Tripo step each ask again.
  - Steps: 1 Gemini text call (free tier), 1 front-view image call; optional 3 more image calls (right, back, left, front as reference); optional Tripo step (4 uploads, 1 task, about 20–55 credits, poll up to 300 s, then prints the exact credits used and the GLB size in KB). The live Tripo balance is read only after you approve the Tripo step.
  - Outputs: the views (`front`, `right`, `back`, `left`) and `model.glb` are saved in `real-check-output/<run id>/` (run id = start time, UTC, like `2026-12-01T10-00-00Z`). The folder is git-ignored. Nothing is saved on a dry run or a cancelled run.
  - Images: Cloudflare counts against your free daily allocation (neurons; the exact amount is in your Cloudflare dashboard). Vertex is paid from your Google Cloud credits.
  - `.env` values needed per step (names only are reported when missing):
    - text: `GEMINI_API_KEY`, `TEXT_MODEL` (`TOKEN_SECRET` optional: if empty, a random one-off secret is made in memory for the run; the dev secret is never used)
    - image, Cloudflare (default): `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `CF_IMAGE_MODEL`
    - image, `IMAGE_PROVIDER=vertex`: `GOOGLE_CLOUD_PROJECT`, `GOOGLE_SERVICE_ACCOUNT_JSON`, `IMAGE_MODEL`
    - Tripo: `TRIPO_API_KEY`, `TRIPO_MODEL_VERSION`
    - `IMAGES_ENABLED=0` makes the image step "not run".
  - Env loading: `.env` is read first, then `.env.local` overrides it if that file exists. An empty value never blanks a variable that is already set. The values go into a copy of the environment for this run only, with `MOCK_AI` forced to `0` in that copy. No env file is written or changed.
  - Counters for the run use an in-memory store, so your Upstash counters are not touched. Image calls still go through the real paint service and its global image caps (`limit_reached` stops the run).
  - A failure stops the run without retry and marks the rest "not run". The end of the run prints pass, fail or "not run" for text, image and Tripo, plus the answers to Q1, Q3, Q4 and Q5 ("not revealed in this run" when unknown). Keys, tokens, account ids and service-account content are never printed.
  - Cloudflare extras: returned format and byte size, JPEG dimensions, response wrapper shape (`result.image` or top-level `image`) and whether the 384×512 front view was accepted as reference. A non-JPEG image is reported, not converted, and the Tripo step is then "not run".
- Image provider: Cloudflare Workers AI is the default (`IMAGE_PROVIDER=cloudflare`). `IMAGE_PROVIDER=vertex` is optional. In mock mode (`MOCK_AI=1`) `IMAGE_PROVIDER` is ignored and fixture images are returned.

## 1. Install the Vercel CLI

```powershell
npm i -g vercel
vercel --version
```

## 2. Link the project, or skip linking

Option A, no account needed (recommended for mock mode):

```powershell
npm run dev:api -- --local
```

Without a linked project the CLI does not pull environment variables from Vercel. It reads `.env` (not `.env.local`) and local config only.

Option B, link to your Vercel project:

```powershell
vercel login
vercel link
npm run dev:api
```

If `vercel dev` asks setup questions, accept the detected defaults. The framework is detected as Vite. Keep the build command (`vite build`), output directory (`dist`) and development command as detected. The project's Development Command must never be `vercel dev` itself, because that makes the command call itself. With Vite the default is `vite --port $PORT`.

No `vercel.json` is needed. Vercel detects Vite and serves the `api/` folder as functions.

## 3. Create `.env`

`vercel dev --local` reads `.env` on this machine, not `.env.local`.

```powershell
Copy-Item .env.example .env
```
Open `.env` and check that `MOCK_AI=1`. Leave the key fields empty for now. `.env` is git-ignored (`.gitignore` lists `.env`). Never commit it, never put keys in a `VITE_` variable.

A project linked with `vercel link` and `vercel env pull` may use `.env.local` instead.

## 4. Run the dev server

```powershell
npm run dev:api -- --local
```

Open the local URL it prints (usually http://localhost:3000).

Plain `npm run dev` (Vite only, http://localhost:5173) still works for the site, but it does not serve `/api`.

## If the Vercel CLI is missing

The server code is tested without the CLI (`npm test`, see Commands above).

## Cloudflare Workers AI for images (real mode)
Painting uses Cloudflare Workers AI (FLUX.2 [klein] 4B) by default. It has a free daily allocation. When it runs out, the app answers "Images are unavailable today" and keeps what already exists. Nothing here is needed in mock mode.
1. Account id: sign in to the Cloudflare dashboard. The account id is in the URL after `dash.cloudflare.com/` and on the Workers & Pages overview page.
2. API token: Manage Account, Account API Tokens (or My Profile, API Tokens), Create Token. Use the "Workers AI" template, or a custom token with the permission Account, Workers AI, Read and Edit. Copy the token once; it is shown only at creation.
3. Put these lines in `.env` (and in the Vercel project settings for the deployed site). Never commit them, never use a `VITE_` prefix:
```
IMAGE_PROVIDER=cloudflare
CLOUDFLARE_ACCOUNT_ID=<your account id>
CLOUDFLARE_API_TOKEN=<your token>
CF_IMAGE_MODEL=@cf/black-forest-labs/flux-2-klein-4b
IMAGES_ENABLED=1
```
4. `IMAGES_ENABLED=0` (or `false`) switches painting off without removing anything else. `IMAGE_PROVIDER=vertex` uses the old Nano Banana client instead (needs the `GOOGLE_*` variables and `IMAGE_MODEL`).
Not confirmed yet: the image format Cloudflare returns, and that a 512 px reference image is accepted. The first real call (done only when the owner asks) confirms both. Views are 384×512 because reference images must be smaller than 512×512.
Sources:
- https://developers.cloudflare.com/workers-ai/models/flux-2-klein-4b/
- https://developers.cloudflare.com/changelog/post/2026-01-15-flux-2-klein-4b-workers-ai/

## Adding Upstash (shared counters) later

Counters work without it: with no Upstash variables the app uses an in-memory store (per server instance, reset on restart). For real limits on Vercel:

1. In the Vercel dashboard open the project, go to Storage / Marketplace, and add Upstash Redis (free plan).
2. Vercel injects the variables into the project. Run `vercel env pull` (writes `.env.local`) or copy the values into `.env` to use them locally (this needs a linked project).

The code reads these pairs, in this order:

1. `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`
2. otherwise `KV_REST_API_URL` and `KV_REST_API_TOKEN`
3. if neither pair is complete: in-memory store

## Sources

- https://vercel.com/docs/cli/dev (`vercel dev`, `--local`, `--yes`, `--listen`)
- https://vercel.com/docs/frameworks/frontend/vite
