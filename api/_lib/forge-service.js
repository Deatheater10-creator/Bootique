// Forge service: /api/forge upload and start as injectable functions.
//
// Upload order (design.md, api/forge.js):
//   validate view + JPEG + <= 1 MB (400; not counted, no conversion, no Tripo call)
//   -> env check (real mode) -> countUpload(ip) (429 scope ip, never released)
//   -> checkOnly('forge') (429, reads only) -> Tripo upload -> { view, uploadRef }.
// Start order:
//   validate four distinct references (400) -> env check -> checkAndReserve('forge')
//   -> reserveForgeTask() (a refusal releases the first reservation, 429 scope global)
//   -> Tripo balance -> startMultiviewTask -> { taskId }. Any failure after a reservation
//   releases both reservations.
//
// Choices:
// - FORGE_MIN_CREDITS = 55, the top of the "about 20-55 credits" label. Balance below it,
//   or an unreadable balance, stops the start before any task is created.
// - Low balance: 429 `limit_reached`, scope `global`, "The forge is out of embers right now."
//   (no new error code). Unreadable balance: 500 `internal_error`.
// - Tripo errors: status/code 429 -> `busy`; timeout -> `timeout`; anything else ->
//   `internal_error`. Raw errors are never returned. Upload failures keep the upload count.
// - Real mode uses the Tripo client in tripo.js, selected once by the mock-mode flag.
import { FriendlyError, CODES, busyError, internalError, missingEnvError } from './errors.js';
import { getLimiter, limitError } from './limiter.js';
import { createMockTripoClient } from './mock-tripo.js';
import { isJpeg } from './paint-service.js';
import { createTripoClient } from './tripo.js';

export const VIEW_NAMES = ['front', 'right', 'back', 'left'];
export const MAX_UPLOAD_BYTES = 1024 * 1024;
export const MAX_BODY_BYTES = 1_500_000;
export const FORGE_MIN_CREDITS = 55;
export const START_TIMEOUT_MS = 10_000;
export const UPLOAD_TIMEOUT_MS = 20_000;
const REF_PATTERN = /^[A-Za-z0-9._:-]{1,200}$/;

const bad = (message) => new FriendlyError(CODES.BAD_REQUEST, message, 400);

/** The real Tripo client (tripo.js). Reads TRIPO_API_KEY and TRIPO_MODEL_VERSION from env. */
export function createRealTripoClient(env = process.env) {
  return createTripoClient({ env });
}

/** Decodes a JPEG data URL or bare base64 string. Throws 400 for anything else. */
export function decodeUploadImage(value) {
  if (typeof value !== 'string' || value === '') throw bad('The image must be a JPEG.');
  let b64 = value;
  const m = /^data:image\/jpeg;base64,/i.exec(value);
  if (m) b64 = value.slice(m[0].length);
  else if (value.startsWith('data:')) throw bad('The image must be a JPEG.');
  if (b64.length > Math.ceil((MAX_UPLOAD_BYTES * 4) / 3) + 4) throw bad('The image is too large (1 MB at most).');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) throw bad('The image must be a JPEG.');
  const buf = Buffer.from(b64, 'base64');
  if (buf.length > MAX_UPLOAD_BYTES) throw bad('The image is too large (1 MB at most).');
  if (!isJpeg(buf)) throw bad('The image must be a JPEG.');
  return buf;
}

/** Validates the four upload references. Returns { front, right, back, left } or throws 400. */
export function validateUploads(uploads) {
  if (uploads === null || typeof uploads !== 'object' || Array.isArray(uploads)) {
    throw bad('Please send the four upload references.');
  }
  for (const k of Object.keys(uploads)) {
    if (!VIEW_NAMES.includes(k)) throw bad(`Unknown view "${String(k).slice(0, 20)}".`);
  }
  const out = {};
  for (const v of VIEW_NAMES) {
    const ref = uploads[v];
    if (ref === undefined || ref === null || ref === '') throw bad(`The ${v} view is missing.`);
    if (typeof ref !== 'string' || !REF_PATTERN.test(ref)) throw bad(`The ${v} upload reference is not valid.`);
    out[v] = ref;
  }
  for (let i = 0; i < VIEW_NAMES.length; i += 1) {
    for (let j = i + 1; j < VIEW_NAMES.length; j += 1) {
      if (out[VIEW_NAMES[i]] === out[VIEW_NAMES[j]]) {
        throw bad(`The ${VIEW_NAMES[j]} view repeats the ${VIEW_NAMES[i]} upload. Each view needs its own image.`);
      }
    }
  }
  return out;
}

