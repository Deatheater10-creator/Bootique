# Implementation Plan: Website

## Overview

Language: JavaScript ES modules (Vite, vanilla JS, GSAP, Lenis, Three.js loaded lazily). Tests run with `node --test` (fast-check and jsdom already installed). The owner's order is: Home hero and pop-ups, Create tailor path, Wardrobe, Sorry_Moment, Create scientist path, Loading_Scene, polish. Shared foundations from `design.md` are built only as far as the Home task needs them; the rest is built in the task that first uses it.

Owner answers received: Open Questions 1 to 10, 12, 13, 14 and 16 in `design.md` are answered (brand "BOOtique", approved navbar and PROPOSAL items, `showcase.json` with TODO placeholders, posters and smaller videos supplied by the owner, one loop is one 360° turn, "Done" button, 7 skeletons, Tripo credit line in the Home footer and under the Display_Case, generic pencil outline, ごめんなさい spoken once per session). Home rework: the owner replaced the approved pop-up book (tasks 4.x) with a Gate section and a How it works section, and removed showcase cards and Scares from Home (Requirement 5). Tasks 16 and 17 implement this and run before task 6; they are numbered 16 and 17 because 15 is the final checkpoint, and tasks 6 to 15 keep their numbers. Still open: 11 (final wording), 15 (line-art quality bar) and 17 (hero overlay darkness).

Owner request (Dec 2026): photo assets, Home/Wardrobe fixes, and a premium visual restyle of Create; the owner explicitly approved adding `sharp` (devDependency) and an `@fontsource` font package, and removing the legacy site footer.

Rules for every task:

- Mock_Mode only. No task makes a real `/api` call. `forgeCostume`, `/api/forge` and `/api/forge-status` are never called or imported by the new site.
- No new dependency. No ffmpeg or other video tool is used by any task; if one becomes necessary, stop and ask the owner.
- All visible wording goes into `src/content/copy.js`. Existing hero wording is reused unchanged. Every new string is marked `TODO`.
- Every item that was a PROPOSAL in `design.md` is now approved by the owner and is built as written. Nothing in this plan is waiting for approval except where a task says "Build only after" (none at the moment).
- Legacy files are not deleted and legacy tests are not changed.
- Each task ends with `npm test` and `npm run build` passing, a `DEVLOG.md` entry (date, task, what was built, what is mocked or not done, how Kiro helped), and the owner reviewing the result before the next task starts.
- Unit tests named in a task are required. Property tests for the design's Correctness Properties 1 to 8 are optional (`*`).
- Test files go in `tests/website/`.

## Tasks

- [x] 1. Foundations for Home: copy file, motion, page scope, showcase data, styles
  - [x] 1.1 Create `src/content/copy.js` with `copy`, `t(key)` and `tList(prefix)`
    - `t` returns a string only for own string properties, otherwise `''` (never the key, never `undefined`)
    - `tList('loading.tip')` returns existing `loading.tip.1..N` entries in order
    - Copy the hero strings character for character from the current `src/pages/home.js` (label, three headline lines, sub copy, "Conjure my outfit", "Peek at the looks"); every other string is added later in the task that uses it, marked `TODO`
    - Unit tests: known key, missing key gives `''`, `__proto__` and `constructor` give `''`, `tList` order and gaps; a test that every key not in the hero list has `TODO` on its line or the line above
    - _Requirements: 1.1, 1.2, 1.3, 1.6, 1.7_

  - [ ]* 1.2 Write property test for copy lookup
    - **Property 1: Copy lookup is always a string**
    - **Validates: Requirements 1.6**

  - [x] 1.3 Create `src/lib/motion.js` and `src/lib/page-scope.js`, and hook the router
    - `reducedMotion()` reads `matchMedia` live; `onMotionChange(cb)` returns an unsubscribe function
    - `createScope()` returns `{ add(disposeFn), dispose() }`; `dispose` runs every cleanup once, in reverse order, and swallows errors from one cleanup so the others still run
    - Edit `src/main.js` only to call `currentPage.dispose?.()` before clearing `main` on navigation; the hash router stays unchanged
    - Unit tests (jsdom): motion reads the stubbed `matchMedia` at call time; scope runs cleanups once, in reverse, and survives a throwing cleanup; the router calls `dispose` on the old page
    - _Requirements: 2.1, 2.9_

  - [x] 1.4 Create `src/lib/showcase.js`
    - Create `public/showcase/showcase.json` in the approved shape with `TODO` placeholder names and taglines for `doomscroller`, `howliday-spirit`, `out-of-office` and `stress-ball` (the owner fills them in); keep the fallback behaviour when the file is missing or invalid
    - `SHOWCASE_IDS`, pure `entryFor(id, json)` and `loadShowcase(fetchFn)` that catches every error and falls back to `entryFor(id, null)`; the hero video `o-algo` is not a costume entry
    - Unit tests: valid entry, missing file, malformed JSON, non-object JSON, entry with non-string fields, missing id (name is the id without extension, tagline empty)
    - _Requirements: 1.4, 1.5, 5.2_

  - [ ]* 1.5 Write property test for showcase fallback naming
    - **Property 2: Showcase fallback naming**
    - **Validates: Requirements 1.4, 1.5**

  - [x] 1.6 Create the base styles `src/styles/world.css` and `src/styles/a11y.css` and import them in `src/main.js`
    - Follow the approved art direction (dark palette, SVG paper noise, CSS/SVG skeletons, wardrobe, sketchbook, workbench)
    - `world.css`: palette variables and paper texture; `a11y.css`: focus ring, `.visually-hidden`, reduced-motion overrides
    - Legacy CSS files stay in the repository; only the imports the new pages need are changed
    - Unit test: both files exist, are imported once, and define the palette variables and `.visually-hidden`
    - _Requirements: 2.1, 2.4_

