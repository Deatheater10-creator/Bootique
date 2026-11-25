---
inclusion: always
---

# Product: BOOtique

BOOtique is a haunted costume boutique on the web. A visitor describes who they want to be for
Halloween; BOOtique understands what they mean, designs a costume that fits them, paints it,
shows it turning 360°, lets them ask for alterations, can forge it into a real 3D model, and
keeps it in their wardrobe.

Built for a Kiro hackathon (Halloween theme). It must demo well in ~3 minutes.

## The core experience
1. **Describe** — the visitor writes a wish in their own words ("I run on coffee and never sleep").
2. **Understand** — Gemini reads the wish and turns it into a costume concept with a name, a
   short funny description and "Why this is you" (how the costume connects to what they said).
3. **Paint** — Nano Banana paints the costume on a faceless mannequin: front view first, then
   right, back and left views.
4. **Turn** — the four views are shown as a smooth 360° turntable.
5. **Alter** — the visitor asks for changes in plain words ("taller collar, black cherry
   lining"); the views are repainted and every version is kept so they can go back.
6. **Forge in 3D** (optional) — the four views are sent to Tripo, which returns a textured 3D
   model shown in the Three.js viewer. Limited by free credits.
7. **Keep** — the costume (concept, views, versions, 3D model if any) is saved in the visitor's
   wardrobe, in their browser. No accounts.

## Showcase
The home page shows example costumes as **wish → costume → why it fits**. They are labelled as
examples, never as real customer quotes or reviews. Three of them have real Tripo 3D models
stored in the project, so the demo always works instantly.

## Voice
Playful-spooky with dry humour. Costume names are short familiar phrases with a spooky double
meaning plus a cheeky line ("Ghosted — a gorgeous ghost bride. The groom never showed up. She's
fine. Totally fine."). Never mean-spirited.

## Content rules (apply to every AI prompt and every generated costume)
- No costumes based on ethnic, cultural or religious identity, real people, or mocking
  disabilities, bodies or tragedies.
- No sexualised costumes; nothing involving minors beyond ordinary family-friendly costumes.
- Spooky and fun is fine; no realistic gore or wounds.
- Famous characters are reinterpreted as original "inspired by" designs: no logos, brand marks
  or trademarked symbols in images.
- Costumes are shown on a faceless mannequin, never on a realistic human.
- Safety notes where relevant (visibility through masks, no open flames, breathable materials).

## Not decided yet — do NOT implement on your own
- The visual design direction, page layouts, animations and "fun scares".
- Final wording of pages, buttons and messages (use plain placeholder text until approved).
- Build-or-buy steps (a possible later feature).
These come in later specs after the owner approves them.

## Non-goals
- No accounts, login, payments or server-side database of user content.
- No invented product links or fake reviews.
