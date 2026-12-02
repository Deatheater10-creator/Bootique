// Friendly errors: the only error shape that ever reaches the browser.
// Message wording is placeholder text until the owner approves final copy.

export const CODES = {
  BAD_REQUEST: 'bad_request',
  INVALID_TOKEN: 'invalid_token',
  LIMIT_REACHED: 'limit_reached',
  BUSY: 'busy',
  TIMEOUT: 'timeout',
  REFUSED: 'refused',
  MISSING_ENV: 'missing_env',
  STORE_UNAVAILABLE: 'store_unavailable',
  INTERNAL_ERROR: 'internal_error',
  IMAGES_UNAVAILABLE: 'images_unavailable',
};

export class FriendlyError extends Error {
  constructor(code, message, httpStatus = 500, extra = {}) {
    super(message);
    this.name = 'FriendlyError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.extra = extra && typeof extra === 'object' ? extra : {};
  }

  toJSON() {
    return { ...this.extra, code: this.code, message: this.message };
  }
}

// Provider detail: non-secret diagnostics for the real-call check only. It lives in a
// NON-ENUMERABLE property, so JSON.stringify, toJSON, spreads and HTTP bodies never see it.
const DETAIL_KEY = 'providerDetail';
const cap = (v, n) => (v == null ? null : String(v).slice(0, n));

/** Builds a detail object: { provider, status, code, message } (message capped at 500). */
export function makeDetail(provider, { status = null, code = null, message = null } = {}) {
  return {
    provider,
    status: typeof status === 'number' ? status : null,
    code: typeof code === 'number' || typeof code === 'string' ? code : null,
    message: cap(message, 500),
  };
}

/** Attaches a detail to an error (non-enumerable). Returns the error. */
export function withDetail(err, detail) {
  if (err && typeof err === 'object' && detail) {
    Object.defineProperty(err, DETAIL_KEY, { value: detail, enumerable: false, writable: true, configurable: true });
  }
  return err;
}

/** Reads the detail of an error, or null. */
export function getDetail(err) {
  return (err && typeof err === 'object' && err[DETAIL_KEY]) || null;
}

/** Copies the detail of `from` onto `to`. Returns `to`. */
export function copyDetail(to, from) {
  return withDetail(to, getDetail(from));
}

// Per-attempt diagnostics for the text step (real-call check only). Same rule as providerDetail:
// non-enumerable, so JSON.stringify, spreads and HTTP bodies never see it.
const DIAG_KEY = 'diagnostics';

/** Attaches a list of attempt diagnostics to an error (non-enumerable). Returns the error. */
export function withDiagnostics(err, diagnostics) {
  if (err && typeof err === 'object' && Array.isArray(diagnostics) && diagnostics.length) {
    Object.defineProperty(err, DIAG_KEY, { value: diagnostics, enumerable: false, writable: true, configurable: true });
  }
  return err;
}

/** Reads the attempt diagnostics of an error, or null. */
export function getDiagnostics(err) {
  return (err && typeof err === 'object' && err[DIAG_KEY]) || null;
}

/** 429 busy: the upstream model asked us to slow down. */
export function busyError(extra = {}) {
  return new FriendlyError(
    CODES.BUSY,
    'The spirits are busy right now. Try again in a minute.',
    429,
    extra,
  );
}

/**
 * 503 images_unavailable: painting is switched off (IMAGES_ENABLED) or the image provider
 * reports that its quota, rate limit or capacity is used up. Placeholder wording.
 */
export function imagesUnavailableError() {
  return new FriendlyError(
    CODES.IMAGES_UNAVAILABLE,
    'Images are unavailable today. Please come back tomorrow.',
    503,
  );
}

/** 500 missing_env: names the variables, never any value. */
export function missingEnvError(missing) {
  const names = Array.isArray(missing) ? missing : [missing];
  return new FriendlyError(
    CODES.MISSING_ENV,
    `Server setup is incomplete. Missing environment variable(s): ${names.join(', ')}.`,
    500,
    { missing: names },
  );
}

/** 500 internal_error with a generic message. */
export function internalError() {
  return new FriendlyError(
    CODES.INTERNAL_ERROR,
    'Something went bump in the server. Please try again.',
    500,
  );
}

/**
 * Write a FriendlyError to a Vercel/Node-style response. Any other error is
 * logged server-side (name only, no stack or message) and replaced with a
 * generic internal_error.
 */
export function sendFriendlyError(res, e) {
  let err = e;
  if (!(e instanceof FriendlyError)) {
    const kind = e && typeof e === 'object' && e.name ? String(e.name) : typeof e;
    console.error(`[api] unexpected error (${kind})`);
    err = internalError();
  }
  const body = err.toJSON();
  const status = err.httpStatus;
  if (typeof res.status === 'function') {
    res.status(status).json(body);
  } else {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(body));
  }
}
