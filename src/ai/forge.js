// Forge client: paints any missing side views, uploads the four views to /api/forge one by one,
// starts the Tripo task, then polls /api/forge-status until it ends.
//
// Choices:
// - Polling is a recursive timer (setTimer, never setInterval). The first poll runs right after
//   the start call, then one poll every `pollMs` (default 3000 ms).
// - The timer functions and `now` are injectable so tests run without real waiting.
// - `maxWaitMs` (optional) counts from the start call; when it is exceeded the promise rejects
//   with code `timeout` and no more polls are made. The page decides the real limit (task 13.1).
// - Abort clears the pending timer, stops all requests and callbacks, and rejects with `aborted`.
import { AiError, getJSON, isAbortError, postJSON } from './client.js';
import { SIDE_VIEWS, paintSides } from './paint.js';

export const POLL_MS = 3000;
export const UPLOAD_ORDER = ['front', 'right', 'back', 'left'];

const abortError = () => new AiError('aborted', 'Cancelled.');
const timeoutError = () => new AiError('timeout', 'The forge took too long. Please try again later.');

function safe(fn, ...args) {
  try {
    fn?.(...args);
  } catch {
    // a failing callback must not break the forge
  }
}

const toPercent = (n) => (typeof n === 'number' && Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : 0);

/**
 * Forges the costume in 3D. Resolves
 * `{ taskId, modelUrl, sizeBytes, tooLargeForFunction, balance, views }` (views = all four, painted).
 * Throws an AiError on any failure; `bad_request` when the front view is missing (no requests).
 */
export async function forgeCostume({
  concept, paintToken, views, onView, onViewError, onProgress, convert, signal, fetch,
  setTimer = setTimeout, clearTimer = clearTimeout, pollMs = POLL_MS, maxWaitMs, now = () => Date.now(),
} = {}) {
  const front = views && views.front;
  if (!front || !front.dataUrl) throw new AiError('bad_request', 'Paint the front view first.');
  if (signal?.aborted) throw abortError();
  const net = { signal, fetch };
  const guard = () => { if (signal?.aborted) throw abortError(); };

  const all = { front };
  const missing = [];
  for (const v of SIDE_VIEWS) {
    if (views[v] && views[v].dataUrl) all[v] = views[v];
    else missing.push(v);
  }

  if (missing.length) {
    const painted = await paintSides({
      concept, paintToken, frontImage: front, missing, onView, onViewError, convert, signal, fetch,
    });
    guard();
    const failed = Object.values(painted.errors)[0];
    if (failed) throw failed;
    Object.assign(all, painted.views);
  }

  const uploads = {};
  for (const view of UPLOAD_ORDER) {
    const res = await postJSON('/api/forge', { view, image: all[view].dataUrl }, net);
    guard();
    uploads[view] = res.uploadRef;
  }
  const started = await postJSON('/api/forge', { uploads }, net);
  guard();
  const taskId = started.taskId;
  const startedAt = now();

  return new Promise((resolve, reject) => {
    let timer = null;
    let done = false;

    const finish = (fn, value) => {
      if (done) return;
      done = true;
      if (timer !== null) clearTimer(timer);
      timer = null;
      signal?.removeEventListener('abort', onAbort);
      fn(value);
    };
    function onAbort() {
      finish(reject, abortError());
    }
    if (signal) signal.addEventListener('abort', onAbort, { once: true });

    async function poll() {
      timer = null;
      if (done) return;
      try {
        const s = await getJSON(`/api/forge-status?taskId=${encodeURIComponent(taskId)}`, net);
        if (done || signal?.aborted) return;
        if (s.status === 'failed') {
          const e = s.error || {};
          finish(reject, new AiError(typeof e.code === 'string' ? e.code : 'internal_error',
            typeof e.message === 'string' ? e.message : 'The forge fizzled out. Please try again later.'));
          return;
        }
        if (s.status === 'success') {
          safe(onProgress, 100);
          finish(resolve, {
            taskId,
            modelUrl: s.modelUrl,
            sizeBytes: s.sizeBytes ?? null,
            tooLargeForFunction: !!s.tooLargeForFunction,
            balance: s.balance ?? null,
            views: all,
          });
          return;
        }
        safe(onProgress, Math.min(99, toPercent(s.progress)));
        if (maxWaitMs !== undefined && now() - startedAt >= maxWaitMs) {
          finish(reject, timeoutError());
          return;
        }
        timer = setTimer(poll, pollMs);
      } catch (e) {
        finish(reject, isAbortError(e) ? abortError() : e);
      }
    }
    poll();
  });
}
