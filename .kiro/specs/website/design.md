# Design Document

## Overview

This design builds the BOOtique website on top of the finished `ai-pipeline` spec. Three experiences share one haunted world: Home (hero video + pop-up book), Create (tailor or scientist story around the existing `src/ai` helpers) and Wardrobe (dusty wardrobe hiding the showcase). Everything is vanilla JS ES modules, the existing hash router, GSAP + Lenis, and original art made with CSS, SVG, canvas and Three.js. No new dependency, no audio or image files, no ffmpeg.

The owner has approved every item that was marked PROPOSAL in the first draft; those items are now marked **Approved**. Wording is never final: every string goes in `src/content/copy.js`, existing hero wording is reused unchanged, new text is `TODO`.

Decisions taken from the code that was read:

- `src/main.js` router, `src/animations.js` (Lenis driven by the GSAP ticker, `lenis.on('scroll', ScrollTrigger.update)`, `killPageAnimations`) already do what the Home scroll journey needs. No `scrollerProxy` is required because Lenis scrolls the real window.
- `src/ai/*` is used as is: `createConcept`, `alterConcept`, `paintFront`, `paintSides`, `AiError`, `ensureJpeg`/`canvasToJpeg`. `forgeCostume` is never imported by the new site.
- `dev/pipeline.js` shows the wiring pattern: an `AbortController` per run, `paintFront` first (throws on failure, so sides are never requested), then `paintSides` with `onView` and `onViewError` callbacks. The Create page follows the same order.
- Painted images are 384×512 JPEG data URLs (`{view, dataUrl, jpeg, bytes}`), which keeps edge detection cheap.
- Mock mode returns `fixtures/view-*.jpg` with delays (concept ~1 s, each view ~2 s), so every flow can be developed with no cost.
- Dust, sparks and graphite dust use canvas 2D. Three.js is used only by the Loading_Scene (Req 10, 11.4). A particle count of a few hundred on canvas 2D is light and avoids loading Three.js on Home and Wardrobe.

## Architecture

```mermaid
flowchart TD
  main[src/main.js hash router] --> home[pages/home.js]
  main --> create[pages/create/index.js]
  main --> wardrobe[pages/wardrobe/index.js]
  main --> other[discover / about: kept, not in navbar]
  home --> gate[pages/home/gate.js]
  home --> how[pages/home/how-it-works.js]
  home --> lib
  create --> scenes[tailor.js / scientist.js]
  create --> draw[drawing/*]
  create --> sorry[sorry-moment.js]
  create --> ai[src/ai helpers]
  create -.dynamic import.-> loading[scenes/loading.js Three.js]
  wardrobe --> w[dust, skeletons, knob, board, case, mirror]
  subgraph lib [src/lib shared]
    audio[audio.js]; motion[motion.js]; lazy[lazy-video.js]; scrub[scrub-video.js]; trap[focus-trap.js]; show[showcase.js]; page[page-scope.js]
  end
  content[src/content/copy.js] --> home & create & wardrobe
```

### Module layout

```
src/
  content/copy.js              # all wording, t(key); TODO marks
  lib/
    audio.js                   # Audio_Engine + Mute_Toggle state, unlock on first click
    motion.js                  # reducedMotion(), onMotionChange()
    lazy-video.js              # IntersectionObserver, preload="none", poster/placeholder
    scrub-video.js             # Turn_Control (drag + arrows)
    focus-trap.js              # overlay focus trap + Escape + return focus
    showcase.js                # loads showcase.json with fallback
    page-scope.js              # per-page cleanup registry (Req 2.9)
    errors-story.js            # AiError.code -> copy key
  components/
    navbar.js                  # REPLACED (brand, links from copy, Mute_Toggle)
    mute-toggle.js             # new
    overlay.js                 # shared overlay shell (focus-trap + Esc)
  pages/
    home.js                    # REPLACED (hero + gate journey + how it works + footer)
    home/gate.js               # Gate_Section: gate, book, costume pop-ups, ScrollTrigger timeline
    home/how-it-works.js       # How_Section: pinned steps (restored from git, restyled)
    home/scares.js             # kept for the Wardrobe, not used on Home
    create/
      index.js                 # page factory, state, ai wiring
      path-chooser.js          # overlay, two buttons
      tailor-scene.js          # establishing scene + sketchbook (CSS/SVG)
      scientist-scene.js       # workshop + bench (built later)
      drawing/
        live-drawing.js        # procedural strokes on canvas during the wait
        line-art.js            # PURE: toLineArt, revealOrder
        reveal.js              # canvas glue: runs reveal, then colour fade
        sketch-pencil.js       # pencil mode (paths, graphite dust)
        bench-hammer.js        # hammer mode (paths, sparks)
      turntable.js             # four views, drag + arrows
      versions.js              # kept versions list
      sorry-moment.js
    wardrobe/
      index.js
      dust.js                  # canvas 2D
      skeletons.js             # SVG skeletons + spring physics
      spring.js                # PURE: spring/momentum step
      hidden-button.js         # knob + 15 s hint
      board.js                 # CSS 3D rotateY
      display-case.js          # approved
      fitting-mirror.js        # approved
  scenes/loading.js            # Three.js Points, dynamic import only
  styles/                      # new files (below)
```

Pages that are not listed (`discover.js`, `about.js`) stay in the repository with their routes, but are no longer linked from the navbar (approved). They are not deleted.

### Replaced vs kept

| File | Decision |
|---|---|
| `src/main.js` | **Kept**, edited: new routes' factories, shared footer text from copy, call `pageScope.dispose()` before each navigation, import new styles. Hash router unchanged. |
| `src/animations.js` | **Kept**. Reuse `initLenis`, `destroyLenis`, `killPageAnimations`, `scrollToElement`. Its `REDUCED_MOTION` constant is read once at load; new code uses `lib/motion.js` (live value). Hero/theme helpers stay unused by the new pages. |
| `src/components/navbar.js` | **Replaced** (brand name, links, wording from copy, Mute_Toggle added). Keep its drawer and focus-trap behaviour, but the trap moves to `lib/focus-trap.js`. |
| `src/pages/home.js`, `create.js`, `wardrobe.js` | **Replaced** (`create.js` and `wardrobe.js` become folders). |
| `src/ai/*`, `api/*` | **Kept, not touched**. |

