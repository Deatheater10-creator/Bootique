// Concept schema (shape from .kiro/steering/ai-pipeline.md).
// validateConcept(obj, { alteration }) -> { valid: true, concept } | { valid: false, errors }
//
// Choices made here (the steering doc does not give them):
// - Max lengths (characters, after trim) are in LIMITS below.
// - Unknown extra keys are rejected at the top level and inside nested objects.
// - When `refused` is set, the content fields may be empty strings / empty arrays (the
//   model has nothing to design). Anything present is still type- and length-checked.
// - { alteration: true } additionally requires change_summary to be 1-300 characters
//   after trimming (Requirement 3.2). Without it, change_summary is null or a string <= 300.
// - parseConcept strips a Markdown code fence (```json or ```) that wraps the whole reply
//   (owner-approved). It does not extract JSON from surrounding prose.

export const LIMITS = {
  name: 80,
  tagline: 200, // also at most 20 words
  taglineWords: 20,
  wish_quote: 300,
  why_this_is_you: 600,
  paletteName: 40,
  pieceName: 80,
  pieceMaterial: 80,
  pieceColour: 40,
  visual_brief: 1200, // also 60-120 words
  briefWordsMin: 60,
  briefWordsMax: 120,
  safetyNote: 200,
  safetyNotesMax: 6,
  refusalReason: 300,
  alternativeWish: 500,
  change_summary: 300,
};

const HEX = /^#[0-9a-fA-F]{6}$/;
const TOP_KEYS = [
  'refused', 'name', 'tagline', 'wish_quote', 'why_this_is_you', 'palette',
  'pieces', 'visual_brief', 'safety_notes', 'change_summary',
];

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const words = (s) => s.trim().split(/\s+/).filter(Boolean).length;

function checkKeys(obj, allowed, path, errors) {
  for (const k of Object.keys(obj)) {
    if (!allowed.includes(k)) errors.push(`${path}: unknown key "${k}"`);
  }
  for (const k of allowed) {
    if (!(k in obj)) errors.push(`${path}.${k}: missing`);
  }
}

// Returns the trimmed string, or null after pushing an error.
function text(v, path, max, errors, allowEmpty) {
  if (typeof v !== 'string') {
    errors.push(`${path}: must be a string`);
    return null;
  }
  const t = v.trim();
  if (!allowEmpty && t.length === 0) {
    errors.push(`${path}: must not be empty`);
    return null;
  }
  if (t.length > max) {
    errors.push(`${path}: longer than ${max} characters`);
    return null;
  }
  return t;
}

function list(v, path, min, max, errors) {
  if (!Array.isArray(v)) {
    errors.push(`${path}: must be an array`);
    return null;
  }
  if (v.length < min || v.length > max) {
    errors.push(`${path}: must have ${min}-${max} entries`);
  }
  return v;
}

