// JSON Schema sent to Gemini as `responseJsonSchema`, so the model answers with the exact keys
// that schema.js validates. It only describes the SHAPE (keys, types, array sizes). Word counts,
// hex format and the content rules stay in schema.js (validateConcept), which is the authority.
const str = { type: 'string' };

export const CONCEPT_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'refused', 'name', 'tagline', 'wish_quote', 'why_this_is_you', 'palette',
    'pieces', 'visual_brief', 'safety_notes', 'change_summary',
  ],
  properties: {
    refused: {
      anyOf: [
        { type: 'null' },
        {
          type: 'object',
          additionalProperties: false,
          required: ['reason', 'alternative_wish'],
          properties: { reason: str, alternative_wish: str },
        },
      ],
    },
    name: str,
    tagline: str,
    wish_quote: str,
    why_this_is_you: str,
    palette: {
      type: 'array',
      minItems: 3,
      maxItems: 5,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'hex'],
        properties: { name: str, hex: str },
      },
    },
    pieces: {
      type: 'array',
      minItems: 3,
      maxItems: 8,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'material', 'colour'],
        properties: { name: str, material: str, colour: str },
      },
    },
    visual_brief: str,
    safety_notes: { type: 'array', items: str },
    change_summary: { anyOf: [{ type: 'null' }, str] },
  },
};