export async function withTimeout(fn, timeoutMs) {
  const ctrl = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      ctrl.abort();
      reject(new FriendlyError(CODES.TIMEOUT, 'The spirits took too long. Please try again.', 504));
    }, timeoutMs);
  });
  try {
    return await Promise.race([fn(ctrl.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

const isRateLimit = (e) => e && (e.status === 429 || e.code === 429);

// Runs one Tripo call and maps any failure to a FriendlyError.
async function callTripo(fn, timeoutMs) {
  try {
    return await withTimeout(fn, timeoutMs);
  } catch (e) {
    if (e instanceof FriendlyError) throw e;
    if (isRateLimit(e)) throw busyError();
    console.error('[api] forge: Tripo call failed');
    throw internalError();
  }
}

function checkEnv(env, mock) {
  if (mock) return;
  const missing = ['TRIPO_API_KEY', 'TRIPO_MODEL_VERSION'].filter(
    (n) => typeof env[n] !== 'string' || env[n].trim() === '',
  );
  if (missing.length) throw missingEnvError(missing);
}

function pickClient(deps, env, mock, now) {
  return deps.tripo || (mock ? createMockTripoClient({ now, env }) : createRealTripoClient(env));
}

/**
 * Uploads one view to Tripo.
 * @param {{ body: unknown, visitorId?: string, ip?: string, deps?: object }} args
 * deps: { limiter, tripo, env, now, timeoutMs }
 * @returns {Promise<{ view: string, uploadRef: string }>}
 */
export async function uploadView({ body, visitorId, ip, deps = {} }) {
  const env = deps.env || process.env;
  const now = deps.now || (() => Date.now());
  const mock = env.MOCK_AI === '1';

  // 1. Validate. Nothing is counted or called on failure.
  if (body === null || typeof body !== 'object' || Array.isArray(body)) throw bad('Please send a JSON object.');
  const { view, image } = body;
  if (!VIEW_NAMES.includes(view)) throw bad('The view must be front, right, back or left.');
  const data = decodeUploadImage(image);

  // 2. Env (real mode).
  checkEnv(env, mock);

  // 3. Upload cap (never released), then forge limits (read only).
  const limiter = deps.limiter || getLimiter();
  const counted = await limiter.countUpload(ip);
  if (!counted.ok) throw limitError(counted);
  const open = await limiter.checkOnly('forge', visitorId, ip);
  if (!open.ok) throw limitError(open);

  // 4. Tripo upload.
  const tripo = pickClient(deps, env, mock, now);
  const timeoutMs = deps.timeoutMs ?? UPLOAD_TIMEOUT_MS;
  const r = await callTripo(
    (signal) => tripo.upload({ data, mimeType: 'image/jpeg', filename: `${view}.jpg`, signal }),
    timeoutMs,
  );
  const token = r && r.fileToken;
  if (typeof token !== 'string' || !REF_PATTERN.test(token)) {
    console.error('[api] forge: Tripo returned no usable file token');
    throw internalError();
  }
  return { view, uploadRef: token };
}

/**
 * Starts the multiview task from four upload references.
 * @param {{ body: unknown, visitorId?: string, ip?: string, deps?: object }} args
 * deps: { limiter, tripo, env, now, timeoutMs }
 * @returns {Promise<{ taskId: string }>}
 */
export async function startForge({ body, visitorId, ip, deps = {} }) {
  const env = deps.env || process.env;
  const now = deps.now || (() => Date.now());
  const mock = env.MOCK_AI === '1';

  // 1. Validate (400). No reservation on failure.
  if (body === null || typeof body !== 'object' || Array.isArray(body)) throw bad('Please send a JSON object.');
  const uploads = validateUploads(body.uploads);

  // 2. Env (real mode).
  checkEnv(env, mock);

  // 3. Reserve visitor + IP, then the global Tripo cap.
  const limiter = deps.limiter || getLimiter();
  const first = await limiter.checkAndReserve('forge', visitorId, ip);
  if (!first.ok) throw limitError(first);
  const releaseVisitorIp = async () => {
    try { await limiter.release('forge', visitorId, ip); } catch { /* best effort */ }
  };
  let globalOk;
  try {
    globalOk = await limiter.reserveForgeTask();
  } catch (e) {
    await releaseVisitorIp();
    throw e;
  }
  if (!globalOk.ok) {
    await releaseVisitorIp();
    throw limitError(globalOk);
  }
  const releaseAll = async () => {
    await releaseVisitorIp();
    try { await limiter.releaseForgeTask(); } catch { /* best effort */ }
  };

  try {
    const tripo = pickClient(deps, env, mock, now);

    // 4. Balance.
    let credits;
    try {
      const b = await withTimeout((signal) => tripo.balance({ signal }), deps.timeoutMs ?? START_TIMEOUT_MS);
      const raw = b && typeof b === 'object' ? b.balance : undefined;
      credits = typeof raw === 'number' ? raw : (typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN);
    } catch (e) {
      if (e instanceof FriendlyError) throw e;
      console.error('[api] forge: Tripo balance unreadable');
      throw internalError();
    }
    if (!Number.isFinite(credits)) throw internalError();
    if (credits < FORGE_MIN_CREDITS) {
      throw new FriendlyError(CODES.LIMIT_REACHED, 'The forge is out of embers right now.', 429, { scope: 'global' });
    }

    // 5. Start the task. Views are sent in Tripo's order: front, left, back, right.
    const ordered = { front: uploads.front, left: uploads.left, back: uploads.back, right: uploads.right };
    const lightGlb = env.TRIPO_LIGHT_GLB === '1';
    const timeoutMs = deps.timeoutMs ?? START_TIMEOUT_MS;
    const r = await callTripo(
      (signal) => tripo.startMultiviewTask({ uploads: ordered, lightGlb, signal }),
      timeoutMs,
    );
    const taskId = r && r.taskId;
    if (typeof taskId !== 'string' || taskId === '') {
      console.error('[api] forge: Tripo returned no task id');
      throw internalError();
    }
    return { taskId };
  } catch (e) {
    await releaseAll();
    throw e;
  }
}
