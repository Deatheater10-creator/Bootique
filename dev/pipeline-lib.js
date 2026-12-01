// Pure helpers for dev/pipeline.js (no DOM, no side effects on import). Wording is placeholder.
export const MAX_TEXT = 500;
export const UNKNOWN = 'unknown';

/** Checks a wish or alteration. Never changes the text; `message` is set only when invalid. */
export function validateText(text, { max = MAX_TEXT, label = 'text' } = {}) {
  const len = typeof text === 'string' ? text.trim().length : 0;
  if (len < 1 || len > max) {
    return { ok: false, message: `Your ${label} must be between 1 and ${max} characters (now ${len}).` };
  }
  return { ok: true, message: '' };
}

const yesNo = (v) => (v === true ? 'on' : v === false ? 'off' : UNKNOWN);

/** Maps the /api/health body (or null when unreachable) to display strings. */
export function formatHealth(health) {
  const h = health && typeof health === 'object' ? health : null;
  const mock = h && typeof h.mockMode === 'boolean' ? h.mockMode : null;
  let env = UNKNOWN;
  if (h && h.env && typeof h.env === 'object') {
    env = Object.entries(h.env).map(([k, v]) => `${k}: ${v ? 'set' : 'not set'}`).join(', ') || UNKNOWN;
  }
  return {
    mockMode: mock,
    mockText: `Mock mode: ${yesNo(mock)}`,
    store: h && typeof h.storeKind === 'string' ? h.storeKind : UNKNOWN,
    upstash: h && typeof h.upstashVarPair === 'string' ? h.upstashVarPair : UNKNOWN,
    env,
    // false only when the server says so; unknown counts as enabled
    imagesEnabled: !(h && h.imagesEnabled === false),
    // cost labels are shown while mock mode is off or unknown
    showCosts: mock !== true,
  };
}

export const IMAGES_UNAVAILABLE_MESSAGE = 'Images are unavailable today. Please come back tomorrow.';

const CAUSES = {
  images_unavailable: IMAGES_UNAVAILABLE_MESSAGE,
  busy: 'The spirits are busy. Try again in a minute.',
  limit_reached: 'A usage limit was reached.',
  invalid_token: 'The paint token was refused (expired, used up or not valid). Make a new concept.',
  timeout: 'It took too long (timeout).',
  conversion_failed: 'The picture could not be prepared as a JPEG.',
  network: 'Network problem: the server did not answer properly.',
  safety: "The spirits won't sew that one.",
  refused: "The spirits won't sew that one.",
};

/** Turns an AiError (or any error) into a message that names the cause. */
export function describeError(e) {
  const code = e && e.code;
  if (code === 'limit_reached') {
    const scope = e.extra && e.extra.scope;
    return `Limit reached${scope ? ` (${scope})` : ''}: ${e.message || CAUSES.limit_reached}`;
  }
  if (code === 'insufficient_credits' || code === 'out_of_credits') {
    return `Out of Tripo credits: ${e.message || ''}`.trim();
  }
  if (CAUSES[code]) return CAUSES[code];
  if (e && e.message) return `${code ? `${code}: ` : ''}${e.message}`;
  return 'Something went wrong.';
}

/** Forge errors get a prefix naming the stage. */
export function describeForgeError(e) {
  if (e && e.code === 'timeout') return 'Forge gave up after 5 minutes (timeout). The concept and views are kept.';
  return `Forge failed. ${describeError(e)}`;
}

/** In-memory list of versions, kept until the page closes. Entries are isolated copies. */
export function createVersionList() {
  const items = [];
  let selected = -1;
  const copy = (v) => ({ ...v, views: { ...(v.views || {}) } });
  return {
    add(version) {
      items.push(copy(version));
      selected = items.length - 1;
      return selected;
    },
    update(index, patch) {
      if (!items[index]) return;
      const old = items[index];
      items[index] = {
        ...old, ...patch,
        views: { ...old.views, ...(patch.views || {}) },
        errors: { ...(old.errors || {}), ...(patch.errors || {}) },
      };
    },
    select(index) {
      if (!Number.isInteger(index) || index < 0 || index >= items.length) return null;
      selected = index;
      return copy(items[index]);
    },
    get selectedIndex() { return selected; },
    list() { return items.map(copy); },
    get size() { return items.length; },
  };
}
