/**
 * Reduced-motion helpers. The value is read live, never cached.
 */
const QUERY = '(prefers-reduced-motion: reduce)';

function query() {
  if (typeof globalThis.matchMedia !== 'function') return null;
  try { return globalThis.matchMedia(QUERY); } catch { return null; }
}

export function reducedMotion() {
  return query()?.matches === true;
}

export function onMotionChange(cb) {
  const mql = query();
  if (!mql) return () => {};
  const handler = () => cb(reducedMotion());
  if (mql.addEventListener) mql.addEventListener('change', handler);
  else mql.addListener?.(handler);
  return () => {
    if (mql.removeEventListener) mql.removeEventListener('change', handler);
    else mql.removeListener?.(handler);
  };
}
