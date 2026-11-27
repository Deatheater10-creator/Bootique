# Pipeline setup (local, mock mode)

Steps for the owner, in PowerShell, from the project folder. Mock mode makes no paid or limited call.

Status: the owner confirmed that `/api/health` works locally and shows `mockMode: true`.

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
```n
Open `.env` and check that `MOCK_AI=1`. Leave the key fields empty for now. `.env` is git-ignored (`.gitignore` lists `.env`). Never commit it, never put keys in a `VITE_` variable.

A project linked with `vercel link` and `vercel env pull` may use `.env.local` instead.

## 4. Run the dev server

```powershell
npm run dev:api -- --local
```

Open the local URL it prints (usually http://localhost:3000).

Plain `npm run dev` (Vite only, http://localhost:5173) still works for the site, but it does not serve `/api`.

## If the Vercel CLI is missing

The server code is tested without the CLI:

```powershell
npm test
```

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