### Navbar and transitions (Approved)

**Approved:** Navbar contains the brand "BOOtique" (also used in the footer and page titles), the links Home, Create and Wardrobe, and the Mute_Toggle. Discover and About are removed from the navbar; their files and routes are kept, not deleted. Mobile keeps the existing drawer.

**Approved:** Page transitions: a 300 ms cross-fade of `.page-view` (opacity only, no sliding). Under Reduced_Motion there is no fade.

### Art direction (Approved)

**Approved:** One dark world, drawn only with CSS, inline SVG and canvas.

- Palette: ink `#0d0a10`, aged paper `#d9c9a3`, cardboard `#8a6b4a`, candle amber `#f0b44c`, ectoplasm green `#7dffb2`, blood cherry `#7a1226`. Text on dark backgrounds keeps 4.5:1.
- Paper texture: an SVG `feTurbulence` noise filter used as a CSS `background-image` data URI on pop-up pieces and sketchbook pages, plus a low-opacity vignette. No bitmap.
- Skeletons: one SVG `<symbol>` (skull, rib cage, arms, legs) reused with small per-skeleton variations, each hung from a hanger line.
- Wardrobe: CSS gradients for wood panels, SVG for the door frame and the knob.
- Sketchbook: a CSS paper rectangle with ring-binding dots (SVG). Workbench: CSS wood plane with SVG tools (hammer, spanner, vials), built later.
- Fonts: the existing self-hosted ones (`fonts.css`).

### New styles

`src/styles/world.css` (palette variables, paper texture), `gate.css`, `how.css`, `create.css`, `wardrobe.css`, `overlay.css`, `a11y.css` (focus ring, `.visually-hidden`, reduced-motion overrides). Legacy CSS files are replaced as in the legacy list.

## Components and Interfaces

### `lib/motion.js`