- [x] 2. Foundations for Home: audio engine, mute toggle, focus trap, navbar
  - [x] 2.1 Create `src/lib/audio.js`
    - Implement mute state in `sessionStorage['bootique.muted']` with in-memory fallback, one-time unlock on first `pointerdown` or `keydown`, `isMuted`, `setMuted`, `toggle`, `onChange`, `stopAll`, and the voices `click` and `sting` (sting gain capped at 0.35)
    - Every `play.*` is a no-op before unlock, when muted, or when `AudioContext` is missing; `sting` is a no-op under Reduced_Motion, `click` still plays
    - `setMuted(true)` calls `stopAll()` and `speechSynthesis.cancel()` when they exist
    - Other voices (creak, pencil, hammer, spark, speak) are added in the tasks that first use them
    - Unit tests with a stub `AudioContext`: nothing plays before the first click; muting stops voices; unmuting allows later sounds; storage that throws means not muted; a missing `AudioContext` never throws
    - _Requirements: 3.1, 3.2, 3.4, 3.5, 3.6, 3.7, 3.8_

  - [ ]* 2.2 Write property test for mute state
    - **Property 7: Mute state round-trips**
    - **Validates: Requirements 3.3, 3.5, 3.6**

  - [x] 2.3 Create `src/lib/focus-trap.js`
    - Pure `nextFocusIndex(count, index, shift)` and `trapFocus(container, { onEscape, returnTo })` returning `release`; Escape calls `onEscape`; release returns focus to `returnTo`
    - Unit tests (jsdom): focus moves in, Tab and Shift+Tab cycle, Escape fires, focus returns on release, a container with no focusable child gets `tabindex="-1"` and focus
    - _Requirements: 2.5, 2.6_

  - [ ]* 2.4 Write property test for focus trap cycling
    - **Property 8: Focus trap cycles**
    - **Validates: Requirements 2.5**

  - [x] 2.5 Create `src/components/mute-toggle.js` and replace `src/components/navbar.js`
    - Approved contents: brand "BOOtique" (navbar, footer, page titles), links Home, Create and Wardrobe, and the Mute_Toggle; Discover and About are not linked but their files and routes stay
    - Mute toggle is a real `<button>` with `aria-pressed="true|false"` and wording from copy; two toggles on one page stay in sync through `onChange`
    - New navbar: brand "BOOtique", links from copy, Mute_Toggle, and the existing mobile drawer using `trapFocus`; new strings added to `copy.js` marked `TODO`
    - Unit tests (jsdom): `aria-pressed` follows state, the toggle on a new page shows the stored state, links come from copy, the drawer traps focus and Escape closes it
    - _Requirements: 3.3, 3.6, 2.4, 2.5, 2.6_

