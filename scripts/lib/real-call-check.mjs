// Real-call check logic (task 16.1). The owner runs it with `npm run real-check`.
// This module never reads process.env or the network by itself: everything it touches is
// passed in (env, ask, print, deps, now, sleep), so tests drive it with fakes only.
//
// Flow: print plan and costs -> typed approval (exactly "yes") -> 1 text call -> 1 front image
// call (through the real paint-service, so the global image caps count) -> optional 3-view step
// (own approval) -> optional Tripo step (own approval, only with four JPEG views). Any failure
// stops the run without a retry and marks the remaining services "not run".
//
// Choices:
// - The run works on a COPY of the env: MOCK_AI is forced to '0' there; the env is never written.
// - Outputs (views, GLB) are saved only through deps.saveFile(name, buffer); this file has no fs use.
// - TOKEN_SECRET empty (or the dev secret): a random one-off secret is generated in memory.
// - Counters use a fresh in-memory store. Upstash is never touched, so the caps of this run
//   are not shared with the deployed app's counters.
// - The text call goes through the real concept-service (a real issued Paint_Token), but its
//   model is wrapped so a second call is refused: exactly one real text call, no retry.
// - Never printed: keys, tokens, account ids, service-account content, signed URL queries.
//   Every line passes a redactor that masks the values of all secret variables.
import { randomBytes } from 'node:crypto';
import { createConcept } from '../../api/_lib/concept-service.js';
import { paintView } from '../../api/_lib/paint-service.js';
import { createLimiter } from '../../api/_lib/limiter.js';
import { createMemoryStore } from '../../api/_lib/store.js';
import { resolveImageProvider, imagesEnabled } from '../../api/_lib/env.js';
import { requiredImageEnv } from '../../api/_lib/image.js';
import { jpegDimensions } from '../../api/_lib/jpeg.js';
import { DEV_SECRET } from '../../api/_lib/token.js';
import { normalizeStatus } from '../../api/_lib/forge-status-service.js';
import { TRIPO_LABEL } from '../../src/ai/costs.js';

export const WISH = 'I run on coffee and never sleep';
export const NOT_REVEALED = 'not revealed in this run';
export const POLL_INTERVAL_MS = 5000;
export const TRIPO_TIMEOUT_MS = 300_000;
export const TEXT_ENV = ['GEMINI_API_KEY', 'TEXT_MODEL'];
export const TRIPO_ENV = ['TRIPO_API_KEY', 'TRIPO_MODEL_VERSION'];
export const SECRET_NAMES = [
  'GEMINI_API_KEY', 'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN', 'GOOGLE_SERVICE_ACCOUNT_JSON',
  'GOOGLE_CLOUD_PROJECT', 'TRIPO_API_KEY', 'TOKEN_SECRET', 'UPSTASH_REDIS_REST_URL',
  'UPSTASH_REDIS_REST_TOKEN', 'KV_REST_API_URL', 'KV_REST_API_TOKEN',
];
const SIDE_VIEWS = ['right', 'back', 'left'];
const UPLOAD_ORDER = ['front', 'right', 'back', 'left'];
const FORMAT_NAMES = { 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP' };

// ---------- env loading (used by the CLI wrapper) ----------

/** Tiny .env parser: KEY=VALUE lines, # comments, optional `export `, quotes stripped. */
export function parseEnv(text) {
  const out = {};
  for (const rawLine of String(text ?? '').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === '' || line.startsWith('#')) continue;
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"') && v.length >= 2) || (v.startsWith("'") && v.endsWith("'") && v.length >= 2)) {
      v = v.slice(1, -1);
    } else {
      const hash = v.search(/\s#/);
      if (hash >= 0) v = v.slice(0, hash).trim();
    }
    out[m[1]] = v;
  }
  return out;
}

/**
 * Builds the env COPY for this run: the given base env, then `.env`, then `.env.local`
 * (which overrides `.env` only when it exists). An empty value in a file never blanks a
 * variable that is already set. `readText(name)` returns the file text or null. Writes nothing.
 */
