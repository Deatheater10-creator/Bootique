// Pure line-art helpers (no DOM). See design.md "Line art conversion".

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
 * rgba image -> mask of w*h values, 255 = ink, 0 = paper.
 * Grayscale, optional 3x3 box blur, Sobel, magnitude min(255, hypot/4), threshold. Borders are 0.
 */
export function toLineArt({ data, width, height }, { threshold = 90, blur = true } = {}) {
  const w = Math.max(0, Math.floor(width) || 0);
  const h = Math.max(0, Math.floor(height) || 0);
  const out = new Uint8ClampedArray(w * h);
  if (w < 3 || h < 3 || !data) return out;

  const gray = new Float32Array(w * h);
  for (let i = 0, p = 0; i < w * h; i++, p += 4) {
    gray[i] = 0.299 * (data[p] || 0) + 0.587 * (data[p + 1] || 0) + 0.114 * (data[p + 2] || 0);
  }

  let src = gray;
  if (blur) {
    src = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = Math.min(h - 1, Math.max(0, y + dy));
          for (let dx = -1; dx <= 1; dx++) {
            const xx = Math.min(w - 1, Math.max(0, x + dx));
            sum += gray[yy * w + xx];
          }
        }
        src[y * w + x] = sum / 9;
      }
    }
  }

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const a = src[i - w - 1], b = src[i - w], c = src[i - w + 1];
      const d = src[i - 1], f = src[i + 1];
      const g = src[i + w - 1], hh = src[i + w], k = src[i + w + 1];
      const gx = c + 2 * f + k - (a + 2 * d + g);
      const gy = g + 2 * hh + k - (a + 2 * b + c);
      const mag = Math.min(255, Math.hypot(gx, gy) / 4);
      out[i] = mag >= threshold ? 255 : 0;
    }
  }
  return out;
}

/**
 * Indices where mask === 255, each exactly once, in reveal order.
 * 'pencil': bands of 12 rows, alternating direction, seeded jitter inside a band.
 * 'hammer': about 24 seeded strike centres, each takes the nearest remaining ~1/24 of the pixels.
 */
export function revealOrder(mask, width, height, mode = 'pencil', seed = 1) {
  const ink = [];
  for (let i = 0; i < mask.length; i++) if (mask[i] === 255) ink.push(i);
  const n = ink.length;
  const w = Math.max(1, Math.floor(width) || 1);
  const rand = rng(seed);

  if (mode === 'hammer') {
    if (n === 0) return new Uint32Array(0);
    const strikes = Math.min(24, n);
    const per = Math.ceil(n / strikes);
    let remaining = ink;
    const result = [];
    for (let s = 0; s < strikes && remaining.length; s++) {
      const centre = remaining[Math.floor(rand() * remaining.length)];
      const cx = centre % w, cy = Math.floor(centre / w);
      const scored = remaining.map((idx) => {
        const dx = (idx % w) - cx, dy = Math.floor(idx / w) - cy;
        return [dx * dx + dy * dy, idx];
      });
      scored.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
      const take = s === strikes - 1 ? scored.length : Math.min(per, scored.length);
      for (let j = 0; j < take; j++) result.push(scored[j][1]);
      remaining = scored.slice(take).map((p) => p[1]);
    }
    return Uint32Array.from(result);
  }

  const keyed = ink.map((idx) => {
    const x = idx % w, y = Math.floor(idx / w);
    const band = Math.floor(y / 12);
    const along = band % 2 === 0 ? x : w - 1 - x;
    return [band, along + rand() * 3, idx];
  });
  keyed.sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2]);
  return Uint32Array.from(keyed, (e) => e[2]);
}
