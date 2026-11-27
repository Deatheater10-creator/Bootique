// Browser-side fetch wrapper for the same-origin /api/* functions.
// No keys live here. Only paths starting with "/api/" are allowed.
//
// Errors: every failure is thrown as an AiError { code, message, status, extra }.
// - A non-2xx response with a Friendly_Error body ({ code, message, ...extra }) keeps its
//   code and message; the extra fields (e.g. scope, alternative_wish) go in `extra`.
// - Network failure, invalid JSON, or a non-2xx without a Friendly_Error body gives
//   code `network` and a generic placeholder message (no raw text is ever shown).
// - Abort gives code `aborted` and name `AbortError`; use isAbortError(e) to check.
// - getJSON with timeoutMs gives code `timeout` when the timer fires.

export const GENERIC_MESSAGE = 'The spirits are not answering. Please try again.';
export const TIMEOUT_MESSAGE = 'The spirits took too long. Please try again.';
export const VISITOR_KEY = 'bootique.visitorId';
const VISITOR_ID_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;

export class AiError extends Error {
  constructor(code, message, { status = 0, extra = {} } = {}) {
    super(message);
    this.name = code === 'aborted' ? 'AbortError' : 'AiError';
    this.code = code;
    this.status = status;
    this.extra = extra;
  }
}

export function isAbortError(e) {
  return !!e && (e.name === 'AbortError' || e.code === 'aborted');
}

let memoryId = null;

/** Test helper: forget the in-memory fallback id. */
export function resetVisitorIdForTests() {
  memoryId = null;
}

function newId() {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (c && typeof c.getRandomValues === 'function') {
    c.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function defaultStorage() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

/** Stable anonymous id for the visitor: localStorage, or in memory when storage is unusable. */
export function getVisitorId({ storage } = {}) {
  const store = storage === undefined ? defaultStorage() : storage;
  try {
    if (store) {
      const saved = store.getItem(VISITOR_KEY);
      if (typeof saved === 'string' && VISITOR_ID_PATTERN.test(saved)) return saved;
      const id = newId();
      store.setItem(VISITOR_KEY, id);
      return id;
    }
  } catch {
    // storage blocked or full: fall through to the in-memory id
  }
  if (!memoryId) memoryId = newId();
  return memoryId;
}

const aborted = () => new AiError('aborted', 'Cancelled.');
const generic = (status = 0) => new AiError('network', GENERIC_MESSAGE, { status });

async function request(method, path, body, { signal, fetch: fetchFn, storage } = {}) {
  if (typeof path !== 'string' || !path.startsWith('/api/')) {
    throw new AiError('bad_request', 'Only /api/ paths can be called.');
  }
  if (signal && signal.aborted) throw aborted();
  const doFetch = fetchFn || globalThis.fetch;
  const headers = { 'x-visitor-id': getVisitorId({ storage }) };
  const init = { method, headers, signal };
  if (method === 'POST') {
    headers['content-type'] = 'application/json';
    init.body = JSON.stringify(body ?? {});
  }
  let res;
  let text;
  try {
    res = await doFetch(path, init);
    text = await res.text();
  } catch (e) {
    if ((signal && signal.aborted) || (e && e.name === 'AbortError')) throw aborted();
    throw generic();
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw generic(res.status);
  }
  if (res.ok) {
    if (data === null || typeof data !== 'object') throw generic(res.status);
    return data;
  }
  if (data && typeof data === 'object' && typeof data.code === 'string' && typeof data.message === 'string') {
    const { code, message, ...extra } = data;
    throw new AiError(code, message, { status: res.status, extra });
  }
  throw generic(res.status);
}

/** POST JSON to a same-origin /api/ path. Resolves with the parsed body or throws an AiError. */
export function postJSON(path, body, options = {}) {
  return request('POST', path, body, options);
}

/** GET a same-origin /api/ path, with an optional timeout in ms (code `timeout`). */
export async function getJSON(path, { signal, fetch: fetchFn, timeoutMs, storage } = {}) {
  if (!timeoutMs) return request('GET', path, undefined, { signal, fetch: fetchFn, storage });
  const ctrl = new AbortController();
  let timedOut = false;
  const onAbort = () => ctrl.abort();
  if (signal) {
    if (signal.aborted) throw aborted();
    signal.addEventListener('abort', onAbort, { once: true });
  }
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, timeoutMs);
  try {
    return await request('GET', path, undefined, { signal: ctrl.signal, fetch: fetchFn, storage });
  } catch (e) {
    if (timedOut && isAbortError(e)) throw new AiError('timeout', TIMEOUT_MESSAGE);
    throw e;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
  }
}
