// System instruction and prompt templates, copied from .kiro/steering/ai-pipeline.md.
// No model IDs here. Visitor text is trimmed and inserted as a JSON-quoted string.

export const SYSTEM_INSTRUCTION =
  "You are the head designer of BOOtique, a haunted costume boutique. You turn a visitor's wish " +
  'into one Halloween costume that looks striking, means something personal to them, and could ' +
  'really be made or bought. Your humour is dry and playful, never mean. Follow these rules: ' +
  'no costumes based on ethnic, cultural or religious identity, real people, or mocking ' +
  'disabilities, bodies or tragedies; nothing sexualised; no realistic gore; costumes of fictional ' +
  'characters may be faithful to the character. If a wish breaks a rule, set ' +
  '`refused` and suggest a fun alternative instead. Answer only with JSON matching the schema.';

export const VIEWS = ['front', 'right', 'back', 'left'];
const SIDE_PHRASE = { right: 'right side', back: 'back', left: 'left side' };

// Trim and JSON-quote visitor text so quotes and newlines cannot break out of the template.
function quote(s) {
  return JSON.stringify(String(s ?? '').trim());
}

// The exact JSON shape, in words, for models that ignore a response schema (schema.js validates it).
const SHAPE_RULES =
  'Answer with ONE JSON object with exactly these keys and no others: "refused" (null for a normal ' +
  'costume, or {"reason", "alternative_wish"} when you refuse), "name", "tagline" (at most 20 words), ' +
  '"wish_quote", "why_this_is_you", "palette" (3 to 5 objects with "name" and "hex" like #1A2B3C), ' +
  '"pieces" (3 to 8 objects with "name", "material", "colour"), "visual_brief" (60 to 120 words), ' +
  '"safety_notes" (array of strings), "change_summary" (null for a new costume, or one short ' +
  'sentence for an alteration). Use "name" for the costume name, never "costume_name".';
const DESIGN_RULES =
  'Name it with a short familiar phrase that gains a spooky double meaning (style: "Lost in ' +
  'Orbit", "Ghosted", "Fangs a Latte"). Write a cheeky one-line tagline. In `why_this_is_you`, ' +
  "connect the costume to the visitor's own words in 2 sentences, second person. `visual_brief` " +
  'must describe the full costume precisely for an image model: garments, materials, textures, ' +
  'colours, accessories, silhouette \u2014 no people or faces; no written text or words; ' +
  'character emblems and symbols that are part of the costume are allowed; no real brand or ' +
  'product logos. ' + SHAPE_RULES;

export function buildConceptPrompt(wish) {
  return `Wish: ${quote(wish)}. Design one costume. ${DESIGN_RULES}`;
}

export function buildAlterationPrompt({ wish, current, alteration }) {
  return (
    `Wish: ${quote(wish)}. Current costume concept (JSON): ${JSON.stringify(current)}. ` +
    `Requested change: ${quote(alteration)}. Return the updated concept as JSON. Keep the name ` +
    'unless the change alters the idea, and fill `change_summary` with one short sentence ' +
    `describing what changed. ${DESIGN_RULES}`
  );
}

export function formatPalette(palette) {
  return (palette || []).map((c) => `${c.name} (${c.hex})`).join(', ');
}

export function buildFrontPrompt(concept) {
  return (
    'Full-body photograph of a Halloween costume displayed on a faceless matte grey mannequin ' +
    `with a simple stand. Costume: ${concept.visual_brief}. ` +
    `Colour palette: ${formatPalette(concept.palette)}.\n` +
    'Front view, centred, the entire figure visible from head to stand, plain neutral grey ' +
    'background, soft even studio lighting, sharp fabric detail. No people, no face; no written ' +
    'text or words; character emblems and symbols that are part of the costume are allowed; no ' +
    'real brand or product logos.'
  );
}

// Used with the front image attached as a reference. `view` is right, back or left.
export function buildSidePrompt(concept, view) {
  const phrase = SIDE_PHRASE[view];
  if (!phrase) throw new Error(`buildSidePrompt: view must be right, back or left (got "${view}")`);
  return (
    'The attached image shows a costume on a mannequin. Show exactly the same costume on the ' +
    `same mannequin, same background and lighting, seen from the ${phrase}.\n` +
    'Keep every colour, material and detail consistent. Full figure visible. No written text or words; ' +
    'character emblems and symbols that are part of the costume are allowed; no real brand or ' +
    'product logos.\n' +
    `Costume for reference: ${concept.visual_brief}. ` +
    `Colour palette: ${formatPalette(concept.palette)}.`
  );
}

// Used with the current front image attached; the other three views are then repainted from
// the new front with buildSidePrompt.
export function buildAlterationImagePrompt(concept, alteration) {
  return (
    `Edit the attached front image with this change: ${quote(alteration)}, keeping everything ` +
    'else identical: same mannequin, background, lighting and framing. Full figure visible. ' +
    'No written text or words; character emblems and symbols that are part of the costume are ' +
    'allowed; no real brand or product logos.\n' +
    `Updated costume: ${concept.visual_brief}. ` +
    `Colour palette: ${formatPalette(concept.palette)}.`
  );
}
