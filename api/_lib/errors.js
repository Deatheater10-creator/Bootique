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