```js
export function reducedMotion(): boolean            // matchMedia live
export function onMotionChange(cb): () => void      // returns unsubscribe
```
Every animation checks `reducedMotion()` when it starts and shows its final state if true. The one exception is the Hero video, which plays for everyone (owner's decision, Req 4.10).

### `lib/page-scope.js` (Req 2.9)

```js
export function createScope(): { add(disposeFn), dispose() }
```
Each page factory creates a scope, registers cleanups (event listeners, rAF ids, AudioEngine voices, Three.js disposal, GSAP contexts, `video.pause()` + `removeAttribute('src')`), and exposes `el.dispose`. The router calls `currentPage.dispose?.()` before clearing `main`. GSAP work uses `gsap.context()` so `ctx.revert()` removes tweens and ScrollTriggers.

### `content/copy.js` and `t(key)` (Req 1)

```js
export const copy = {
  'hero.label': 'Halloween 2026 Collection',
  'hero.headline.1': 'Tonight, you',   // lines as in existing home.js, character for character
  'hero.sub': 'Pick a mood, set your taste or leave it to the spirits, and we will conjure a full Halloween outfit you can actually wear.',
  'hero.cta': 'Conjure my outfit',
  'hero.cta2': 'Peek at the looks',
  'wardrobe.hint': 'Find and push the hidden button', // TODO
  'sorry.jp': 'ごめんなさい！',
  // every new string: // TODO
};
export function t(key) {
  return Object.hasOwn(copy, key) && typeof copy[key] === 'string' ? copy[key] : '';
}
```
Multi-string lists (tips) use keys `loading.tip.1..N`, read with `tList('loading.tip')` which returns existing entries in order. The exact hero line split is copied from `src/pages/home.js` when built. A page-code lint test scans `src/pages/**` and `src/components/**` for string literals in `textContent`/`innerHTML` templates only as a review aid, not a hard rule.

### `lib/showcase.js` (Req 1.4, 1.5)

```js
export const SHOWCASE_IDS = ['doomscroller','howliday-spirit','out-of-office','stress-ball'];
export function entryFor(id, json): { id, name, tagline, video, poster|null }   // PURE
export async function loadShowcase(fetchFn = fetch): Promise<Entry[]>
```
`showcase.json` shape (Approved; created with TODO placeholder names and taglines that the owner fills in):
```json
{ "costumes": { "doomscroller": { "name": "TODO name", "tagline": "TODO tagline", "poster": "/showcase/doomscroller.jpg" } } }
```
`entryFor` returns `name = id` without extension and `tagline = ''` when json is null, malformed, or lacks the id. The hero video `o-algo` is not a costume entry. `loadShowcase` catches every error and uses `entryFor(id, null)`.

### `lib/lazy-video.js` (Req 11.1–11.3)

```js
export function mountLazyVideo(videoEl, { src, poster, onFail }): dispose
```
Creates the video with `preload="none"`, `muted`, `loop`, `playsinline`, `poster` if one exists. An `IntersectionObserver` with `rootMargin: '100% 0px'` (one viewport) sets `src` and calls `load()` once. A second observer at threshold 0.5 plays/pauses (Req 7.8). A missing poster (no `poster` field, or the image `error` event) swaps in a `.video-placeholder` dark block. `error` on the video swaps in the poster or placeholder (Req 7.12). Posters are `.jpg` files next to each video, supplied by the owner (for example `public/showcase/doomscroller.jpg`); until one exists the dark placeholder stays. No tool creates them. The Hero video is the exception to lazy loading: it starts at once but the Hero text and button do not wait for it (Req 4.7), and it shows the poster or a dark background until `playing` fires.

### `lib/scrub-video.js` (Turn_Control, Req 7.9)

```js
// PURE
export function dxToTime({ startTime, dx, width, duration }): number   // in [0, duration)
export function stepTime({ time, direction, duration, steps = 12 }): number
// DOM
export function attachTurnControl(el, video, { steps = 12 }): dispose
```
- `dxToTime`: one full element width of drag = one full loop: `t = wrap(startTime + (dx / width) * duration, duration)`, where `wrap` is a positive modulo that never returns `duration`. Dragging right increases time. This assumes one loop is one 360° turn (confirmed by the owner for every showcase video; not used for `o-algo.mp4`).
- `stepTime`: Left/Right arrow changes time by `duration / steps` with wrap. 12 presses give a full turn and visit 12 evenly spaced angles.
- DOM: `pointerdown` pauses the video and captures the pointer, `pointermove` sets `video.currentTime`, `pointerup`/`pointercancel` calls `play()` again (looping resumes). Element gets `tabindex="0"`, `role="group"`, and an `aria-label` from copy. Arrow key pauses, steps, and resumes play after 1.2 s of no key. `touch-action: pan-y` lets vertical page scroll continue on touch.
- Reduced motion: the video does not autoplay, it is paused at the poster frame (`currentTime = 0`) and stays scrubbable. When the video has not loaded yet, scrubbing first triggers the lazy load.
- The same module serves the Fitting_Mirror, with the same `steps`.

### `lib/audio.js` (Req 3)

```js
export const audio = {
  unlock(),            // creates/ resumes AudioContext on first pointerdown/keydown
  isMuted(), setMuted(bool), toggle(),
  onChange(cb),
  play: { click(), pencilStart(), pencilStop(), hammerStart(), hammerStop(), spark(), creak(), boing(), sting(), speak(text, opts) },
  stopAll(),
};
```
- State: `muted` is stored in `sessionStorage['bootique.muted']` (`'1'`/`'0'`) so it survives page changes within the session. A read failure means not muted. The module reads it once and keeps a copy.
- Unlock: a one-time capture listener on `document` for `pointerdown` and `keydown` creates the `AudioContext`. Before it, `play.*` is a no-op (Req 3.2). Missing `AudioContext` makes every `play.*` a no-op (Req 3.8, 6.12).
- Voices (all synthesised, each returns a handle that is also tracked for `stopAll`):
  - pencil scratch: looped short noise buffer through a band-pass filter (about 2–5 kHz) with a gain envelope of random bursts every 80–200 ms.
  - hammer: noise burst (30 ms) plus a sine at 180 Hz decaying to 60 Hz over 120 ms.
  - sparks: 40 ms high-passed noise, random gain.
  - creak: sawtooth oscillator with frequency glide 90 → 60 Hz and a low-pass, or slowed filtered noise.
  - click: 15 ms triangle blip at 900 Hz.
  - boing: sine glide, see Home scroll journey.
  - scare sting: a low square plus noise burst, 0.4 s, gain capped at 0.35.
- Reduced motion (Req 3.7): `play.sting`, `creak`, `boing`, `pencil*`, `hammer*` and `spark` are no-ops. `click` and `speak` (visitor-triggered) still play.
- Mute: `setMuted(true)` calls `stopAll()` and `speechSynthesis.cancel()`. The master gain is set to 0 so nothing new plays.
- Speech: see Sorry_Moment.
- `components/mute-toggle.js` is a `<button aria-pressed="true|false">` with text from copy, subscribed through `onChange`, which also lets two toggles stay in sync.

### `lib/focus-trap.js` (Req 2.5, 2.6)

```js
export function nextFocusIndex(count, index, shift): number      // PURE, cyclic, -1 start handled
export function trapFocus(container, { onEscape, returnTo }): release
```
Focusable selector: `a[href], button:not([disabled]), input, textarea, [tabindex]:not([tabindex="-1"])`. `trapFocus` focuses the first focusable (or the container with `tabindex=-1`), handles Tab/Shift+Tab with `nextFocusIndex`, handles Escape by calling `onEscape`, and on release focuses `returnTo` (the opener). The mobile drawer in the navbar uses this too.

### `lib/errors-story.js` (Req 6.10)

```js
export function storyMessage(err): string
```
Maps `AiError.code` to a copy key: `limit_reached` → `err.story.limit`, `timeout` → `err.story.timeout`, `busy` → `err.story.busy`, `images_unavailable` → `err.story.images`, `network`, `internal_error`, `store_unavailable`, `missing_env`, `conversion_failed`, `invalid_token`, `bad_request` → `err.story.generic`-style keys (wording TODO). `aborted` returns `''` (nothing shown). The helper's friendly `err.message` is shown as a second small line, never replaced by raw text, so the "helper's friendly message" in Req 6.10 stays visible. Unknown code → generic story text.

### Home page

`pages/home.js` builds: Hero section, Gate_Section, How_Section, footer with the brand "BOOtique" and the credit line `t('footer.tripo')` = "Showcase models made with Tripo Studio" (Req 5.8). The same credit line appears under the Wardrobe Display_Case (Req 7.14). The old home slideshow, marquee and upload zones are gone.

Hero: `<video>` (`o-algo.mp4`, 12 s, three turns with bright face flashes; muted, loop, playsinline, `aria-hidden="true"`, `tabindex="-1"`), a dark overlay `rgba(10,8,14,.62)` chosen to keep text above 4.5:1 (checked by hand with a contrast tool). The Hero video is a background only: it gets no `attachTurnControl` and cannot be dragged. Text and the "Conjure my outfit" `<a href="#/create">` render in the first paint.

Flashing (owner decision): the Hero video always plays for every visitor, including under Reduced_Motion, with no opt-out and no still-image fallback. `public/showcase/o-algo.jpg` is only the poster shown until the video starts playing (or the dark background if that file is missing or the video cannot load). This differs from the general rule in `.kiro/steering/tech.md` ("respect prefers-reduced-motion"); the owner has decided it on purpose, and the Flash_Warning is the only safeguard. A short **Flash_Warning** notice (for example "⚠ Contains flashing images"; wording `TODO` in `copy.js`, key `hero.flashWarning`) is shown to every visitor on the first screen as a small `role="status"` element. It fades out after 5 seconds or on the visitor's first click, whichever comes first; under Reduced_Motion it is removed without the fade. Its timer and click listener are removed on dispose.

### Home scroll journey (Req 5)

**Owner decision (approved, replaces the earlier pop-up book, showcase cards and Scares on Home).** After the Hero (unchanged), Home is one scroll journey. Every section fills the viewport, is pinned and scrubbed by GSAP ScrollTrigger (Lenis already feeds `ScrollTrigger.update`, so the window scroller is used), and uses `pin: true` with `scrub`. Each section builds its timeline inside `gsap.context()` and is reverted by the page scope.

**Gate_Section (`pages/home/gate.js`, `styles/gate.css`), about 400vh of scroll, pinned:**

1. Full-screen night scene: fog layers, moonlight. Large iron gate with the title from `copy.js` arched over it.
2. Gate doors creak open (`rotateY` on each door, `audio.play.creak()`), the camera pushes through the gap (stage `scale` plus fog layers parting), revealing a giant open paper pop-up book filling the screen.
3. Costumes spring up one after another, in this order: witch on a broomstick (also swoops across), vampire (rises, cape), mummy, werewolf, skeleton, stitched monster, ghost. Each pop-up is a three-step timeline: spring coil squash (`scaleY` down), "boing" launch with overshoot (`back.out`/`elastic`, `audio.play.boing()`), wobble settle (damped `rotate`). Each has one short line from `copy.js` (TODO wording, e.g. "Witches have trusted BOOtique since 1692.").
4. Paper feel: cast shadow, a slight fold crease, hinge at the base (`transform-origin: 50% 100%`).
5. Images: `public/assets/popups/{gate,witch,vampire,mummy,werewolf,skeleton,monster,ghost}.png`. A white background is removed with `mix-blend-mode: multiply` on the paper page (or PNG alpha). If a file is missing or errors, the piece renders inline SVG art instead (the files are not present yet, so the SVG fallback is what ships first).
6. `audio.js` gets two new voices, `creak()` (already listed) and `boing()` (sine with a fast upward-then-down frequency glide, about 0.25 s). Mute and Reduced_Motion rules apply as for every other voice.

**How_Section (`pages/home/how-it-works.js`, `styles/how.css`):** restores the old site's "How it works" scroll sections. The source is `initHowScroll` in the previous `src/pages/home.js` (`git show HEAD:src/pages/home.js`, or an earlier commit if HEAD no longer has it) and its CSS. Each step is pinned and revealed by scroll, restyled to the BOOtique palette, wording from `copy.js`. The footer follows (brand plus Tripo credit line, unchanged).

**Reduced_Motion:** no timelines are created. Each section shows as a static full-screen frame: gate open, book open with all costumes up, all How steps visible. The creak and boing do not play.

**Removed from Home:** showcase cards, Scares and `popup-book.js`. **Kept for the Wardrobe:** `lib/scrub-video.js` (Turn_Control), `lib/lazy-video.js` and `pages/home/scares.js` are still used by the Wardrobe Display_Case and Fitting_Mirror (Req 7).
### Create page

State kept in `create/index.js` (memory only, nothing persisted here):

```js
{ path: 'tailor'|'scientist'|null, wish, versions: [{concept, paintToken, views:{front,right,back,left}}], current: index,
  busy: bool, controller: AbortController }
```
`versions` keeps every earlier version (Req 6.6); selecting one sets `current` and redraws from its views with no AI call. Alteration is: `alterConcept({wish, current: v.concept, alteration})` → new concept/token → `paintFront({concept, paintToken, frontImage: v.views.front, alteration})` → push a new version. "Paint 360°" calls `paintSides({concept, paintToken, frontImage, onView, onViewError})`. A view that errors keeps its slot with a retry button calling `paintSides({missing:[view]})` with the same token.

Flow, tailor path:

1. Path chooser: `overlay.js` + `trapFocus`, two real buttons. Choosing sets `path` and starts the scene. Escape on the chooser has nothing to return to, so it is a non-dismissable first choice; the opener is the page itself (focus returns to the heading).
2. Establishing scene ≤ 6 s: GSAP timeline on a CSS/SVG shop (shelves, hanging dress forms, a window with a flickering light via a CSS opacity keyframe), dust on a small canvas (reuse `wardrobe/dust.js`), creak sounds, then a camera-move (`scale` + `translate`) into the sketchbook. A "Skip" button is shown on every establishing scene (approved; helps keyboard users and demos). Reduced motion skips it.
3. Wish_Box on the sketchbook (a `<form>` with `<label>`, `<textarea>`, submit button). Wish text is kept on refusal (Req 6.9).
4. Concept text: `typeText(el, str, {group: 2, interval: 35})` reveals a few characters at a time, using a `span` with `aria-live="polite"` that receives the full text at once for screen readers (the typing is visual only, by writing the full string into a visually hidden node).
5. Paint wait: Live_Drawing (below). `Loading_Scene` shows only if no Live_Drawing is playing (Req 10.1), for instance during the concept step.
6. Arrival: line-art reveal, colour fade.

### Live_Drawing, Line_Art and reveal (Req 6.4–6.5, 9.3–9.4)

The canvas is 384×512 internal size (same as the images), scaled by CSS. Pipeline:

```mermaid
sequenceDiagram
  participant UI
  participant LD as live-drawing
  participant AI as paintFront
  participant LA as line-art (pure)
  participant R as reveal
  UI->>LD: start(mode) on wish submit
  UI->>AI: paintFront(...)
  LD->>LD: draw procedural strokes along silhouette path (loops until image)
  AI-->>UI: image {dataUrl}
  UI->>LD: finishStrokes() (quick)
  UI->>LA: toLineArt(downscaled ImageData)
  LA-->>R: mask + revealOrder
  R->>R: grow mask along pencil/hammer order
  R->>UI: fade colour image over line art
  UI->>LD: stop() (audio stops)
```

**Live_Drawing during the wait (never blank).** A pre-made SVG path set `SILHOUETTE_PATHS` (head, neck, shoulders, torso, arms, skirt/legs, stand; about 8 paths written as `d` strings in `live-drawing.js`) outlines a generic costume figure on the mannequin (approved: a generic pencil outline is used while the AI paints; it does not adapt to the concept). Each loop, `live-drawing.js` samples points along each path (`path.getPointAtLength`), adds jitter (±1.5 px, low-frequency noise) and draws short strokes frame by frame with `ctx.lineTo`, so it looks hand-drawn. After the outline is complete it adds hatching strokes (parallel lines clipped to the figure by `ctx.clip`) and then erases to start a new loop slowly (alpha fade of 25%) so the area is never empty, until the image arrives, an error is shown or the page is left. The pencil tip is a small SVG pencil that follows the current point; graphite dust is a canvas 2D particle emitter of about 60 live particles (spawn at the tip, drift down, fade over 600 ms). Scientist mode uses the same path set but draws as hammer-hit "welds": short straight segments appear on each hammer strike (a hammer SVG rotates 35° and back on a 450 ms cycle), with sparks (about 40 canvas particles, orange, short life) at the strike point. Reduced motion: a static half-finished sketch is shown (the paths drawn once, no tip, no particles).

**Line art conversion.** Pure functions in `line-art.js`, no DOM:

```js
/** rgba: Uint8ClampedArray (w*h*4). Returns Uint8ClampedArray(w*h) with values 0 or 255 (255 = ink). */
export function toLineArt({ data, width, height }, { threshold = 90, blur = true } = {}): Uint8ClampedArray
/** mask: Uint8ClampedArray (w*h) from toLineArt. Returns Uint32Array of the indices where mask===255,
    each exactly once, in reveal order. */
export function revealOrder(mask, width, height, mode: 'pencil'|'hammer', seed = 1): Uint32Array
```

- `toLineArt`: grayscale (0.299/0.587/0.114), optional 3×3 box blur to remove JPEG noise, Sobel Gx/Gy, magnitude `min(255, hypot(gx, gy) / 4)`, then `mag >= threshold ? 255 : 0`. Borders are 0. Output length is `width * height` and every value is 0 or 255. The image is drawn first to an offscreen canvas at the image size (384×512 or the natural size of the decoded image, capped at 512 on the long side), `getImageData` gives the pixels. A 384×512 image is ~196 k pixels, so Sobel in JS takes a few ms.
- `revealOrder`: `pencil` sorts the ink pixels in scanline bands (bands of 12 rows, left to right then right to left alternating, like hatching), with small seeded jitter inside a band; `hammer` orders by distance from a seeded sequence of strike centres (about 24 centres picked from ink pixels, each strike reveals the nearest ~1/24 of the pixels, in strike order). Both return a permutation of the ink indices (no duplicates, none missing). The seed makes tests deterministic.
- `reveal.js` (DOM glue): paints ink pixels onto a transparent `ImageData` in chunks sized by elapsed time (target 1.6 s total, 2.4 s max), moves the pencil/hammer sprite to the last revealed pixel of the chunk, then fades the colour `<img>` in over the line art (opacity 0 → 1 over 700 ms, line art fading to 25%). Reveal pixels are drawn 2×2 px with a dark graphite colour, so thin edges read as pencil lines.
- **jpeg:false images:** `paintFront` and `paintSides` already return images through `ensureJpeg`, which runs `canvasToJpeg` for any `jpeg:false` result (this needs a canvas, so it works in the browser). The website never reads image bytes before that, so line art always starts from a JPEG data URL. If the canvas cannot decode or `getImageData` throws (for example a tainted canvas), `reveal.js` skips the line art and shows the colour image with a plain fade (Req 2.10).
- **Alterations (Req 6.6, 9.5):** the pencil erases the old line art by sweeping the reverse `revealOrder` for 0.6 s (erasing pixels from the canvas, eraser crumb particles), the colour image fades out, Live_Drawing runs while `alterConcept` + `paintFront` run, and the new image goes through the same line-art reveal. Scientist: the old plate "comes apart" (reverse hammer order with sparks), and a rebuild plays. The earlier version stays in `versions` and is selectable.
- **Sides:** each side view appears as a sketchbook page (or bench plate) as soon as `onView` fires, with the same quick reveal (0.9 s); under Reduced_Motion it is shown directly. If sides are slow, the page shows a drawing-in-progress placeholder using `live-drawing` in "idle" mode (outline only) in that slot.
- Pencil/hammer audio starts with `Live_Drawing.start()` and stops in `stop()`; `scope.add(audio.stopAll)` covers page changes.

### Turntable (Req 6.7, 9.6)

`turntable.js` shows the four views in order front → right → back → left as stacked pages (`.sketch-page`) in a `perspective` container. Pointer drag maps `dx` to a continuous angle `a = wrap(a0 + dx / width * 360, 360)`; views are chosen with `index = round(a / 90) mod 4` and a CSS `rotateY` flip animates between two neighbours (a missing view shows a pending page, not an error). Arrow keys change by one view (90°). It is `role="group"`, `tabindex="0"`, with `aria-label` and `aria-live` announcing "view n of 4" from copy. The pure functions `angleFromDrag` and `viewIndex` are in `turntable.js` and tested.

### Sorry_Moment (Req 8)

- Opened from the "Forge in 3D" button (always present once a front image exists) and from a "Done" button.
- **Approved:** "finishes" means pressing "Done" (shown after the Turntable has all four views or after the visitor has at least a front view) or pressing "Forge in 3D". Opening is never automatic, so a visitor still working is not interrupted.
- Overlay: `overlay.js` (role `dialog`, `aria-modal`, `aria-labelledby` heading) with `trapFocus`; Escape closes; focus returns to the button that opened it.
- Content: `t('sorry.jp')` large, then the written pop-up text (`t('sorry.body')` TODO) and two buttons: a link-button to `#/wardrobe` and a close button (returns to the costume, state unchanged, Req 8.7). `forgeCostume` is not imported anywhere in `src/pages/create/*` (a test greps for it).
- Speech, in `audio.speak`:
  1. If `speechSynthesis` is missing or muted → no speech.
  2. `getVoices()` filtered to `v.lang` starting with `ja` (prefer `ja-JP`). If the list is empty, wait for one `voiceschanged` event (with a 1 s timeout); if still none → text only.
  3. `new SpeechSynthesisUtterance('ごめんなさい！')` with `lang = 'ja-JP'`, `voice`, `pitch = 1.8`, `rate = 1.15`, `volume = 1`. Spoken once, only the Japanese phrase (the rest is text).
  4. Once per browser session: before speaking, the Sorry_Moment checks `sessionStorage['bootique.sorrySpoken']`; if it is `'1'` there is no speech. The flag is set to `'1'` only when the phrase is actually spoken, so a muted or voice-less first opening does not use up the spoken line. A storage error means "not spoken yet" for that call and the flag is kept in memory instead. Later reopenings in the same session show the text only. `speechSynthesis.cancel()` is called before speaking and when the overlay closes or mute is pressed.
  5. Any exception is swallowed.
- Reduced motion: the overlay appears with no animation (no scale/fade). Speech still plays because the visitor triggered it (Req 3.7).

### Loading_Scene (Req 10)

`scenes/loading.js`:

```js
export async function showLoading(container, { tips, intervalMs = 4000 }): Promise<{ dispose }>
```
- On first need: `const THREE = await import('three')` (cached by the browser module system; `try/catch` → tips only, Req 10.7).
- `THREE.Points` with about 600 particles (`BufferGeometry`, `PointsMaterial`, additive blending, size ~0.05, green-white soft sprite generated from a small canvas texture), slow drift with sine noise in a `requestAnimationFrame` loop paused when the tab is hidden.
- Pointer: `pointermove` (touch included) converts to scene coordinates; particles within a radius of 1.2 units get a velocity pushed away from the pointer, damped each frame.
- Tips: `tList('loading.tip')`, one shown at a time in an `aria-live="polite"` element, replaced every 4000 ms (`setInterval`, cleared on dispose). In Reduced_Motion the particles are rendered once (single frame, no loop) and the tip text changes without a transition.
- `dispose()`: stops rAF, clears the interval, removes listeners, calls `geometry.dispose()`, `material.dispose()`, `texture.dispose()`, `renderer.dispose()`, `renderer.forceContextLoss()`, and removes the canvas. A new call after dispose creates a fresh scene (Req 10.8).
- Used only when `Live_Drawing` is not running (concept step and any other wait).

### Wardrobe page (Req 7)

Layout (all inside `.wardrobe-stage`, 3D `perspective: 1600px`): CSS wooden interior (back board, two side panels, a top shelf), the Skeleton_Row, the Hidden_Button, then (after the press) the back board's other face with the Display_Case.

- **Dust (`dust.js`):** canvas 2D, about 300 particles (fewer at width < 600). Phase 1: dense overlay of drifting grey-brown dots (alpha 0.5) with a haze. Phase 2 (after about 1.5 s): particles get an outward velocity and gravity and fade, finishing within 4 s of the start (under the 5 s limit); the canvas is removed. A lighter ambient dust keeps drifting at low density (about 30 particles) after the clear. Reduced motion: no dust, interior shown clear.
- **Skeleton_Row (`skeletons.js`, `spring.js`):** **Approved: 7 skeletons** (≥ 5 required), each 160 px wide in a row about 1.4× the visible width, hanging from a rail with SVG hangers. Each skeleton is a group with the head, rib cage, arms and legs as `<g>` parts using CSS transforms. A pure spring step simulates a pendulum per skeleton:
  ```js
  export function springStep({ angle, velocity }, { target = 0, k = 40, damping = 3.2, dt }, impulse = 0): { angle, velocity }
  ```
  Pointer movement over a skeleton adds an impulse proportional to horizontal pointer velocity (`vx` smoothed over the last 3 events); drag (pointer down + move) also scrolls the row horizontally with inertia (`offset += v * dt; v *= 0.94` per frame) and gives all skeletons an impulse proportional to `v`. After release the row coasts to rest (stops when `|v| < 0.02` and all `|angle| < 0.2°`), then the rAF loop stops. Angles are clamped to ±35° so the simulation stays stable. Arrow keys on the focused row (`tabindex="0"`) apply a fixed impulse (Req 2.3). Reduced motion: the row is static, scrollable with the arrow keys/native scroll (`overflow-x: auto` fallback), no sway.
- **Hint text:** shown when the Dust_Layer has cleared (Req 7.4), `t('wardrobe.hint')`.
- **Hidden_Button (`hidden-button.js`):** a real `<button class="knob" aria-label=…>` positioned absolutely at the top-most inner right corner (`top: 2%; right: 2.5%`, on mobile `top: 1.5%; right: 2%`), 28×28 px (44×44 px hit area using padding for touch), drawn with an SVG worn-brass knob. It is last in the DOM order so keyboard Tab reaches it after the skeleton row. A 15 s `setTimeout` starts after the hint appears; if the button was not pressed, class `is-glowing` runs a faint box-shadow pulse (CSS, 2.4 s cycle, opacity changes only, no flashing). The timer is cleared on press and on dispose. Under Reduced_Motion the glow is a static soft ring (no pulse).
- **Board rotation (`board.js`):** on press: `audio.play.click()` (errors swallowed, Req 7.13), then a GSAP tween rotates `.back-board` `rotateY` from 0 to 180° over 1.4 s with `transform-style: preserve-3d` and `backface-visibility: hidden` on the two faces; creak sound during the rotation. Focus moves to the Display_Case heading when done. Reduced motion: the faces are swapped instantly (display toggle).
- **Approved: Display_Case.** The back face is a dark wood cabinet with a candle on each side (CSS gradient glow, a slow opacity flicker 0.85–1, no more than 2 changes per second) and an arched niche per Showcase_Costume (four niches in a row on desktop, 2×2 on mobile). Each niche is a `<button class="niche">` containing the lazy-loaded looping video (dim at `filter: brightness(.45)`, `brightness(1)` on hover/focus) with the name below. If the video fails, the niche shows name and tagline (Req 7.12). A "Back to the wardrobe" button rotates the board back (approved). Under the case a credit line `t('footer.tripo')` ("Showcase models made with Tripo Studio") is shown.
- **Approved: Fitting_Mirror.** Choosing a niche opens a full-screen overlay styled as a tall arched mirror with a candle-lit frame. It holds the costume video (loop, `Turn_Control` with drag and arrow keys), name and tagline, and a close button. Focus: `trapFocus`, focus the close button first, Escape closes, focus returns to the niche that opened it (Req 2.5–2.6). Reduced motion: no frame animation, video paused on its first frame and still scrubbable.

## Data Models

```js
// copy.js
type Copy = Record<string, string>;                       // flat keys; absent key -> t() returns ''

// showcase.json (approved shape; TODO placeholder content that the owner fills in)
{ "costumes": { "<id>": { "name": string, "tagline": string, "poster"?: string } } }
// entryFor() result
{ id: string, name: string, tagline: string, video: `/showcase/${id}.mp4`, poster: string|null }

// create state
Version = { concept, paintToken, views: { front?, right?, back?, left? } }   // image = { view, dataUrl, jpeg, bytes }

// line art
Mask = Uint8ClampedArray(w*h)   // values 0 or 255
Order = Uint32Array             // indices into Mask where mask === 255
```

Legacy code listing (Req 11.5, 11.6). **Nothing is deleted by this spec.** Removal happens only in a dedicated cleanup task that the owner approves; it is not part of this spec's tasks unless the owner says so.

| Path | Action | Tests that cover only it |
|---|---|---|
| `src/pages/home.js` | Replace (new home) | `tests/viewer-dom.test.js` (if it renders the old home; to check) |
| `src/pages/discover.js`, `src/pages/about.js` | Kept with their routes, removed from the navbar only (approved); not deleted | none found |
| `src/components/garment-preview.js`, `src/components/viewer-logic.js` | Archive | `viewer-logic.test.js`, `viewer-dom.test.js`, `viewer-css.test.js` |
| `src/engine/*` | Archive | `renderer`, `silhouette`, `silhouette-rules`, `fit-check`, `fit-check-3d`, `fit`, `hit-test`, `motion`, `pose-readiness`, `structure`, `closure`, `broken-image`, `standing-back`, `back-body`, `back-panel`, `back-templates`, `cape-asset`, `superhero-templates`, `vampire-templates`, `midnight-vanguard`, `nocturne-count`, `materials`, `catalogue` tests |
| `src/data/*` | Archive | `catalogue.test.js`, `materials.test.js`, `nocturne-count.test.js` and other engine tests that import the data |
| `src/styles/{costume,garment-preview,smoke,home}.css` | Replace | `viewer-css.test.js` |
| `dev/3d-poc*`, `dev/lib/poc-*`, `dev/catalogue*` | Archive | `poc-3d`, `poc-bench`, `poc-report`, `poc-view` tests |
| `scripts/gen-*` (`gen-avatar.mjs`, `gen-cape.mjs`), `scripts/{fit-check,verify-cape,inspect-glb,make-fixtures}.mjs` | Archive `gen-*` (listed in Req 11.5); the others are left alone | none identified |
| `src/storage/media.js`, `database.js` | Keep (IndexedDB code is reusable) | none |

The mapping from tests to legacy files is from a file listing and file names only; the cleanup task must confirm each import before any test is removed. `dev/pipeline*` and `src/ai/*` tests are not legacy.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Only the pure functions are covered by properties. Canvas, audio, 3D and layout are checked by example tests or by hand.

### Property 1: Copy lookup is always a string

*For any* key (including the empty string, `__proto__`, `constructor`, `toString` and any random string) and any copy object, `t(key)` returns a string, and returns `''` when the key is not an own property of the copy object.

**Validates: Requirements 1.6**

### Property 2: Showcase fallback naming

*For any* costume id and any value of the parsed showcase data (null, non-object, object without the id, entry with non-string fields), `entryFor(id, json)` returns a name equal to the id without extension and an empty tagline; for a valid entry it returns the entry's name and tagline.

**Validates: Requirements 1.4, 1.5**

### Property 3: Scrub mapping stays in range and is monotonic

*For any* duration > 0, start time in `[0, duration)`, width > 0 and drag distance dx, `dxToTime` returns a value in `[0, duration)`, and for dx values within one width, increasing dx never decreases the unwrapped time (the wrapped result increases by exactly `Δdx/width*duration` modulo duration).

**Validates: Requirements 7.9**

### Property 4: Arrow steps cover every angle

*For any* duration > 0, any start time and a step count N, pressing the right arrow N times returns to the start time (within float tolerance), visits N distinct times spaced `duration/N` apart, and a left press undoes a right press.

**Validates: Requirements 7.9**

### Property 5: Line art is binary and the same size

*For any* image data of width 1 to 64 and height 1 to 64 with arbitrary pixel values, `toLineArt` returns an array of length `width*height` in which every value is 0 or 255.

**Validates: Requirements 6.5**

### Property 6: Reveal order is a permutation of the line-art pixels

*For any* binary mask, any mode (`pencil` or `hammer`) and any seed, `revealOrder` returns each index where the mask is 255 exactly once and no other index.

**Validates: Requirements 6.5, 9.4**

### Property 7: Mute state round-trips

*For any* sequence of `setMuted` calls, reading the state from a fresh `audio` module instance over the same `sessionStorage` returns the last value set; and `isMuted()` is `false` when storage holds no value or throws.

**Validates: Requirements 3.3, 3.5, 3.6**

### Property 8: Focus trap cycles

*For any* count of focusable elements n ≥ 1 and any current index, `nextFocusIndex` with Tab returns an index in `[0, n)`, applying it n times returns to the start, and Shift+Tab is its inverse.

**Validates: Requirements 2.5**

## Error Handling

| Situation | Behaviour |
|---|---|
| `createConcept` returns `{refused}` | Show `reason` and `alternative_wish` as handwritten/typewriter text; wish stays in the Wish_Box (Req 6.9). |
| `AiError` from `createConcept`, `alterConcept`, `paintFront`, `paintSides` | `storyMessage(err)` plus the helper's friendly `err.message`; everything drawn stays; retry button for the failed step; no raw text (Req 6.10). `aborted` shows nothing. |
| One side view fails | `onViewError` puts a retry button in that slot; the other views keep working. |
| `limit_reached`, `images_unavailable` | Story message; Turntable keeps working with the views already painted. |
| `showcase.json` missing/invalid | `entryFor` fallback names (Req 1.5). |
| Poster missing | Dark `.video-placeholder` until the owner supplies the `.jpg` (Req 11.3). |
| Video error / `play()` rejection | Poster or placeholder, name and tagline stay; no error shown (Req 2.10, 5.10, 7.12). |
| AudioContext or speechSynthesis missing, autoplay blocked, speech throws | Silent no-op, flow continues (Req 3.8, 6.12, 7.13). |
| `getImageData` / decode fails during line art | Skip line art, plain colour fade. |
| Three.js import fails | Tips only, AI call continues (Req 10.7). |
| `sessionStorage` blocked | Mute state kept in memory only. |
| Page left mid-flow | `scope.dispose()` aborts the `AbortController`, stops audio, cancels rAF, disposes Three.js, `ctx.revert()` for GSAP, pauses videos (Req 2.9). |

## Testing Strategy

Property-based testing applies to the pure helpers only (`t`, `entryFor`, `dxToTime`, `stepTime`, `toLineArt`, `revealOrder`, mute storage, `nextFocusIndex`). UI, audio and visuals are not suited to it and use example tests or a manual review.

- **Runner and libraries:** `node --test` through the existing `npm test` setup, `fast-check` (already installed) for properties, `jsdom` for DOM pieces. Each property is one `fc.assert(fc.property(...))` with `numRuns: 100` minimum and a comment tag in the form `// Feature: website, Property N: <title>`.
- **Property tests:** Properties 1–8 above, in `tests/website/*.test.js`.
- **Example tests (jsdom):**
  - `mountLazyVideo`: `preload="none"` and missing poster gives a placeholder; fake `IntersectionObserver` sets `src` only on intersection.
  - `attachTurnControl`: pointer drag and arrow key change `currentTime` on a stub video; release resumes play; reduced motion leaves the video paused.
  - Mute toggle: `aria-pressed` follows state; no sound call before the first click (stub `AudioContext`).
  - Sorry_Moment: the Japanese text is present with and without voices; `speak` is not called when muted; the phrase is spoken on the first opening in a session and not on later openings (`sessionStorage` flag); focus moves in, Escape closes and focus returns to the opener; the module list for `src/pages/create/*` has no import of `forge`.
  - Create flow in mock mode with stubbed `fetch`: concept → front → sides → alteration keeps versions; refusal keeps the wish text; each `AiError` code produces a non-empty story message.
  - Wardrobe: the hint appears after dust clears; the knob is focusable and has an `aria-label`; the 15 s timer is tested with fake timers; Enter and Space activate it; the board reveals the case.
  - Loading scene: tips rotate every 4 s with fake timers; `dispose` clears the interval; Three.js is not imported by Home or Wardrobe (a test greps those modules for `from 'three'` and static imports).
  - Hero: the Flash_Warning is shown on first render, disappears after 5 s (fake timers) or on first click, is not shown under reduced motion; the Hero video has no Turn_Control; under reduced motion the poster `o-algo.jpg` (or dark background) replaces the video.
  - Reduced motion: with `matchMedia` stubbed, each page shows the final state (class `is-static`, no timelines created).
- **`npm run build`** is run after every task (Req 11.8).
- **Checked by hand by the owner:** the look of every scene, the gate opening, the spring/boing pop-ups and paper shading, pencil/hammer/spark/creak sound quality, the Japanese voice on the owner's browser, text contrast over the hero video, touch behaviour on a 360–430 px phone, and keyboard-only passes of every page.

## Open Questions

Answered by the owner (numbers match the first draft):

1. `showcase.json` is created with TODO placeholder names and taglines for the four costumes; the owner fills them in. Videos only for the site showcase.
2. Posters: the owner supplies `.jpg` files next to each video (for example `doomscroller.jpg`, `o-algo.jpg`). No ffmpeg or extraction script.
3. Smaller videos: the owner supplies them under the same file names. No ffmpeg.
4. Each showcase video is exactly one full 360° turn per loop, so Turn_Control scrubbing matches. `o-algo.mp4` is 12 s with three turns and bright face flashes; hero background only, not draggable.
5. Navbar: Home, Create, Wardrobe and the Mute_Toggle; the path chooser stays inside `#/create`.
6. Discover and About: removed from the navbar; files and routes kept.
7. "Finishes" means the "Done" button (or "Forge in 3D").
8. Skeleton count: 7.
9. Brand name: "BOOtique" everywhere (navbar, footer, page titles).
10. Tripo credit line: in the Home footer and under the Wardrobe Display_Case.
12. All PROPOSAL items are approved: the Home scroll journey (replaces the pop-up book and Scares), Display_Case, Fitting_Mirror, "Back to the wardrobe" button, 300 ms page fade, art direction, navbar contents, Skip button on establishing scenes.
13. Missing posters: the owner supplies them; the dark placeholder stays until then.
14. The Live_Drawing uses a generic pencil outline.
16. The spoken ごめんなさい is played once per browser session; later reopenings are text only.
Also decided (flashing): the hero video always plays for every visitor, including under Reduced_Motion, with a short Flash_Warning on the first screen.

Still open:

11. Final wording for all TODO strings (including the Flash_Warning and the placeholder showcase names and taglines).
15. Line-art quality depends on the painted image (grey background and soft lighting); the threshold is tuned by hand on the fixtures. Is "good enough for the demo" the bar?
17. Hero overlay darkness of `rgba(10,8,14,.62)` is a starting value; the owner confirms it by eye once the video is in place.

## Photo assets and Create restyle

- Owner request (Dec 2026), tasks 18 to 20. Approved additions: `sharp` (devDependency) and an `@fontsource` display font; the legacy site footer is removed.
- `npm run images` converts PNG/JPG in `public/assets/{wardrobe,create,how}` to WebP (long side 2400 px, quality 82); the site uses the `.webp` files.
- How it works: step photos left (~50%), text right, stacked on narrow screens; Home hero video uses `object-fit: contain`, `max-height: 70vh`, black background.
- Wardrobe skeletons: two stacked photos (side, turn) hung from the skull hook point; pure proximity function (300 px range, turn fade 0→1, rotateY up to 12°, mirror when right of cursor); sway and proximity off under reduced motion.
- Create restyle changes the look only: full-bleed photo backdrops with Ken Burns, vignette, candle flicker, violet moonlight, fog, at most 30 embers; smoked-glass inputs and panels, brass buttons, 700 ms smoke-wipe transitions, two photo panels in the path chooser.
- Layout is checked at 1366×768 and 1920×1080 with the machine's own headless Edge/Chrome, no new dependency.