export function loadEnvCopy({ base = {}, readText }) {
  const env = { ...base };
  for (const name of ['.env', '.env.local']) {
    const text = readText(name);
    if (text == null) continue;
    for (const [k, v] of Object.entries(parseEnv(text))) {
      if (v !== '' || env[k] === undefined) env[k] = v;
    }
  }
  return env;
}

// ---------- helpers ----------

const isSet = (v) => typeof v === 'string' && v.trim() !== '';
const missingNames = (env, names) => names.filter((n) => !isSet(env[n]));
const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;
const isYes = (answer) => typeof answer === 'string' && answer.trim().toLowerCase() === 'yes';

function collectSecrets(env) {
  const found = new Set();
  const add = (v) => { if (typeof v === 'string' && v.trim().length >= 4) found.add(v.trim()); };
  for (const name of SECRET_NAMES) {
    add(env[name]);
    if (name === 'GOOGLE_SERVICE_ACCOUNT_JSON' && isSet(env[name])) {
      try {
        const walk = (o) => {
          if (typeof o === 'string') add(o);
          else if (o && typeof o === 'object') Object.values(o).forEach(walk);
        };
        walk(JSON.parse(env[name]));
      } catch { /* not JSON: the whole value is already masked */ }
    }
  }
  return [...found].sort((a, b) => b.length - a.length);
}

function makeRedactor(env) {
  const secrets = collectSecrets(env);
  return (line) => {
    let s = String(line);
    for (const secret of secrets) s = s.split(secret).join('[hidden]');
    return s;
  };
}

function describeError(e) {
  if (e && e.name === 'FriendlyError') return `${e.code}: ${e.message}`;
  return `unexpected error (${e && e.name ? e.name : typeof e})`;
}

function bufferFromDataUrl(dataUrl) {
  const i = String(dataUrl).indexOf(',');
  return Buffer.from(String(dataUrl).slice(i + 1), 'base64');
}

function mimeFromDataUrl(dataUrl) {
  const m = /^data:([^;,]+)/.exec(String(dataUrl));
  return m ? m[1].toLowerCase() : 'unknown';
}

const formatName = (mime) => FORMAT_NAMES[mime] || mime;
const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Wraps the text model so only one real call can happen (no retry). */
function singleCallModel(model) {
  let calls = 0;
  return {
    async generate(args) {
      calls += 1;
      if (calls > 1) throw new Error('second text call refused');
      return model.generate(args);
    },
  };
}

// ---------- main ----------

/**
 * @param {object} opts
 * @param {object} opts.env        env copy (see loadEnvCopy). Not modified.
 * @param {(question: string) => Promise<string|null>} opts.ask   null means end of input
 * @param {(line: string) => void} opts.print
 * @param {{ textModel: Function, imageClient: Function, tripo: Function, fetch: Function }} opts.deps
 *   textModel(env) -> { generate }, imageClient(env, { onDebug }) -> { paint },
 *   tripo(env) -> { upload, startMultiviewTask, status, balance }, fetch = fetch-like
 * @param {() => number} [opts.now]
 * @param {(ms: number) => Promise<void>} [opts.sleep]
 * @param {boolean} [opts.dryRun]
 */
