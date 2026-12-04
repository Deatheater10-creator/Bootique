// Polls until `condition()` is truthy, so tests wait for the state they need instead of a fixed delay.
export async function waitFor(condition, { timeout = 2000, step = 10, message = 'waitFor: condition not met' } = {}) {
  const end = Date.now() + timeout;
  for (;;) {
    let value;
    try { value = condition(); } catch { value = false; }
    if (value) return value;
    if (Date.now() >= end) throw new Error(`${message} (after ${timeout} ms)`);
    await new Promise((r) => setTimeout(r, step));
  }
}
