// Real Tripo client (API v3). Server only. Never called in mock mode.
//
// Confirmed against developers.tripo3d.ai (see DEVLOG, task 9.3):
//   POST /v3/files                       multipart field `file`        -> data.file_token
//   POST /v3/generation/multiview-to-model  JSON { model, inputs:[{front:tok},{left:tok},...],
//                                          texture?, compress? }       -> data.task_id
//   GET  /v3/tasks/{task_id}             -> data.{ status, progress, output.model_url, ... }
//   GET  /v3/account/balance             -> data.{ balance, frozen }
//   Header `Authorization: Bearer <key>`; errors are { code, message } with HTTP 429 for
//   rate/concurrency limits (codes 1007, 2000) and HTTP 404 for an unknown task (code 2001).
//
// Choices:
// - The key and model come from env only, checked before any fetch (missing_env names the variable).
// - Non-HD: no HD/ultra/quality options are sent. `texture` is left at Tripo's default (true).
//   TRIPO_LIGHT_GLB=1 (lightGlb) sends texture:false and compress:'geometry'.
// - The task-query docs list no file size, so `status` returns sizeBytes: null.
// - Errors: timeout -> FriendlyError timeout, HTTP 429 -> busy, unknown task -> plain Error with
//   status 404 (the status service maps it), anything else -> internal_error. The key is never
//   logged or put in an error.
import {
  CODES, FriendlyError, busyError, internalError, missingEnvError, makeDetail, withDetail,
} from './errors.js';

export const TRIPO_BASE_URL = 'https://openapi.tripo3d.ai/v3';
export const TRIPO_TIMEOUT_MS = 10_000;
const VIEW_ORDER = ['front', 'left', 'back', 'right'];

function readEnv(env) {
  const missing = ['TRIPO_API_KEY', 'TRIPO_MODEL_VERSION'].filter(
    (n) => typeof env[n] !== 'string' || env[n].trim() === '',
  );
  if (missing.length) throw missingEnvError(missing);
  return { key: env.TRIPO_API_KEY.trim(), model: env.TRIPO_MODEL_VERSION.trim() };
}

function timeoutError() {
  return new FriendlyError(CODES.TIMEOUT, 'The spirits took too long. Please try again.', 504);
}

function fail(what, status, body) {
  const code = body && typeof body === 'object' ? body.code : undefined;
  console.error(`[api] tripo: ${what} failed (http ${status}, code ${code ?? 'n/a'})`);
  return withDetail(internalError(), makeDetail('tripo', {
    status, code, message: body && typeof body === 'object' ? body.message : null,
  }));
}

export function createTripoClient({ env = process.env, fetch = globalThis.fetch, timeoutMs = TRIPO_TIMEOUT_MS } = {}) {
  // One request: auth header, timeout, caller signal, envelope check. Returns `data`.
  async function request(what, path, { method = 'GET', headers = {}, body, signal, notFoundIs404 = false } = {}) {
    const { key } = readEnv(env);
    const ctrl = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, timeoutMs);
    const onCallerAbort = () => ctrl.abort();
    if (signal) {
      if (signal.aborted) ctrl.abort();
      else signal.addEventListener('abort', onCallerAbort, { once: true });
    }
    try {
      let res;
      let json;
      try {
        res = await fetch(`${TRIPO_BASE_URL}${path}`, {
          method,
          headers: { ...headers, Authorization: `Bearer ${key}` },
          body,
          signal: ctrl.signal,
        });
        json = await res.json().catch(() => null);
      } catch (e) {
        if (timedOut) throw timeoutError();
        if (ctrl.signal.aborted) throw e;
        console.error(`[api] tripo: ${what} network error`);
        throw internalError();
      }
      if (res.status === 429) {
        throw withDetail(busyError(), makeDetail('tripo', {
          status: 429, code: json && json.code, message: json && json.message,
        }));
      }
      if (notFoundIs404 && res.status === 404) {
        const e = new Error('tripo task not found');
        e.status = 404;
        throw e;
      }
      if (!res.ok || !json || typeof json !== 'object' || json.code !== 0 || !json.data || typeof json.data !== 'object') {
        throw fail(what, res.status, json);
      }
      return json.data;
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onCallerAbort);
    }
  }

  return {
    async upload({ data, mimeType = 'image/jpeg', filename = 'view.jpg', signal } = {}) {
      const form = new FormData();
      form.append('file', new Blob([data], { type: mimeType }), filename);
      const d = await request('upload', '/files', { method: 'POST', body: form, signal });
      if (typeof d.file_token !== 'string' || d.file_token === '') throw fail('upload', 200, { code: 'no_token' });
      return { fileToken: d.file_token };
    },

    async startMultiviewTask({ uploads, lightGlb = false, signal } = {}) {
      const { model } = readEnv(env);
      const inputs = VIEW_ORDER.map((v) => ({ [v]: uploads && uploads[v] }));
      const payload = { model, inputs };
      if (lightGlb) {
        payload.texture = false;
        payload.compress = 'geometry';
      }
      const d = await request('start', '/generation/multiview-to-model', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      });
      if (typeof d.task_id !== 'string' || d.task_id === '') throw fail('start', 200, { code: 'no_task_id' });
      return { taskId: d.task_id };
    },

    async status(taskId, { signal } = {}) {
      const d = await request('status', `/tasks/${encodeURIComponent(String(taskId))}`, { signal, notFoundIs404: true });
      const out = { status: d.status, progress: d.progress };
      const url = d.output && typeof d.output === 'object' ? d.output.model_url : undefined;
      if (typeof url === 'string' && url !== '') out.modelUrl = url;
      out.sizeBytes = null;
      return out;
    },

    async balance({ signal } = {}) {
      const d = await request('balance', '/account/balance', { signal });
      return { balance: d.balance, frozen: d.frozen };
    },
  };
}
