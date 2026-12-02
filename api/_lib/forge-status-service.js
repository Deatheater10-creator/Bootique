// Forge status service: /api/forge-status as an injectable function.
//
//   ?balance=1  -> { balance, frozen }   (balance wins if taskId is also sent)
//   ?taskId=ID  -> { status, progress, balance }
//                  + on success { modelUrl, sizeBytes, tooLargeForFunction }
//                  + on failed  { error: { code, message } }
//
// Choices:
// - Status is normalized to queued | running | success | failed. cancelled, banned, expired
//   and anything unknown count as failed. Progress is an integer 0-100; it is capped at 99
//   unless the task succeeded.
// - A failed task is HTTP 200 with `status: 'failed'` and a themed `error` object, so the
//   client can stop polling on `status` and show `error.message`.
// - The balance is read alongside the status. If that call fails, `balance` is null and the
//   status is still returned. For ?balance=1 a failure is an internal_error.
// - Invalid id (empty, over 200 chars, characters outside [A-Za-z0-9_-]): 400.
//   Tripo says the id is unknown (error with status 404): 404 `bad_request`, no status.
// - `frozen` is an extra field on ?balance=1 only.
// - Real mode checks TRIPO_API_KEY and TRIPO_MODEL_VERSION; the real client is tripo.js.
import { FriendlyError, CODES, busyError, internalError, missingEnvError, copyDetail } from './errors.js';
import { createMockTripoClient } from './mock-tripo.js';
import { createRealTripoClient, withTimeout } from './forge-service.js';

export const STATUS_TIMEOUT_MS = 10_000;
export const MAX_FUNCTION_GLB_BYTES = 4 * 1024 * 1024;
const ID_PATTERN = /^[A-Za-z0-9_-]{1,200}$/;

const bad = (message, status = 400) => new FriendlyError(CODES.BAD_REQUEST, message, status);

const one = (v) => (Array.isArray(v) ? v[0] : v);

export function normalizeStatus(raw) {
  const s = typeof raw === 'string' ? raw.toLowerCase() : '';
  return s === 'queued' || s === 'running' || s === 'success' ? s : 'failed';
}

export function clampProgress(raw, status) {
  const n = typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : 0;
  const c = Math.min(100, Math.max(0, n));
  return status === 'success' ? 100 : Math.min(99, c);
}

const isNotFound = (e) => e && (e.status === 404 || e.code === 404 || e.notFound === true);
const isRateLimit = (e) => e && (e.status === 429 || e.code === 429);

async function tripoCall(fn, timeoutMs) {
  try {
    return await withTimeout(fn, timeoutMs);
  } catch (e) {
    if (e instanceof FriendlyError) throw e;
    if (isNotFound(e)) throw bad('The forge has no record of that task.', 404);
    if (isRateLimit(e)) throw copyDetail(busyError(), e);
    console.error('[api] forge-status: Tripo call failed');
    throw copyDetail(internalError(), e);
  }
}

async function readBalance(tripo, timeoutMs) {
  try {
    const b = await withTimeout((signal) => tripo.balance({ signal }), timeoutMs);
    const raw = b && typeof b === 'object' ? b.balance : undefined;
    const n = typeof raw === 'number' ? raw : (typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN);
    if (!Number.isFinite(n)) return null;
    const f = Number(b.frozen);
    return { balance: n, frozen: Number.isFinite(f) ? f : undefined };
  } catch {
    return null;
  }
}

/**
 * @param {{ query?: object, deps?: { tripo?, env?, now?, timeoutMs? } }} args
 * @returns {Promise<object>} the JSON body for a 200 response
 */
export async function getForgeStatus({ query, deps = {} }) {
  const env = deps.env || process.env;
  const now = deps.now || (() => Date.now());
  const mock = env.MOCK_AI === '1';
  const q = query && typeof query === 'object' ? query : {};
  const balanceOnly = String(one(q.balance) ?? '') === '1';
  let taskId;
  if (!balanceOnly) {
    taskId = one(q.taskId);
    if (typeof taskId !== 'string' || taskId.trim() === '') throw bad('Please say which task to check.');
    if (!ID_PATTERN.test(taskId)) throw bad('That task id is not valid.');
  }

  if (!mock) {
    const missing = ['TRIPO_API_KEY', 'TRIPO_MODEL_VERSION'].filter(
      (n) => typeof env[n] !== 'string' || env[n].trim() === '',
    );
    if (missing.length) throw missingEnvError(missing);
  }
  const tripo = deps.tripo || (mock ? createMockTripoClient({ now, env }) : createRealTripoClient(env));
  const timeoutMs = deps.timeoutMs ?? STATUS_TIMEOUT_MS;

  if (balanceOnly) {
    const b = await readBalance(tripo, timeoutMs);
    if (!b) throw internalError();
    return b.frozen === undefined ? { balance: b.balance } : { balance: b.balance, frozen: b.frozen };
  }

  const [raw, b] = await Promise.all([
    tripoCall((signal) => tripo.status(taskId, { signal }), timeoutMs),
    readBalance(tripo, timeoutMs),
  ]);
  const status = normalizeStatus(raw && raw.status);
  const out = { status, progress: clampProgress(raw && raw.progress, status), balance: b ? b.balance : null };

  if (status === 'success') {
    const url = raw.modelUrl;
    if (typeof url !== 'string' || url === '') {
      console.error('[api] forge-status: Tripo finished without a model link');
      throw internalError();
    }
    const size = typeof raw.sizeBytes === 'number' && Number.isFinite(raw.sizeBytes) && raw.sizeBytes >= 0
      ? Math.floor(raw.sizeBytes) : null;
    out.modelUrl = url;
    out.sizeBytes = size;
    out.tooLargeForFunction = size !== null && size > MAX_FUNCTION_GLB_BYTES;
  } else if (status === 'failed') {
    out.error = { code: CODES.INTERNAL_ERROR, message: 'The forge fizzled out. No model this time. Please try again later.' };
  }
  return out;
}
