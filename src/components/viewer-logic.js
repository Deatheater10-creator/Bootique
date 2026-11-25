// Pure, DOM-free viewer logic: gestures, roving focus, announcements.

export const TAP_MAX_MOVE = 10; // CSS px
export const TAP_MAX_MS = 300;
export const ZOOM_MIN = 1;
export const ZOOM_MAX = 3;
export const ZOOM_STEP = 0.25;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);

export function clampZoom(zoom) {
  return clamp(num(zoom, ZOOM_MIN), ZOOM_MIN, ZOOM_MAX);
}

/** Step zoom by dir (+1 / -1) in ZOOM_STEP increments, clamped to 1..3. */
export function zoomStep(zoom, dir) {
  const next = clampZoom(zoom) + (dir < 0 ? -ZOOM_STEP : ZOOM_STEP);
  return clampZoom(Math.round(next * 100) / 100);
}

/**
 * Content is scaled about the viewport centre, so the largest pan that keeps the
 * viewport covered is (zoom - 1) * w / 2 horizontally and (zoom - 1) * h / 2 vertically.
 */
export function clampPan(panX, panY, zoom, viewport) {
  const z = clampZoom(zoom);
  const mx = ((z - 1) * num(viewport && viewport.w)) / 2;
  const my = ((z - 1) * num(viewport && viewport.h)) / 2;
  return {
    panX: clamp(num(panX), -mx, mx) + 0,
    panY: clamp(num(panY), -my, my) + 0,
  };
}

export function touchActionFor(zoom) {
  return zoom > 1 ? 'none' : 'pan-y';
}

/**
 * Gesture state machine. Coordinates are client coordinates; the viewport's
 * optional left/top (default 0) locate it so midpoints can be taken relative
 * to the viewport centre.
 */
export function createGesture({ zoom = 1, panX = 0, panY = 0, viewport = { w: 0, h: 0 } } = {}) {
  const vp = viewport;
  let z = clampZoom(zoom);
  let p = clampPan(panX, panY, z, vp);
  let mode = 'idle';
  let hadTwo = false;
  let moved = false;
  const ptrs = new Map(); // id -> { x, y, bx, by, t, panX, panY }
  let pinch = null; // { z0, d0, mx, my }

  const snap = () => ({ zoom: z, panX: p.panX, panY: p.panY, mode });
  const rel = (x, y) => ({
    x: x - num(vp.left) - num(vp.w) / 2,
    y: y - num(vp.top) - num(vp.h) / 2,
  });
  const geom = () => {
    const [a, b] = [...ptrs.values()];
    const m = rel((a.x + b.x) / 2, (a.y + b.y) / 2);
    return { d: Math.hypot(a.x - b.x, a.y - b.y), mx: m.x, my: m.y };
  };
  const rebase = () => {
    for (const q of ptrs.values()) {
      q.bx = q.x; q.by = q.y; q.panX = p.panX; q.panY = p.panY;
    }
  };
  const setZoom = nz => {
    z = nz;
    if (z <= 1) p = { panX: 0, panY: 0 };
  };

  function down(id, x, y, t) {
    ptrs.set(id, { x, y, bx: x, by: y, t, panX: p.panX, panY: p.panY });
    if (ptrs.size === 1) {
      moved = false;
      hadTwo = false;
      mode = 'pending';
    } else if (ptrs.size === 2) {
      hadTwo = true;
      const g = geom();
      pinch = { z0: z, d0: Math.max(g.d, 1e-6), mx: g.mx, my: g.my };
      mode = 'pinch';
    }
    return snap();
  }

  function move(id, x, y) {
    const q = ptrs.get(id);
    if (!q) return snap();
    q.x = x; q.y = y;
    if (Math.hypot(x - q.bx, y - q.by) > TAP_MAX_MOVE) moved = true;
    if (ptrs.size >= 2 && pinch) {
      const g = geom();
      const nz = clampZoom(pinch.z0 * (g.d / pinch.d0));
      // follow midpoint movement, then keep the content point under the midpoint
      const tx = p.panX + (g.mx - pinch.mx);
      const ty = p.panY + (g.my - pinch.my);
      const k = nz / z;
      p = clampPan(g.mx - (g.mx - tx) * k, g.my - (g.my - ty) * k, nz, vp);
      setZoom(nz);
      pinch.mx = g.mx; pinch.my = g.my;
      mode = 'pinch';
    } else if (ptrs.size === 1) {
      if (z > 1 && (mode === 'pan' || Math.hypot(x - q.bx, y - q.by) > TAP_MAX_MOVE)) {
        mode = 'pan';
        p = clampPan(q.panX + (x - q.bx), q.panY + (y - q.by), z, vp);
      } else if (moved && mode === 'pending') {
        mode = 'idle'; // zoom 1: page scrolls natively
      }
    }
    return snap();
  }

  function end(id, x, y, t, cancelled) {
    const q = ptrs.get(id);
    if (!q) return snap();
    if (x !== undefined) { q.x = x; q.y = y; }
    let tap;
    if (!cancelled && ptrs.size === 1 && !hadTwo && !moved
      && Math.hypot(q.x - q.bx, q.y - q.by) <= TAP_MAX_MOVE
      && t - q.t <= TAP_MAX_MS) {
      tap = { x: q.x, y: q.y };
    }
    ptrs.delete(id);
    pinch = null;
    if (ptrs.size === 0) {
      mode = 'idle';
      hadTwo = false;
    } else {
      rebase();
      mode = 'pending';
      if (ptrs.size >= 2) {
        const g = geom();
        pinch = { z0: z, d0: Math.max(g.d, 1e-6), mx: g.mx, my: g.my };
        mode = 'pinch';
      }
    }
    const out = snap();
    if (tap) out.tap = tap;
    return out;
  }

  return {
    down,
    move,
    up: (id, x, y, t) => end(id, x, y, t, false),
    cancel: id => end(id, undefined, undefined, 0, true),
    state: snap,
  };
}

// Roving focus
export function nextIndex(key, index, count) {
  if (!(count > 0)) return index;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return (index + 1) % count;
    case 'ArrowLeft':
    case 'ArrowUp':
      return (index - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return index;
  }
}

export function tabStops(count, active) {
  const n = Math.max(0, Math.floor(num(count)));
  const a = clamp(Math.floor(num(active)), 0, Math.max(0, n - 1));
  return Array.from({ length: n }, (_, i) => i === a);
}

// Announcements
export function announcementFor(event) {
  const e = event || {};
  switch (e.type) {
    case 'view': return `View: ${e.label}.`;
    case 'state': return `State: ${e.label}.`;
    case 'mode': return `Display mode: ${e.composite ? 'composite' : 'layered'}.`;
    case 'select': return `Selected ${e.name}${e.className ? `, ${e.className}` : ''}.`;
    case 'clear': return 'Selection cleared.';
    case 'visibility': return `${e.name} ${e.hidden ? 'hidden' : 'shown'}.`;
    case 'zoom': return `Zoom ${e.percent}%.`;
    case 'undrawn': {
      const names = Array.isArray(e.names) ? e.names.join(', ') : String(e.names ?? '');
      return `Not drawn in this view: ${names}.`;
    }
    default: return '';
  }
}