export async function runCheck({
  env: givenEnv, ask, print, deps, now = () => Date.now(), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), dryRun = false,
}) {
  // The run's own env copy. MOCK_AI is off here only.
  const env = { ...givenEnv, MOCK_AI: '0' };
  if (!isSet(env.TOKEN_SECRET) || env.TOKEN_SECRET.trim() === DEV_SECRET) {
    env.TOKEN_SECRET = randomBytes(24).toString('hex');
  }
  const redact = makeRedactor(env);
  const out = (line = '') => print(redact(line));

  const results = { text: 'not run', image: 'not run', tripo: 'not run' };
  const answers = { Q1: NOT_REVEALED, Q3: NOT_REVEALED, Q4: NOT_REVEALED, Q5: NOT_REVEALED };
  const details = [];
  const outcome = { results, answers, cancelled: false, taskId: null, creditsUsed: null, glbKb: null };

  // Saved outputs. The logic never touches fs: deps.saveFile(name, buffer) returns the relative path.
  const saved = [];
  const save = (name, buffer) => {
    if (typeof deps.saveFile !== 'function') return;
    try {
      saved.push({ path: deps.saveFile(name, buffer), size: buffer.length });
    } catch {
      out(`Could not save ${name}.`);
    }
  };
  const saveView = (view, buffer, mime) => {
    const ext = EXTENSIONS[mime];
    if (ext) save(`${view}.${ext}`, buffer);
  };

  const finish = () => {
    if (saved.length) {
      out('');
      out(`Saved to ${saved[0].path.slice(0, saved[0].path.lastIndexOf('/') + 1)}`);
      for (const f of saved) out(`  ${f.path.slice(f.path.lastIndexOf('/') + 1)}: ${f.size} bytes (${kb(f.size)})`);
    }
    out('');
    out('=== Result ===');
    out(`Text (Gemini): ${results.text}`);
    out(`Image: ${results.image}`);
    out(`Tripo: ${results.tripo}`);
    for (const d of details) out(d);
    out('');
    out('Answers:');
    out(`Q1 (GLB link for the browser): ${answers.Q1}`);
    out(`Q3 (Tripo documentation points): ${answers.Q3}`);
    out(`Q4 (image reference support): ${answers.Q4}`);
    out(`Q5 (image model returns JPEG directly): ${answers.Q5}`);
    return outcome;
  };
  const cancel = (why = 'run cancelled') => {
    out(why);
    outcome.cancelled = true;
    return outcome;
  };

  // ----- provider and per-step env -----
  let provider;
  try {
    provider = resolveImageProvider(env);
  } catch {
    out('IMAGE_PROVIDER must be "cloudflare" or "vertex". No call was made.');
    return finish();
  }
  const modelId = provider === 'vertex' ? (env.IMAGE_MODEL || '').trim() : (env.CF_IMAGE_MODEL || '').trim();
  const imageEnvNames = requiredImageEnv(env);
  const imagesOn = imagesEnabled(env);
  const missingText = missingNames(env, TEXT_ENV);
  const missingImage = imagesOn ? missingNames(env, imageEnvNames) : [];
  const missingTripo = missingNames(env, TRIPO_ENV);

  // ----- plan and costs -----
  out('BOOtique real-call check');
  out('');
  out('Planned steps and costs:');
  out(`1. Text: 1 Gemini text call (free tier). Model: ${isSet(env.TEXT_MODEL) ? env.TEXT_MODEL.trim() : '(TEXT_MODEL not set)'}.`);
  if (imagesOn) {
    out(`2. Image: 1 front-view image call. Provider: ${provider}, model: ${modelId || '(not set)'}.`);
    if (provider === 'cloudflare') {
      out('   Cost: counts against your Cloudflare Workers AI free daily allocation (neurons).');
      out('   Exact neurons: shown in your Cloudflare dashboard.');
    } else {
      out('   Cost: paid from your Google Cloud credits.');
    }
    out('3. Optional, asked separately: 3-view step, 3 more image calls (right, back, left, with the front view as reference).');
    out(`4. Optional, asked separately, only with four JPEG views: Tripo, 4 uploads and 1 task, ${TRIPO_LABEL}. The live balance is shown only after you approve that step.`);
  } else {
    out('2. Image: not run, because IMAGES_ENABLED is 0 or false.');
  }
  out('Counters for this run use an in-memory store (your Upstash counters are not touched).');
  out('');

  if (dryRun) {
    out('Environment values (set: true/false, values never shown):');
    const names = [...TEXT_ENV, ...(imagesOn ? imageEnvNames : []), ...TRIPO_ENV, 'TOKEN_SECRET'];
    for (const n of names) {
      const note = n === 'TOKEN_SECRET' && !isSet(givenEnv.TOKEN_SECRET) ? ' (a one-off secret is generated for the run)' : '';
      out(`  ${n}: ${isSet(givenEnv[n])}${note}`);
    }
    out(`  IMAGE_PROVIDER: ${provider}`);
    out(`  images enabled: ${imagesOn}`);
    out('Dry run: no real call was made.');
    return outcome;
  }

  if (missingText.length || missingImage.length) {
    if (missingText.length) out(`Missing for the text step: ${missingText.join(', ')}.`);
    if (missingImage.length) out(`Missing for the image step: ${missingImage.join(', ')}.`);
    out('No call was made. Fill in those values in .env and run again.');
    return finish();
  }

  // ----- approval 1 -----
  const first = await ask(
    imagesOn
      ? 'Type "yes" to make 1 real text call and 1 real front-view image call (anything else cancels): '
      : 'Type "yes" to make 1 real text call (images are switched off) (anything else cancels): ',
  );
  if (!isYes(first)) return cancel();

  // Shared in-memory pieces for this run.
  const store = createMemoryStore({ now });
  const limiter = createLimiter({ store, env, now });

  // ----- text -----
  out('Text: calling Gemini once...');
  let concept;
  let paintToken;
  try {
    const model = singleCallModel(deps.textModel(env));
    const r = await createConcept({
      body: { wish: WISH },
      visitorId: 'real-check',
      ip: '127.0.0.1',
      deps: { env, now, limiter, model },
    });
    if (!r.concept) throw Object.assign(new Error('refused'), { name: 'Refused' });
    concept = r.concept;
    paintToken = r.paintToken;
    results.text = 'pass';
    out(`Text: pass (costume "${concept.name}").`);
  } catch (e) {
    results.text = 'fail';
    out(`Text: FAILED. ${describeError(e)}`);
    return finish();
  }

  if (!imagesOn) {
    out('Image: not run (IMAGES_ENABLED is 0 or false).');
    return finish();
  }

  // ----- front image (through the real paint-service) -----
  const debugEvents = [];
  const imageClient = deps.imageClient(env, { onDebug: (info) => debugEvents.push(info) });
  const paintDeps = { env, now, store, limiter, image: imageClient };
  const stopOnImageError = (label, e) => {
    results.image = 'fail';
    if (e && e.code === 'images_unavailable') {
      out(`${label}: STOPPED. The image provider says images are unavailable (quota, rate limit or capacity). ${e.message}`);
    } else if (e && e.code === 'limit_reached') {
      out(`${label}: STOPPED. An image cap was reached (limit_reached). ${e.message}`);
    } else {
      out(`${label}: FAILED. ${describeError(e)}`);
    }
  };

  out('Image: painting the front view once...');
  let front;
  try {
    front = await paintView({ body: { view: 'front', concept, paintToken }, deps: paintDeps });
  } catch (e) {
    stopOnImageError('Image', e);
    return finish();
  }
  const frontBuf = bufferFromDataUrl(front.dataUrl);
  const frontMime = mimeFromDataUrl(front.dataUrl);
  saveView('front', frontBuf, frontMime);
  const frontIsJpeg = front.jpeg === true;
  const dims = frontIsJpeg ? jpegDimensions(frontBuf) : null;
  results.image = 'pass';
  answers.Q5 = frontIsJpeg
    ? 'yes, the image model returned JPEG directly'
    : `no, the image model returned ${formatName(frontMime)}; the browser must convert it to JPEG`;
  out(`Image: pass. Provider: ${provider}, model: ${modelId}.`);
  out(`  Returned format: ${formatName(frontMime)}${frontIsJpeg ? '' : ' (not a complete JPEG)'}, size: ${frontBuf.length} bytes (${kb(frontBuf.length)}).`);
  if (dims) out(`  Image dimensions: ${dims.width}x${dims.height}.`);
  else if (frontIsJpeg) out('  Image dimensions: could not be read.');
  else out('  Image dimensions: not read (not a JPEG). No conversion is done here.');
  const dbg = debugEvents[debugEvents.length - 1];
  if (provider === 'cloudflare' && dbg) {
    out(`  Response wrapper seen: ${dbg.wrapper === 'result.image' ? 'result.image' : 'top-level image'}.`);
  }

  if (!frontIsJpeg) {
    details.push('Tripo: not run (the front view is not a JPEG; the server never converts, and side views need a JPEG reference).');
    return finish();
  }

  // ----- optional 3-view step -----
  const views = { front: frontBuf };
  const second = await ask(
    'Optional 3-view step: 3 more image calls (right, back, left, front view as reference). Type "yes" to run it (anything else skips it and the Tripo step): ',
  );
  if (!isYes(second)) {
    out('3-view step skipped. Tripo step: not run.');
    return finish();
  }
  let sideIndex = 0;
  try {
    for (const view of SIDE_VIEWS) {
      sideIndex += 1;
      out(`Image: painting the ${view} view (${sideIndex} of 3)...`);
      const r = await paintView({
        body: { view, concept, paintToken, frontImage: front.dataUrl },
        deps: paintDeps,
      });
      const buf = bufferFromDataUrl(r.dataUrl);
      const mime = mimeFromDataUrl(r.dataUrl);
      saveView(view, buf, mime);
      if (r.jpeg !== true) {
        results.image = 'fail';
        out(`Image: the ${view} view is not a JPEG. Format: ${formatName(mime)}, size: ${buf.length} bytes (${kb(buf.length)}). No conversion is done here. Tripo step: not run.`);
        if (provider === 'cloudflare') answers.Q4 = 'the front view was accepted as reference for the side views';
        return finish();
      }
      views[view] = buf;
    }
  } catch (e) {
    stopOnImageError('Image (3-view step)', e);
    answers.Q4 = `${NOT_REVEALED} (a side-view call failed)`;
    out('Tripo step: not run.');
    return finish();
  }
  answers.Q4 = `yes, the front view (${dims ? `${dims.width}x${dims.height}` : 'JPEG'}) was accepted as reference for the right, back and left views`;
  if (provider === 'cloudflare') {
    out(`Reference check: the ${dims ? `${dims.width}x${dims.height}` : '384x512'} front view was accepted as reference for the side views.`);
  }
  out('3-view step: pass.');

  // ----- optional Tripo step -----
  if (missingTripo.length) {
    out(`Tripo step: not run. Missing values: ${missingTripo.join(', ')}.`);
    return finish();
  }
  const third = await ask(
    `Optional Tripo step: 4 uploads and 1 forge task, ${TRIPO_LABEL}. The live balance is read after you approve. Type "yes" to run it (anything else skips it): `,
  );
  if (!isYes(third)) {
    out('Tripo step skipped.');
    return finish();
  }

  const tripo = deps.tripo(env);
  try {
    const before = await tripo.balance();
    out(`Tripo: balance before: ${before.balance}${before.frozen !== undefined ? `, frozen: ${before.frozen}` : ''}.`);

    const tokens = {};
    for (const view of UPLOAD_ORDER) {
      out(`Tripo: uploading the ${view} view...`);
      const u = await tripo.upload({ data: views[view], mimeType: 'image/jpeg', filename: `${view}.jpg` });
      tokens[view] = u.fileToken;
    }
    out('Tripo: starting one multiview task...');
    const { taskId } = await tripo.startMultiviewTask({ uploads: tokens });
    outcome.taskId = taskId;
    out(`Tripo: task id: ${taskId}`);
    const startedAt = now();

    let modelUrl = null;
    for (;;) {
      const s = await tripo.status(taskId);
      const status = normalizeStatus(s && s.status);
      if (status === 'success') {
        modelUrl = s.modelUrl;
        break;
      }
      if (status === 'failed') {
        results.tripo = 'fail';
        out(`Tripo: FAILED. The task ended with status "${String(s && s.status).slice(0, 30)}". Task id: ${taskId}`);
        return finish();
      }
      if (now() - startedAt >= TRIPO_TIMEOUT_MS) {
        results.tripo = 'fail';
        out(`Tripo: FAILED. timeout: the task did not finish within ${TRIPO_TIMEOUT_MS / 1000} seconds. Task id: ${taskId}`);
        return finish();
      }
      out(`Tripo: ${status}, progress ${Number.isFinite(s && s.progress) ? s.progress : '?'}%`);
      await sleep(POLL_INTERVAL_MS);
    }

    const after = await tripo.balance();
    out(`Tripo: balance after: ${after.balance}${after.frozen !== undefined ? `, frozen: ${after.frozen}` : ''}.`);
    const total = (b) => Number(b.balance) + (Number.isFinite(Number(b.frozen)) ? Number(b.frozen) : 0);
    const used = total(before) - total(after);
    outcome.creditsUsed = used;
    out(`Tripo: exact credits used: ${used} (balance plus frozen before, minus balance plus frozen after).`);
    if (Number(after.frozen) > 0) out('  Note: some credits are still frozen after the task, so this figure may still change.');
    results.tripo = 'pass';

    // Q1: download once with no auth.
    await checkGlb({ modelUrl, fetchFn: deps.fetch, out, outcome, answers, details, saveGlb: (buf) => save('model.glb', buf) });
    answers.Q3 = 'confirmed in this run: upload, multiview task, status and balance answered as the client expects';
  } catch (e) {
    results.tripo = 'fail';
    out(`Tripo: FAILED. ${describeError(e)}${outcome.taskId ? ` Task id: ${outcome.taskId}` : ''}`);
  }
  return finish();
}

