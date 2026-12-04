// Pure spring step for a hanging skeleton. Angles are in degrees, time in seconds.

export const MAX_ANGLE = 35;

/**
 * One semi-implicit Euler step of a damped spring pulling `angle` toward `target`.
 * `impulse` is added to the velocity first (deg/s). The angle is clamped to +-35 degrees;
 * when it hits the clamp the velocity pointing outward is dropped.
 */
export function springStep(state, { target = 0, k = 60, damping = 8, dt = 1 / 60 } = {}, impulse = 0) {
  const num = (v) => (Number.isFinite(v) ? v : 0);
  let angle = num(state?.angle);
  let velocity = num(state?.velocity) + num(impulse);
  const step = Math.min(Math.max(num(dt), 0), 0.05);
  const goal = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, num(target)));
  velocity += (num(k) * (goal - angle) - num(damping) * velocity) * step;
  angle += velocity * step;
  if (angle > MAX_ANGLE) { angle = MAX_ANGLE; if (velocity > 0) velocity = 0; }
  else if (angle < -MAX_ANGLE) { angle = -MAX_ANGLE; if (velocity < 0) velocity = 0; }
  return { angle, velocity };
}
