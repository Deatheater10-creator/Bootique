// Showcase costume list: reads /showcase/showcase.json, falls back to id-based entries.
// The hero video (o-algo) is not a costume entry.

export const SHOWCASE_IDS = ['doomscroller', 'howliday-spirit', 'out-of-office', 'stress-ball'];

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Pure. Never throws. poster is null when the json gives no string poster (design.md). */
export function entryFor(id, json) {
  const name0 = String(id).replace(/\.[^./\\]+$/, '');
  const raw = isObject(json) && isObject(json.costumes) && Object.hasOwn(json.costumes, id)
    ? json.costumes[id]
    : null;
  const e = isObject(raw) ? raw : {};
  return {
    id,
    name: typeof e.name === 'string' ? e.name : name0,
    tagline: typeof e.tagline === 'string' ? e.tagline : '',
    video: `/showcase/${id}.mp4`,
    poster: typeof e.poster === 'string' && e.poster ? e.poster : null,
  };
}

export async function loadShowcase(fetchFn = globalThis.fetch) {
  let json = null;
  try {
    const res = await fetchFn('/showcase/showcase.json');
    if (res && res.ok) json = await res.json();
  } catch {
    json = null;
  }
  return SHOWCASE_IDS.map((id) => entryFor(id, json));
}