- [x] 3. Home hero
  - [x] 3.1 Create `src/lib/lazy-video.js`
    - `mountLazyVideo(videoEl, { src, poster, onFail })` returns `dispose`; `preload="none"`, `muted`, `loop`, `playsinline`; sets `src` and calls `load()` once when within one viewport height; plays at 50% visibility and pauses otherwise
    - Missing poster or poster load error gives a dark `.video-placeholder`; video `error` gives the poster or placeholder, with no error shown
    - Posters are `.jpg` files next to each video supplied by the owner (for example `public/showcase/doomscroller.jpg`, `o-algo.jpg`); no tool creates them, and the dark placeholder stays until one exists
    - Unit tests (jsdom, fake `IntersectionObserver`): `src` is set only on intersection, placeholder when the poster is missing, `error` swaps to the fallback, `dispose` disconnects observers and clears `src`
    - _Requirements: 11.1, 11.2, 11.3, 2.10, 5.3, 5.10_

  - [x] 3.2 Replace `src/pages/home.js` with the Hero and the footer line
    - Hero: `o-algo.mp4` (12 s, three turns with bright face flashes) full-bleed, muted, looping, `aria-hidden="true"`, `tabindex="-1"`, with the dark overlay; background only, no `attachTurnControl`, not draggable; words and the "Conjure my outfit" link to `#/create` render in the first paint without waiting for the video
    - The video always plays for everyone, including under Reduced_Motion (owner's decision); `o-algo.jpg` is the poster until playback starts; a video error shows the dark background and the words
    - Flash_Warning: a short `role="status"` notice (wording `TODO` in `copy.js`, for example "⚠ Contains flashing images") on the first screen for every visitor; it fades out after 5 s or on the first click, whichever comes first (no fade under reduced motion, it is removed at once); timer and listener removed on dispose
    - Home footer: brand "BOOtique" and the credit line "Showcase models made with Tripo Studio" from copy
    - The page registers cleanup in a `createScope()` and exposes `dispose`; no import of `three`
    - Unit tests (jsdom, fake timers): hero strings equal the original wording, the link target is `#/create`, video is hidden from screen readers and has no Turn_Control, reduced motion still calls `play()`, the Flash_Warning appears on first render, disappears after 5 s or on the first click, and is shown under reduced motion too and is removed without a fade, the footer shows the credit line, `dispose` pauses the video and clears the timer, the module source has no `three` import
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 5.7, 11.4_

- [x] 4. Home pop-up book
  - [x] 4.1 Create `src/lib/scrub-video.js`
    - Pure `dxToTime` and `stepTime`; DOM `attachTurnControl(el, video, { steps: 12 })` with pointer events, `tabindex="0"`, `role="group"`, aria-label from copy, `touch-action: pan-y`, play resumes on release and 1.2 s after the last key; under Reduced_Motion the video stays paused at frame 0 and stays scrubbable
    - Unit tests on a stub video: drag and arrow keys change `currentTime`, release resumes play, reduced motion does not autoplay, 12 right presses return to the start
    - _Requirements: 5.4, 5.8, 5.11, 2.2, 2.3_

  - [ ]* 4.2 Write property test for the scrub mapping
    - **Property 3: Scrub mapping stays in range and is monotonic**
    - **Validates: Requirements 5.4**

  - [ ]* 4.3 Write property test for arrow steps
    - **Property 4: Arrow steps cover every angle**
    - **Validates: Requirements 5.11**

  - [x] 4.4 Create `src/pages/home/popup-book.js` with the pieces and the static layout
    - Build the pieces in the approved list and order from `design.md`
    - Sticky stage with one scrubbed GSAP ScrollTrigger timeline inside `gsap.context()`, CSS 3D fold (`rotateX` from -88deg to 0, shading overlay), pieces drawn with CSS and inline SVG, new `src/styles/popup.css`; Lenis already drives `ScrollTrigger.update`
    - Showcase pieces use `entryFor`/`loadShowcase`, `mountLazyVideo` and `attachTurnControl`, show name and tagline, and fall back to poster or placeholder when the video fails
    - Reduced_Motion: no timeline, class `is-static`, all pieces unfolded and stacked, Turn_Control still works
    - Wire the section into `home.js` and register `ctx.revert()` and video cleanup in the page scope
    - Unit tests (jsdom, GSAP stubbed or `gsap.context` mocked): all four costume ids render with name and tagline, reduced motion creates no timeline and adds `is-static`, a failing video shows the placeholder with the text kept, `dispose` reverts the context
    - _Requirements: 5.1, 5.2, 5.3, 5.8, 5.9, 5.10, 2.1, 2.9_

  - [x] 4.5 Add the Scares and the final page button to the pop-up book
    - Build the two approved Scares (Peek-a-boo and Spider drop) as written in `design.md`
    - `scare(name)` runs when the timeline crosses its marker, lasts at most 1.5 s with a hard `gsap.delayedCall` stop, never locks scrolling, uses no full-screen flash and at most 3 brightness changes per second; the sting plays only when not muted and not reduced motion
    - Final page: button to `#/create` with wording from copy
    - Unit tests: each scare ends by 1.5 s with fake timers and removes its classes, no scare runs under reduced motion, no sting when muted, the final button links to `#/create`
    - _Requirements: 5.5, 5.6, 3.7, 2.1_

- [x] 5. Checkpoint - Home review
  - Ensure `npm test` and `npm run build` pass, ask the user if questions arise.

- [x] 16. Home rework: the Gate and How it works
  - [x] 16.1 Add `creak` and `boing` voices to `src/lib/audio.js`
    - Both are no-ops before unlock, when muted and when `AudioContext` is missing; both are also no-ops under Reduced_Motion
    - Unit tests with the stub `AudioContext`: each case above, and a normal play after unlock
    - _Requirements: 5.6, 3.7, 3.8_

  - [x] 16.2 Create `src/pages/home/gate.js` and `src/styles/gate.css`
    - Pinned section of about 400vh: night scene, fog layers, moonlight, iron gate with the arched title from copy; doors open with `rotateY` and a creak; camera push (scale plus fog parting); open paper pop-up book
    - Seven costumes spring up in order: witch (also swoops), vampire (rises with cape), mummy, werewolf, skeleton, stitched monster, ghost. Each does squash, then boing launch with overshoot, then wobble settle, and shows one `TODO` line from `copy.js`
    - Images from `public/assets/popups/{name}.png` with `mix-blend-mode: multiply`; inline SVG fallback when an image is missing or errors; paper look with cast shadow, crease and base hinge
    - One `gsap.context`, reverted on dispose
    - Reduced_Motion: static full-screen frame (gate open, book open, all costumes up, all lines visible), no timeline, no sounds
    - Unit tests (GSAP stubbed): seven costumes in order with lines from copy, a missing image falls back to SVG, reduced motion has no timeline and shows everything, dispose reverts
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.10_

  - [x] 16.3 Create `src/pages/home/how-it-works.js` and `src/styles/how.css`
    - Restore the old "How it works" scroll sections from git (`git show HEAD:src/pages/home.js`, `initHowScroll`, plus its CSS), restyled to the BOOtique palette
    - Wording moves to `copy.js` (existing wording reused, new strings marked `TODO`); each step is pinned and revealed by scroll
    - Reduced_Motion shows all steps statically
    - Unit tests: steps render from copy, reduced motion has no timeline, dispose reverts
    - _Requirements: 5.1, 5.7, 5.10_

  - [x] 16.4 Rewire `src/pages/home.js`
    - Order: Hero (unchanged), Gate, How it works, footer
    - Remove the pop-up book, showcase cards and Scares from Home; keep `scrub-video.js`, `lazy-video.js` and `scares.js` modules for the Wardrobe
    - Update or remove only the website tests that cover the removed pop-up book (owner approved); add a `DEVLOG.md` entry
    - Unit test: Home renders Hero, Gate, How and footer in order, with no showcase cards and no Scares
    - _Requirements: 5.1, 5.8, 5.9_

- [x] 17. Checkpoint - Home rework review
  - Ensure `npm test` and `npm run build` pass, then report to the owner what to check in the browser (gate opening, seven costumes in order, How steps, mute, reduced motion), ask the user if questions arise.

- [x] 18. Photo assets and Home/Wardrobe fixes
  - [x] 18.1 Add `sharp` and `npm run images`
    - Add `sharp` as a devDependency (owner approved); create `scripts/convert-images.mjs` and the `images` npm script; convert every PNG/JPG in `public/assets/{wardrobe,create,how}` to WebP (long side max 2400 px, quality 82); the site references the `.webp` files
    - Correct the `DEVLOG.md` entries dated 2026-12-07 to the real dates (Dec 3–4, 2026)
    - Unit tests: script config (folders, max side 2400, quality 82) as a pure exported function; DEVLOG has no 2026-12-07 entry
    - _Requirements: 2.1, 11.1_

  - [x] 18.2 How it works with photos
    - Each step shows `/assets/how/step1.webp` to `step5.webp` on the left (~50% width, rounded corners, soft vignette, slow parallax/fade-in on scroll) and text on the right; image stacked above text on narrow screens; static under Reduced_Motion
    - Step 5 copy in `copy.js` becomes "Keep it: Every costume we make joins the wardrobe, ready to try on again."
    - Unit tests: five steps use the five image paths with `alt`, step 5 text equals the new copy, reduced motion has no timeline
    - _Requirements: 5.1, 5.7, 5.10, 2.1_

  - [x] 18.3 Hero video fit and single footer
    - Hero video: `object-fit: contain`, `max-height: 70vh`, centred, black background (no stretch, no cover crop)
    - Remove the legacy site footer so only one footer renders (owner approved)
    - Unit tests: hero CSS has the three rules; Home page renders exactly one `footer`
    - _Requirements: 4.1, 4.2, 5.8_

  - [x] 18.4 Wardrobe photo skeletons
    - Use `/assets/wardrobe/skeleton/skeleton-side.webp` and `skeleton-turn.webp` (same size, aligned at the skull, stacked); each hangs by the top-centre of its skull (hook point) from the brass rail
    - Pure `proximity(distance, dx)` returning `{ turnOpacity, rotateY, mirror }`: within ~300 px of the cursor turn opacity 0→1 and rotateY up to 12° toward the cursor; a skeleton right of the cursor is mirrored (`scaleX(-1)`); slow pendulum sway from the hook; filter `brightness(.85) sepia(.15)` plus an orange drop-shadow rim on one side and a cold violet one on the other
    - Reduced motion: no sway, no proximity animation
    - Unit tests: proximity math (edges at 0, 300 and beyond, mirror sign, rotate cap 12°), reduced-motion path adds no loop, both images present with `alt`
    - _Requirements: 7.2, 7.3, 7.10, 2.1_

  - [x] 18.5 Layout check on Home, Create and Wardrobe
    - Script `scripts/layout-check.mjs` using the Edge/Chrome already on the machine (headless screenshots and DevTools checks, no new dependency) at 1366×768 and 1920×1080, zoom 100%; verify nothing overflows or hides behind a fixed element and each section's text fits on one screen without inner scrolling; fix any gap found
    - Unit test for the pure overflow/overlap check helper
    - _Requirements: 2.1, 2.4, 4.1, 5.1, 6.1, 7.1_

- [ ] 19. Create visual restyle (look only; flow, steps, logic and tests unchanged)
  - [x] 19.1 Fonts and shared visual layer
    - Add an `@fontsource` gothic serif display font (e.g. IM Fell English; owner approved) for headings and step titles; body keeps self-hosted Cormorant Garamond; headings warm bone white with faint orange glow
    - New `src/styles/create-look.css` and `src/pages/create/atmosphere.js`: full-bleed backdrops (tailor `/assets/create/sketchbook.webp`, scientist `/assets/create/bench.webp`, `object-fit: cover`, Ken Burns 1.00→1.04 over 30 s); deep vignette, irregular warm candle flicker from lower left, cold violet moonlight upper right, slow drifting bottom fog (blurred gradient), at most 30 rising embers on a canvas; all motion off under Reduced_Motion; photos, light, smoke and texture only, no drawn decorations
    - Unit tests: backdrop path per path choice, ember count capped at 30, reduced motion starts no loop and no animation classes, `dispose` cancels the frame request
    - _Requirements: 2.1, 6.1, 9.1, 11.4_

  - [x] 19.2 Controls and step transitions
    - Smoked-glass text input (backdrop-filter blur, dark tint, thin brass border), candle-orange caret and focus ring, placeholder breathing opacity; aged-brass / wax-seal buttons with real gradients and inner shadow, ember glow on hover, sink on press, no flat buttons
    - Step transitions as a ~700 ms smoke/ink-bleed wipe (CSS mask with noise texture) instead of fade/slide; none under Reduced_Motion
    - Unit tests: CSS contains the required properties, transition helper adds and removes its class, reduced motion adds none
    - _Requirements: 2.1, 2.4, 6.2, 9.1_

  - [-] 19.3 Path chooser panels and restyled steps
    - Path chooser as two large side-by-side photo panels (hovered brightens, other dims); every step fills 100vw × 100vh with no scrollbars at 1366×768 and 1920×1080
    - Live_Drawing, reveal, workbench, Sorry_Moment, Turntable and versions keep behaviour but become large smoked-glass panels with brass edges and candle glow over the backdrop; text over photos always on smoked glass or a dark gradient
    - Verify both viewports with headless screenshots (reuse `scripts/layout-check.mjs`); existing Create tests still pass unchanged
    - Unit tests: two keyboard-reachable chooser buttons keep their behaviour, panels carry the smoked-glass class, reduced motion path
    - _Requirements: 6.1, 6.4, 6.7, 8.5, 9.1, 9.5, 2.1_

- [ ] 20. Checkpoint - assets and restyle review
  - Ensure `npm test` and `npm run build` pass; report the results and the list of remaining `TODO` strings in `src/content/copy.js`, ask the user if questions arise.

- [x] 6. Create tailor path: page shell, path chooser, establishing scene, wish and concept
  - [x] 6.1 Create `src/components/overlay.js` and `src/lib/errors-story.js`
    - `overlay.js`: shared shell with `role="dialog"`, `aria-modal`, `aria-labelledby`, `trapFocus`, Escape and return focus; an option to make it non-dismissable (path chooser); `src/styles/overlay.css`
    - `storyMessage(err)` maps each `AiError.code` to a copy key and returns `''` for `aborted`; unknown code gives the generic story text; the helper's friendly `err.message` is shown separately by the caller
    - New strings added to `copy.js` marked `TODO`
    - Unit tests: every known code gives non-empty text, `aborted` gives `''`, overlay focus moves in, cycles, Escape closes and focus returns, non-dismissable ignores Escape
    - _Requirements: 2.5, 2.6, 6.10_

  - [x] 6.2 Replace `src/pages/create.js` with `src/pages/create/index.js` and `path-chooser.js`
    - Page factory with state `{ path, wish, versions, current, busy, controller }`, one `AbortController` per run, `createScope()` cleanup, router route unchanged
    - Path chooser overlay with two real buttons (Tailor, Scientist); choosing Tailor starts the tailor scene; choosing Scientist shows a copy-based "coming soon" note until task 12 and does not break the page
    - Imports only the `src/ai` helpers `createConcept`, `alterConcept`, `paintFront`, `paintSides`, `AiError`; never `forge`
    - Unit tests (jsdom, stubbed `fetch`): chooser has two keyboard-reachable buttons, choice sets `path`, leaving the page aborts the controller, a grep test that no file in `src/pages/create/` imports `forge`
    - _Requirements: 6.1, 2.4, 2.9, 8.2_

  - [x] 6.3 Create `src/pages/create/tailor-scene.js`
    - Follow the approved art direction; the "Skip" button on the establishing scene is approved
    - Establishing scene of at most 6 s (CSS/SVG shop, flickering light, small dust canvas, camera move into the sketchbook), "Skip" button, creak sound added to `audio.js`; Reduced_Motion skips the scene
    - Sketchbook with the Wish_Box (`<form>`, `<label>`, `<textarea>`, submit); submit calls `createConcept`; concept name, tagline and "why this is you" shown by `typeText` in character groups, with the full text in a visually hidden `aria-live="polite"` node; reduced motion shows the text at once
    - Refusal shows reason and alternative wish as written text and keeps the wish in the box; `AiError` shows `storyMessage` plus the friendly message with a retry control; the wait during the concept step shows plain copy text (the Loading_Scene comes in task 13)
    - Unit tests in Mock_Mode with stubbed `fetch`: scene is skipped under reduced motion and by Skip, submit shows concept text, refusal keeps the wish text, each error code shows a story message, creak is a no-op when muted
    - _Requirements: 6.2, 6.3, 6.9, 6.10, 6.11, 6.12, 2.7_

- [x] 7. Create tailor path: Live_Drawing, line art, reveal, alterations, versions
  - [x] 7.1 Create `src/pages/create/drawing/line-art.js` (pure)
    - `toLineArt({ data, width, height }, { threshold, blur })` returns a `Uint8ClampedArray(w*h)` of 0 or 255; `revealOrder(mask, width, height, mode, seed)` returns a `Uint32Array` with each ink index exactly once, deterministic for a seed, for `pencil` and `hammer`
    - Unit tests on a fixture-sized synthetic image: output length, binary values, a flat image gives no ink, a hard edge gives ink, same seed gives same order
    - _Requirements: 6.5, 9.4_

  - [ ]* 7.2 Write property test for line art output
    - **Property 5: Line art is binary and the same size**
    - **Validates: Requirements 6.5**

  - [ ]* 7.3 Write property test for reveal order
    - **Property 6: Reveal order is a permutation of the line-art pixels**
    - **Validates: Requirements 6.5, 9.4**

  - [x] 7.4 Create `drawing/live-drawing.js` and `drawing/sketch-pencil.js`
    - Procedural pencil strokes along the `SILHOUETTE_PATHS` set with jitter, hatching and slow erase loop so the area is never blank; canvas 2D graphite dust of about 60 particles; pencil SVG follows the tip
    - Pencil scratch voice added to `audio.js` (`pencilStart`, `pencilStop`); `start()` and `stop()` start and stop it; Reduced_Motion shows a static half-finished sketch with no tip, no particles and no sound
    - Unit tests (jsdom, stub canvas context): `start` begins drawing and sound, `stop` ends both, reduced motion draws once, `dispose` cancels the frame request
    - _Requirements: 6.4, 6.8, 6.11, 6.12, 2.9_

  - [x] 7.5 Create `drawing/reveal.js` and `versions.js` and wire painting and alterations into the Create page
    - After the concept, call `paintFront` with Live_Drawing running; on arrival finish strokes, convert to Line_Art, reveal along the pencil path (about 1.6 s, 2.4 s at most), then fade the colour image over it; if decoding or `getImageData` fails, show a plain colour fade
    - Alteration form calls `alterConcept` then `paintFront` with `frontImage` and `alteration`; show the change as pencil erase and redraw; every earlier version stays in `versions` and can be selected without an AI call
    - Errors keep what is drawn and keep retry controls; Reduced_Motion shows line art and colour without the pencil animation
    - Unit tests (Mock_Mode, stubbed `fetch`, stub canvas): front view appears after the concept, a decode failure still shows the image, an alteration adds a version and keeps the first, selecting a version redraws without a `fetch` call, an `AiError` keeps the drawn image and shows the retry button
    - _Requirements: 6.4, 6.5, 6.6, 6.10, 6.11, 2.10_

- [x] 8. Create tailor path: 360° sides and Turntable
  - [x] 8.1 Create `src/pages/create/turntable.js`
    - Pure `angleFromDrag` and `viewIndex`; DOM with four sketchbook pages (front, right, back, left), drag with pointer events, Left and Right arrows (one view per press), `role="group"`, `tabindex="0"`, aria-label and live "view n of 4" text from copy; a missing view shows a pending page, not an error
    - Unit tests: wrap-around of angle, index maps 0/90/180/270 to views, arrow keys step one view, a missing view shows the pending page
    - _Requirements: 6.7, 2.2, 2.3_

  - [x] 8.2 Wire "Paint 360°" into the Create page
    - Button calls `paintSides` with `onView` and `onViewError`; each view appears as a sketchbook page with a short reveal (0.9 s, none under reduced motion); a failed view shows a retry button calling `paintSides` with `missing: [view]` and the same token
    - A pending slot shows the outline-only Live_Drawing
    - Unit tests (Mock_Mode, stubbed `fetch`): views arrive in any order and fill the right slots, one failed view leaves the others working and retry fills it, the Turntable moves through all four views by keyboard
    - _Requirements: 6.7, 6.10, 6.11_

- [x] 9. Wardrobe: dust, skeletons, hidden button, board
  - [x] 9.1 Create `src/pages/wardrobe/spring.js` and `dust.js`
    - Pure `springStep({ angle, velocity }, { target, k, damping, dt }, impulse)` with angle clamped to ±35°; canvas 2D dust of about 300 particles (fewer under 600 px wide) that clears within 4 s and leaves about 30 ambient particles; Reduced_Motion shows no dust
    - Unit tests: the spring settles to the target and never exceeds the clamp, dust finishes within the time limit with fake timers, reduced motion creates no canvas loop
    - _Requirements: 7.1, 7.10_

  - [x] 9.2 Create `src/pages/wardrobe/skeletons.js`
    - Seven skeletons (approved; at least 5 required)
    - SVG skeletons from one reusable `<symbol>` with small variations, a rail and hangers, row wider than the view; pointer move gives impulses, drag scrolls with inertia (`v *= 0.94`) and the loop stops at rest; Left and Right arrows on the focused row apply a fixed impulse; reduced motion keeps the row static and natively scrollable
    - Unit tests: at least 5 skeletons, pointer velocity changes angle, the loop stops after release, arrow keys move the row, reduced motion adds no animation loop
    - _Requirements: 7.2, 7.3, 2.2, 2.3, 7.10_

  - [x] 9.3 Replace `src/pages/wardrobe.js` with `src/pages/wardrobe/index.js`, `hidden-button.js`, `board.js`
    - Page shell with wooden interior in CSS (`src/styles/wardrobe.css`), dust then skeletons then the hint from copy (`TODO`); register everything in the page scope
    - Hidden_Button: real `<button>` with `aria-label`, top-most inner right-hand corner, 44 px touch area, Tab, Enter and Space; faint glow after 15 s unhidden (static ring under reduced motion), timer cleared on press and dispose
    - On press: `audio.play.click()` (errors swallowed), rotate the back board 180° in 3D with GSAP (instant swap under reduced motion), creak sound; the back face holds a plain placeholder until task 10
    - Unit tests (jsdom, fake timers): the hint appears after the dust clears, the knob is focusable with `aria-label`, Enter and Space activate it, glow starts at 15 s and not after a press, a throwing audio call still reveals the back board, reduced motion reveals at once, `dispose` clears timers
    - _Requirements: 7.1, 7.4, 7.5, 7.6, 7.7, 7.10, 7.13, 2.9_

- [x] 10. Wardrobe: Display_Case and Fitting_Mirror
  - [x] 10.1 Create `src/pages/wardrobe/display-case.js`
    - Approved Display_Case: candles, arched niches, dim until hover, "Back to the wardrobe" button that rotates the board back
    - One `<button class="niche">` per Showcase_Costume using `mountLazyVideo`; video dim until hover or focus; a failed video shows name and tagline with no broken icon; candle flicker by opacity only, at most 2 changes per second; the board reveals the case and focus moves to its heading
    - Show the credit line "Showcase models made with Tripo Studio" (from copy) under the Display_Case
    - Unit tests: four niches, names from `entryFor`, a failed video shows name and tagline, the flicker rule holds in the CSS, reduced motion reveals at once, the credit line is shown under the case, the back button returns to the wardrobe
    - _Requirements: 7.8, 7.10, 7.12, 7.14, 7.15_

  - [x] 10.2 Create `src/pages/wardrobe/fitting-mirror.js`
    - Approved Fitting_Mirror as described in `design.md`
    - Full-screen overlay via `overlay.js` with the costume video, `attachTurnControl`, name, tagline and a close button; focus goes to the close button, Escape closes and focus returns to the niche; reduced motion pauses the video on its first frame and keeps it scrubbable
    - Unit tests: opens from a niche, trap and Escape work, focus returns, closing leaves the case unchanged
    - _Requirements: 7.9, 2.5, 2.6, 7.10_

- [x] 11. Sorry_Moment
  - [x] 11.1 Add the Japanese speech voice to `src/lib/audio.js`
    - `audio.speak(text, opts)`: no-op when `speechSynthesis` is missing or muted; picks a `ja` voice (prefer `ja-JP`), waits for one `voiceschanged` event with a 1 s timeout, `lang = 'ja-JP'`, high pitch, cheerful rate, `cancel()` before speaking; every exception swallowed; speaks only when triggered by the visitor, also under reduced motion
    - Unit tests with a stub `speechSynthesis`: speaks once with a Japanese voice, no speech without a voice, no speech when muted, `cancel` on mute and close, a throwing stub does not break the flow
    - _Requirements: 8.3, 8.4, 3.4, 3.7, 3.8_

  - [x] 11.2 Create `src/pages/create/sorry-moment.js` and wire it into the Create page
    - Opened by "Forge in 3D" and by the approved "Done" button
    - Spoken once per browser session: before speaking, check `sessionStorage['bootique.sorrySpoken']`; set it to `'1'` only when the phrase is actually spoken (a muted or voice-less opening does not set it); later openings in the same session are text only; a storage error falls back to an in-memory flag
    - Overlay with `ごめんなさい！` as text in every case, then the written body (`TODO` copy) saying real 3D models cannot be made for visitors yet and inviting them to the Wardrobe 3D showcase; a link-button to `#/wardrobe` and a close button, both keyboard-reachable; closing leaves the costume, views and versions unchanged; no animation under reduced motion
    - Unit tests: the Japanese text is shown with and without voices, the phrase is spoken on the first opening and not on a second opening in the same session (flag set only after speaking; a muted first opening leaves the flag unset), no speech when muted, focus moves in and Escape closes and returns focus, closing keeps the state, no `fetch` call to `/api/forge` or `/api/forge-status` when "Forge in 3D" is pressed, no import of `forge` in `src/pages/create/`
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8_

- [x] 12. Create scientist path
  - [x] 12.1 Create `src/pages/create/scientist-scene.js` and `drawing/bench-hammer.js`
    - Follow the approved art direction for the workshop and bench
    - Establishing scene of at most 6 s with a Skip button and reduced-motion skip, then the bench with the Wish_Box; typewriter concept text; hammer and spark Live_Drawing (hammer rotates 35° on a 450 ms cycle, about 40 spark particles); hammer and spark voices added to `audio.js` and stopped when building stops
    - Unit tests: path chooser starts the scientist scene, hammer sound starts and stops with `start`/`stop`, sparks and sounds are absent under reduced motion, muted means no sound
    - _Requirements: 9.1, 9.2, 9.3, 9.7, 9.9_

  - [x] 12.2 Wire the scientist path through reveal, alteration, sides and error handling
    - Reuse `reveal.js` in `hammer` mode; alteration plays a rebuild (reverse hammer order, then redraw) and keeps earlier versions; "Paint 360°" shows each view as a bench plate and the Turntable works by drag and arrows; refusals, errors, the Sorry_Moment and reduced motion behave as on the tailor path; remove the "coming soon" note from task 6.2
    - Unit tests (Mock_Mode, stubbed `fetch`): front view reveals in hammer mode, alteration keeps versions, sides fill plates, refusal and `AiError` behave as in the tailor tests, the Sorry_Moment opens from the scientist path
    - _Requirements: 9.4, 9.5, 9.6, 9.8_

- [x] 13. Loading_Scene
  - [x] 13.1 Create `src/scenes/loading.js`
    - `showLoading(container, { tips, intervalMs: 4000 })` loads Three.js with `await import('three')` only on first need; about 600 `THREE.Points`, additive blending, pointer and touch scatter within a radius; tips from `tList('loading.tip')` in an `aria-live="polite"` element, replaced every 4 s; rAF paused when the tab is hidden; Reduced_Motion renders one frame and changes tips without a transition
    - `dispose()` stops rAF, clears the interval, removes listeners, disposes geometry, material, texture and renderer, forces context loss and removes the canvas; a later call creates a fresh scene; if the import fails, show tips only
    - Unit tests (stub `three` through an injected loader): tips rotate every 4 s with fake timers, `dispose` clears the interval and disposes everything, a failing import still shows tips, a second call after dispose works
    - _Requirements: 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 11.4_

  - [x] 13.2 Wire the Loading_Scene into the Create page
    - Show it during the concept step and any other wait where no Live_Drawing is running; remove it when the call finishes or fails; replace the plain waiting text from task 6.3
    - Unit tests: shown while `createConcept` is pending, removed on success and on `AiError`, not shown while Live_Drawing runs, a grep test that `three` is not imported statically by Home, Wardrobe or any other module except through `scenes/loading.js`
    - _Requirements: 10.1, 10.6, 10.8, 11.4_

- [x] 14. Polish and final checks
  - [x] 14.1 Add the page transition
    - Approved: 300 ms cross-fade of `.page-view`, opacity only; none under reduced motion
    - Unit test: the transition class is added and removed, reduced motion adds none
    - _Requirements: 2.1, 2.12_

  - [x] 14.2 Reduced-motion and accessibility sweep
    - One jsdom test per page (Home, Create tailor, Create scientist, Wardrobe) with `matchMedia` stubbed to reduce: final state shown, no timelines created, every control still reachable; a check that every `button` has text or `aria-label` and every `img` has `alt`
    - Fix any gap found, in the module that has it
    - _Requirements: 2.1, 2.4, 3.7, 5.8, 6.11, 7.10, 8.8, 10.5_

  - [x] 14.3 Add static checks for the spec's hard rules
    - Tests that scan `src/` for: `forgeCostume` or `/api/forge` outside `src/ai/` and tests; static `from 'three'` outside `src/scenes/loading.js` and legacy code; visible strings in `src/pages/**` and `src/components/**` templates not read through `t()` (a review aid listing offenders, failing only for the new pages)
    - Test that every `video` created by the new pages has `preload="none"`
    - _Requirements: 1.1, 8.2, 11.1, 11.4_

  - [ ]* 14.4 Write the legacy cleanup list for the owner's approval
    - Write `docs/website-cleanup-list.md` listing the legacy files and the tests that cover only them, confirming each import first; delete nothing, change no test
    - _Requirements: 11.5, 11.6_

- [x] 15. Final checkpoint - Ensure all tests pass
  - Ensure `npm test` and `npm run build` pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP. Core unit tests are required.
- Each task finishes with `npm test` and `npm run build` passing, a `DEVLOG.md` entry, and the owner's review before the next task.
- Property tests reference the design's Properties 1 to 8.
- All earlier PROPOSAL items are approved, so no task waits for approval. If a new decision comes up during a task, ask the owner first.
- All wording lives in `src/content/copy.js`; new strings are marked `TODO`.
- Mock_Mode only; no real API call and no 3D forge call in any task.
- Open Questions 11 (wording), 15 (line-art quality) and 17 (hero overlay darkness) in `design.md` stay with the owner; the others are answered.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3", "1.4"] },
    { "id": 2, "tasks": ["1.5", "1.6"] },
    { "id": 3, "tasks": ["2.1", "2.3"] },
    { "id": 4, "tasks": ["2.2", "2.4", "2.5"] },
    { "id": 5, "tasks": ["3.1"] },
    { "id": 6, "tasks": ["3.2"] },
    { "id": 7, "tasks": ["4.1"] },
    { "id": 8, "tasks": ["4.2", "4.3", "4.4"] },
    { "id": 9, "tasks": ["4.5"] },
    { "id": 10, "tasks": ["16.1", "16.3"] },
    { "id": 11, "tasks": ["16.2"] },
    { "id": 12, "tasks": ["16.4"] },
    { "id": 13, "tasks": ["6.1"] },
    { "id": 14, "tasks": ["6.2"] },
    { "id": 15, "tasks": ["6.3"] },
    { "id": 16, "tasks": ["7.1"] },
    { "id": 17, "tasks": ["7.2", "7.3", "7.4"] },
    { "id": 18, "tasks": ["7.5"] },
    { "id": 19, "tasks": ["8.1"] },
    { "id": 20, "tasks": ["8.2"] },
    { "id": 21, "tasks": ["9.1"] },
    { "id": 22, "tasks": ["9.2"] },
    { "id": 23, "tasks": ["9.3"] },
    { "id": 24, "tasks": ["10.1"] },
    { "id": 25, "tasks": ["10.2"] },
    { "id": 26, "tasks": ["11.1"] },
    { "id": 27, "tasks": ["11.2"] },
    { "id": 28, "tasks": ["12.1"] },
    { "id": 29, "tasks": ["12.2"] },
    { "id": 30, "tasks": ["13.1"] },
    { "id": 31, "tasks": ["13.2"] },
    { "id": 32, "tasks": ["14.1", "14.3"] },
    { "id": 33, "tasks": ["14.2"] },
    { "id": 34, "tasks": ["14.4"] },
    { "id": 35, "tasks": ["18.1"] },
    { "id": 36, "tasks": ["18.2", "18.3", "18.4"] },
    { "id": 37, "tasks": ["18.5", "19.1"] },
    { "id": 38, "tasks": ["19.2"] },
    { "id": 39, "tasks": ["19.3"] }
  ]
}
```
