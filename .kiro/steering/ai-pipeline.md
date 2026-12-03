---
inclusion: fileMatch
fileMatchPattern: "{api/**,src/ai/**,fixtures/**}"
---

# AI pipeline — prompts, schemas and flow

Three stages: **concept** (Gemini text) → **paint** (Nano Banana, 4 views) → **forge** (Tripo,
optional). Prompts below are starting points; tune wording, keep the rules.

## Shared system instruction (every Gemini text call)
> You are the head designer of BOOtique, a haunted costume boutique. You turn a visitor's wish
> into one Halloween costume that looks striking, means something personal to them, and could
> really be made or bought. Your humour is dry and playful, never mean. Follow these rules:
> no costumes based on ethnic, cultural or religious identity, real people, or mocking
> disabilities, bodies or tragedies; nothing sexualised; no realistic gore; costumes of fictional
> characters may be faithful to the character. If a wish breaks a rule, set
> `refused` and suggest a fun alternative instead. Answer only with JSON matching the schema.

## Stage 1 — Concept (`/api/concept`, `TEXT_MODEL`)
**New costume input:** `{ wish: string }`
**Alteration input:** `{ wish, current: Concept, alteration: string }` → return the updated
concept; keep the name unless the alteration changes the idea; fill `change_summary`.

**Prompt (new costume):**
> Wish: "{wish}". Design one costume. Name it with a short familiar phrase that gains a spooky
> double meaning (style: "Lost in Orbit", "Ghosted", "Fangs a Latte"). Write a cheeky one-line
> tagline. In `why_this_is_you`, connect the costume to the visitor's own words in 2 sentences,
> second person. `visual_brief` must describe the full costume precisely for an image model:
> garments, materials, textures, colours, accessories, silhouette — no people or faces; no written text or words; character emblems and symbols that are part of the costume are allowed; no real brand or product logos.

**Schema `Concept`:**
```js
{
  refused: null | { reason: string, alternative_wish: string },
  name: string,               // "Fangs a Latte"
  tagline: string,            // ≤ 20 words
  wish_quote: string,         // the visitor's words, shortened if long
  why_this_is_you: string,    // 2 sentences
  palette: [{ name: string, hex: string }],          // 3–5 colours
  pieces: [{ name: string, material: string, colour: string }],  // 3–8 pieces
  visual_brief: string,       // 60–120 words
  safety_notes: string[],
  change_summary: string | null   // alterations only
}
```

## Stage 2 — Paint (`/api/paint`, provider `IMAGE_PROVIDER`)
**Provider:** Cloudflare Workers AI (default), model from `CF_IMAGE_MODEL`
(`@cf/black-forest-labs/flux-2-klein-4b`), called by REST with multipart form data. Nano Banana
through Vertex (`IMAGE_MODEL`, 3:4) stays available with `IMAGE_PROVIDER=vertex`.
- Every Cloudflare view is **384×512** (3:4). Reference images must be smaller than 512×512, so
  the painted front view can be passed back as `input_image_0` for the side views and the front
  alteration edit. The server checks the reference's JPEG size first (400 if larger).
- The returned format is detected from the magic bytes (JPEG, PNG or WebP). A non-JPEG is sent
  with `jpeg:false` and the browser converts it with a canvas (`src/ai/jpeg.js`, max 1 MB).
- Quota, rate limit or capacity answers (HTTP 429 and similar) become `images_unavailable`
  (503, "Images are unavailable today. Please come back tomorrow."); the counters are released.
- `IMAGES_ENABLED=0` (or `false`) makes `/api/paint` answer `images_unavailable` before any
  counter work, in mock and real mode. `/api/health` reports `imagesEnabled`.

Views: `front`, `right`, `back`, `left` (90° apart). Paint `front` first and show it immediately;
then paint the other three **with the front image passed as a reference image**.

**Front prompt:**
```
Full-body photograph of a Halloween costume displayed on a faceless matte grey mannequin with a
simple stand. Costume: {visual_brief}. Colour palette: {palette}.
Front view, centred, the entire figure visible from head to stand, plain neutral grey background,
soft even studio lighting, sharp fabric detail. No people, no face; no written text or words; character emblems and symbols that are part of the costume are allowed; no real brand or product logos.
```
**Other views (with the front image attached):**
```
The attached image shows a costume on a mannequin. Show exactly the same costume on the same
mannequin, same background and lighting, seen from the {right side | back | left side}.
Keep every colour, material and detail consistent. Full figure visible. No written text or words; character emblems and symbols that are part of the costume are allowed; no real brand or product logos.
```
**Alteration:** edit the current front image with the change ("{alteration}"), keeping everything
else identical. The alteration prompt ends its instructions with: Full figure visible. No written text or words; character emblems and symbols that are part of the costume are allowed; no real brand or product logos.
Then repaint the other three views from the new front.

Return each image to the browser as soon as it is ready. Every version of the four views is kept.

## Stage 3 — Forge in 3D (`/api/forge`, `/api/forge-status`)
- Send the four views to Tripo as a **multi-view task** (multiple images cost the same as one).
  Check the docs for the exact task type, the view order it expects, image upload steps and
  output format. Request a GLB with texture.
- Tripo tasks are asynchronous: `forge` starts the task and returns its id; the browser polls
  `forge-status` every few seconds and shows progress.
- When finished, the GLB is downloaded once and stored in the wardrobe (result links may expire).
  Check the file size: Vercel functions have response size limits, so confirm with the owner how
  the GLB reaches the browser if it is too large to pass through a function.
- Show remaining Tripo credits (Tripo has a balance endpoint) and disable Forge politely when
  credits or limits run out. The painted turntable always keeps working.

## Errors (all stages)
Friendly, themed messages; never show raw errors or keys. Timeouts: text 30 s, image 60 s.
The text timeout is ONE deadline for the whole concept step (`CONCEPT_TIMEOUT_MS`, default
30000): retries, the fallback model and the ~2 s busy wait all count against it. Text retries:
busy (429/503) → same model once after ~2 s → `TEXT_MODEL_FALLBACK` once if set → `busy`;
invalid JSON/schema → one retry on the same model, never on the fallback. Up to 4 calls in total.
Safety refusals from Gemini or the image provider become a gentle "the spirits won't sew that one"
message with the suggested alternative.

## Mock mode (`MOCK_AI=1`)
`fixtures/` holds one complete costume: concept JSON, four view images, a small GLB. Every stage
returns these with realistic delays (concept ~1 s, each view ~2 s, forge ~10 s with progress).