export function validateConcept(obj, options = {}) {
  const errors = [];
  if (!isObj(obj)) return { valid: false, errors: ['concept: must be an object'] };
  checkKeys(obj, TOP_KEYS, 'concept', errors);

  // refused
  let refused = false;
  if ('refused' in obj) {
    const r = obj.refused;
    if (r === null) {
      refused = false;
    } else if (isObj(r)) {
      refused = true;
      checkKeys(r, ['reason', 'alternative_wish'], 'refused', errors);
      text(r.reason, 'refused.reason', LIMITS.refusalReason, errors, false);
      text(r.alternative_wish, 'refused.alternative_wish', LIMITS.alternativeWish, errors, false);
    } else {
      errors.push('refused: must be null or an object');
    }
  }
  const allowEmpty = refused;

  if ('name' in obj) text(obj.name, 'name', LIMITS.name, errors, allowEmpty);
  if ('wish_quote' in obj) text(obj.wish_quote, 'wish_quote', LIMITS.wish_quote, errors, allowEmpty);
  if ('why_this_is_you' in obj) {
    text(obj.why_this_is_you, 'why_this_is_you', LIMITS.why_this_is_you, errors, allowEmpty);
  }

  if ('tagline' in obj) {
    const t = text(obj.tagline, 'tagline', LIMITS.tagline, errors, allowEmpty);
    if (t && words(t) > LIMITS.taglineWords) {
      errors.push(`tagline: more than ${LIMITS.taglineWords} words`);
    }
  }

  if ('visual_brief' in obj) {
    const t = text(obj.visual_brief, 'visual_brief', LIMITS.visual_brief, errors, allowEmpty);
    if (t) {
      const n = words(t);
      if (n < LIMITS.briefWordsMin || n > LIMITS.briefWordsMax) {
        errors.push(`visual_brief: must be ${LIMITS.briefWordsMin}-${LIMITS.briefWordsMax} words`);
      }
    }
  }

  if ('palette' in obj) {
    const p = list(obj.palette, 'palette', allowEmpty ? 0 : 3, 5, errors);
    if (p) {
      p.forEach((e, i) => {
        const path = `palette[${i}]`;
        if (!isObj(e)) return errors.push(`${path}: must be an object`);
        checkKeys(e, ['name', 'hex'], path, errors);
        text(e.name, `${path}.name`, LIMITS.paletteName, errors, false);
        if (typeof e.hex !== 'string' || !HEX.test(e.hex)) {
          errors.push(`${path}.hex: must look like #RRGGBB`);
        }
      });
    }
  }

  if ('pieces' in obj) {
    const p = list(obj.pieces, 'pieces', allowEmpty ? 0 : 3, 8, errors);
    if (p) {
      p.forEach((e, i) => {
        const path = `pieces[${i}]`;
        if (!isObj(e)) return errors.push(`${path}: must be an object`);
        checkKeys(e, ['name', 'material', 'colour'], path, errors);
        text(e.name, `${path}.name`, LIMITS.pieceName, errors, false);
        text(e.material, `${path}.material`, LIMITS.pieceMaterial, errors, false);
        text(e.colour, `${path}.colour`, LIMITS.pieceColour, errors, false);
      });
    }
  }

  if ('safety_notes' in obj) {
    const s = list(obj.safety_notes, 'safety_notes', 0, LIMITS.safetyNotesMax, errors);
    if (s) {
      s.forEach((n, i) => text(n, `safety_notes[${i}]`, LIMITS.safetyNote, errors, false));
    }
  }

  if ('change_summary' in obj) {
    const c = obj.change_summary;
    if (c === null) {
      if (options.alteration) errors.push('change_summary: required for an alteration (1-300 characters)');
    } else {
      text(c, 'change_summary', LIMITS.change_summary, errors, false);
    }
  }

  if (errors.length) return { valid: false, errors };
  return { valid: true, concept: JSON.parse(JSON.stringify(obj)) };
}

export function serializeConcept(concept) {
  return JSON.stringify(concept);
}

// Removes a Markdown code fence only when it wraps the whole reply (after trimming).
// Prose around the fence is left alone, so it still fails JSON.parse.
const FENCE = /^```[a-zA-Z]*[ \t]*\r?\n?([\s\S]*?)\r?\n?```$/;
function stripFence(s) {
  const t = s.trim();
  const m = FENCE.exec(t);
  return m ? m[1].trim() : t;
}

export function parseConcept(textInput, options = {}) {
  if (typeof textInput !== 'string') {
    return { valid: false, errors: ['concept: input must be a JSON string'] };
  }
  let obj;
  try {
    obj = JSON.parse(stripFence(textInput));
  } catch (e) {
    // parseError is for diagnostics only (the real-call check); callers may ignore it.
    return { valid: false, errors: ['concept: not valid JSON'], parseError: String(e && e.message).slice(0, 200) };
  }
  return validateConcept(obj, options);
}
