---
inclusion: always
---

# Project structure

## New code for BOOtique
```
api/                      # Vercel serverless functions (server only, holds the keys)
  concept.js              # wish (+ optional current concept and alteration) -> concept JSON
  paint.js                # concept -> one view image (front, right, back or left)
  forge.js                # start a Tripo multiview task from the four views
  forge-status.js         # check a Tripo task, return the GLB when finished
  _lib/                   # shared server helpers: clients, prompts, schemas, limits, mock data
src/
  ai/                     # browser-side helpers that call /api (never call Gemini/Tripo directly)
  three/                  # 3D viewer for forged GLB models (lazy loaded)
  storage/wardrobe.js     # save/list/delete costumes in IndexedDB (currently a stub)
  pages/                  # existing pages: home, discover, create, wardrobe, about
public/showcase/          # pre-made showcase costumes: concept JSON, view images, GLB models
fixtures/                 # mock-mode data (no real keys or user data)
```

## Existing code — legacy
- `src/engine/*`, `src/data/*` (2D layered-SVG renderer and fixed outfit catalogue),
  `dev/3d-poc*`, `scripts/gen-*`: built for the previous plan. Do not extend them.
  Useful pieces may be reused (e.g. GLB loading, orbit controls and disposal logic from
  `dev/lib/poc-3d.js` and `dev/lib/poc-view.js`; IndexedDB code from `src/storage/media.js`).
- Removing legacy code happens only in a dedicated cleanup task approved by the owner.
- Old specs are archived in `docs/archive/specs/` for reference. They are not active work.

## Rules
- One responsibility per file; prompts and schemas live in `api/_lib/`, not inside handlers.
- The browser never sees API keys; it only talks to `/api/*`.
- `.kiro/` (steering, specs, hooks) is committed — it is part of the hackathon submission.