async function checkGlb({ modelUrl, fetchFn, out, outcome, answers, saveGlb }) {
  let host = 'unknown host';
  try { host = new URL(modelUrl).host; } catch { /* keep */ }
  out(`Tripo: downloading the GLB once from ${host} (no authentication)...`);
  try {
    const res = await fetchFn(modelUrl, { method: 'GET', headers: { Origin: 'http://localhost:3000' } });
    const cors = res.headers && typeof res.headers.get === 'function' ? res.headers.get('access-control-allow-origin') : null;
    if (res.status === 401 || res.status === 403) {
      answers.Q1 = `the link needs authentication (HTTP ${res.status}); use the lighter-GLB fallback`;
      out(`  Download refused: HTTP ${res.status}.`);
      return;
    }
    if (!res.ok) {
      answers.Q1 = `${NOT_REVEALED} (download answered HTTP ${res.status})`;
      out(`  Download failed: HTTP ${res.status}.`);
      return;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (saveGlb) saveGlb(buf);
    const magic = buf.length >= 4 && buf.toString('latin1', 0, 4) === 'glTF';
    outcome.glbKb = Number((buf.length / 1024).toFixed(1));
    out(`  GLB size: ${kb(buf.length)} (${buf.length} bytes). glTF header: ${magic ? 'yes' : 'NO'}.`);
    out(`  access-control-allow-origin: ${cors ?? 'not sent'}.`);
    const expiry = 'The link expires after about 5 minutes according to the Tripo docs (not measured here).';
    answers.Q1 = cors
      ? `downloadable without authentication from Node; CORS header "${cors}" seen, so a browser can probably load it directly. ${expiry}`
      : `downloadable without authentication from Node; no CORS header seen, so a browser download from another origin may be blocked (fallback: lighter GLB). ${expiry}`;
  } catch (e) {
    answers.Q1 = `${NOT_REVEALED} (the download failed: ${e && e.name ? e.name : 'error'})`;
    out('  Download failed.');
  }
}
