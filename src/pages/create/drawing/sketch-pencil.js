// Pencil mode of the Live_Drawing: procedural strokes along a path set, plus graphite dust.
// No DOM needed here; everything draws on a canvas 2D context passed in.

const INK = '#3a3835';

function rng(seed) {
  let a = (Number(seed) || 0) >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Samples an SVG path `d` string made of absolute M, L, C and Z commands into polylines
 * (one per subpath), with points about `spacing` apart. Pure; no SVG DOM needed.
 */
export function samplePath(d, spacing = 5) {
  const tokens = String(d).match(/[MLCZ]|-?\d*\.?\d+/g) ?? [];
  const subpaths = [];
  let cur = null;
  let start = null;
  let i = 0;
  const num = () => Number(tokens[i++]);
  const isCmd = (t) => /^[MLCZ]$/.test(t);
  let cmd = '';
  while (i < tokens.length) {
    if (isCmd(tokens[i])) cmd = tokens[i++];
    else if (!cmd) break;
    if (cmd === 'M') {
      start = [num(), num()];
      cur = [start];
      subpaths.push(cur);
      cmd = 'L';
    } else if (cmd === 'L' && cur) {
      cur.push([num(), num()]);
    } else if (cmd === 'C' && cur) {
      const [x0, y0] = cur[cur.length - 1];
      const x1 = num(), y1 = num(), x2 = num(), y2 = num(), x3 = num(), y3 = num();
      for (let s = 1; s <= 16; s++) {
        const t = s / 16, u = 1 - t;
        cur.push([
          u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
          u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3,
        ]);
      }
    } else if (cmd === 'Z' && cur && start) {
      cur.push(start);
      cmd = '';
    } else {
      break;
    }
  }
  return subpaths.map((pts) => resample(pts, spacing)).filter((pts) => pts.length > 1);
}

function resample(points, spacing) {
  const out = [points[0]];
  let carry = 0;
  for (let k = 1; k < points.length; k++) {
    const [ax, ay] = points[k - 1];
    const [bx, by] = points[k];
    const len = Math.hypot(bx - ax, by - ay);
    let at = spacing - carry;
    while (at <= len) {
      out.push([ax + ((bx - ax) * at) / len, ay + ((by - ay) * at) / len]);
      at += spacing;
    }
    carry = len - (at - spacing);
  }
  const last = points[points.length - 1];
  const tail = out[out.length - 1];
  if (tail[0] !== last[0] || tail[1] !== last[1]) out.push(last);
  return out;
}

/** Low-frequency jitter of at most +-amp, deterministic for a seed. */
function jitter(points, amp, rand) {
  const p1 = rand() * 6.28, p2 = rand() * 6.28, p3 = rand() * 6.28, p4 = rand() * 6.28;
  return points.map(([x, y], k) => [
    x + amp * 0.5 * (Math.sin(k * 0.31 + p1) + Math.sin(k * 0.11 + p2)),
    y + amp * 0.5 * (Math.sin(k * 0.27 + p3) + Math.sin(k * 0.13 + p4)),
  ]);
}

/** Diagonal hatch lines clipped analytically to a rectangle. */
export function hatchLines(rect, spacing = 7) {
  const { x, y, w, h } = rect;
  const lines = [];
  for (let c = -h; c <= w; c += spacing) {
    // line from (x + c, y + h) up-right at 45 degrees, clipped to the rectangle
    let ax = x + c, ay = y + h, bx = x + c + h, by = y;
    if (ax < x) { ay -= x - ax; ax = x; }
    if (bx > x + w) { by += bx - (x + w); bx = x + w; }
    if (ax < bx && ay > by) lines.push([[ax, ay], [bx, by]]);
  }
  return lines;
}

function pathLength(points) {
  let n = 0;
  for (let k = 1; k < points.length; k++) {
    n += Math.hypot(points[k][0] - points[k - 1][0], points[k][1] - points[k - 1][1]);
  }
  return n;
}

function drawSegment(ctx, a, b) {
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.stroke();
}

function setPen(ctx, alpha = 0.7, width = 1.2) {
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = INK;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.globalAlpha = alpha;
}

/**
 * Stroke engine. `step(ctx, dtMs)` draws the next piece of the sketch and returns the pencil
 * tip `{x, y}` (or null while erasing). Phases: outline, hatch, hold, erase, then again.
 * The erase only fades the drawing by 25% a few times, so the area is never blank.
 */
export function createSketchPencil({ paths, width = 300, height = 420, seed = 1, outlineSpeed = 260, hatchSpeed = 420, hatchRegions = [] } = {}) {
  const rand = rng(seed);
  const outline = [];
  for (const d of paths ?? []) {
    for (const pts of samplePath(d)) outline.push(jitter(pts, 1.5, rand));
  }
  const hatch = [];
  for (const rect of hatchRegions) {
    for (const [a, b] of hatchLines(rect)) hatch.push(jitter(resample([a, b], 6), 0.8, rand));
  }
  const outlineTotal = outline.reduce((n, s) => n + pathLength(s), 0);

  let phase = 'outline';
  let strokeIndex = 0;
  let pointIndex = 0;
  let timer = 0;
  let fades = 0;
  let lastTip = null;

  function reset() {
    phase = 'outline';
    strokeIndex = 0;
    pointIndex = 0;
    timer = 0;
    fades = 0;
    lastTip = null;
  }

  function advance(ctx, strokes, budget) {
    setPen(ctx, phase === 'hatch' ? 0.35 : 0.7, phase === 'hatch' ? 0.8 : 1.2);
    while (budget > 0 && strokeIndex < strokes.length) {
      const stroke = strokes[strokeIndex];
      if (pointIndex + 1 >= stroke.length) {
        strokeIndex++;
        pointIndex = 0;
        continue;
      }
      const a = stroke[pointIndex];
      const b = stroke[pointIndex + 1];
      drawSegment(ctx, a, b);
      budget -= Math.hypot(b[0] - a[0], b[1] - a[1]);
      pointIndex++;
      lastTip = { x: b[0], y: b[1] };
    }
    return strokeIndex >= strokes.length;
  }

  function step(ctx, dtMs) {
    const dt = Math.max(0, Number(dtMs) || 0);
    if (phase === 'outline') {
      if (advance(ctx, outline, (outlineSpeed * dt) / 1000)) {
        phase = hatch.length ? 'hatch' : 'hold';
        strokeIndex = 0;
        pointIndex = 0;
      }
      return lastTip;
    }
    if (phase === 'hatch') {
      if (advance(ctx, hatch, (hatchSpeed * dt) / 1000)) { phase = 'hold'; timer = 0; }
      return lastTip;
    }
    if (phase === 'hold') {
      timer += dt;
      if (timer >= 800) { phase = 'erase'; timer = 0; fades = 0; }
      return lastTip;
    }
    // erase: fade by 25% every 250 ms, four times, then draw again over the ghost
    timer += dt;
    if (timer >= 250) {
      timer = 0;
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'source-over';
      fades++;
      if (fades >= 4) reset();
    }
    return null;
  }

  /** Static half-finished sketch: the first `fraction` of the outline length, once. */
  function drawStatic(ctx, fraction = 0.5) {
    setPen(ctx);
    let budget = outlineTotal * Math.min(1, Math.max(0, fraction));
    for (const stroke of outline) {
      for (let k = 1; k < stroke.length && budget > 0; k++) {
        drawSegment(ctx, stroke[k - 1], stroke[k]);
        budget -= Math.hypot(stroke[k][0] - stroke[k - 1][0], stroke[k][1] - stroke[k - 1][1]);
      }
      if (budget <= 0) break;
    }
  }

  return { step, reset, drawStatic, get phase() { return phase; }, outlineLength: outlineTotal };
}

/** Graphite dust: at most `max` live particles, spawned at the tip, drifting down, fading over `life` ms. */
export function createGraphiteDust({ max = 60, life = 600, seed = 7 } = {}) {
  const rand = rng(seed);
  let particles = [];
  let spawnCarry = 0;

  function update(dtMs, tip) {
    const dt = Math.max(0, Number(dtMs) || 0);
    particles = particles.filter((p) => (p.age += dt) < life);
    for (const p of particles) {
      p.x += (p.vx * dt) / 1000;
      p.y += (p.vy * dt) / 1000;
    }
    if (tip) {
      spawnCarry += (max / life) * dt; // steady state is about `max` live particles
      while (spawnCarry >= 1 && particles.length < max) {
        spawnCarry -= 1;
        particles.push({ x: tip.x, y: tip.y, vx: (rand() - 0.5) * 16, vy: 10 + rand() * 20, age: 0, r: 0.6 + rand() * 0.9 });
      }
      if (particles.length >= max) spawnCarry = 0;
    }
  }

  function draw(ctx, width, height) {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = INK;
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, 1 - p.age / life) * 0.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  return { update, draw, clear() { particles = []; spawnCarry = 0; }, get count() { return particles.length; } };
}
