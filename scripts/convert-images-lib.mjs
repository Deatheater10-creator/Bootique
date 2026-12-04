// Pure helpers for scripts/convert-images.mjs (no sharp import, so tests can load this file).
import path from 'node:path';

export const IMAGE_CONFIG = Object.freeze({
  folders: ['public/assets/wardrobe', 'public/assets/create', 'public/assets/how'],
  maxSide: 2400,
  quality: 82,
});

const SOURCE_EXT = /\.(png|jpe?g)$/i;

/** True for .png/.jpg/.jpeg in any letter case (never .webp). */
export function isConvertible(fileName) {
  return typeof fileName === 'string' && SOURCE_EXT.test(fileName);
}

/** Same folder, same base name, .webp extension. */
export function webpPathFor(sourcePath) {
  return sourcePath.replace(SOURCE_EXT, '') + '.webp';
}

/** Keep only convertible files, sorted so the output order is stable. */
export function selectSources(paths) {
  return paths.filter((p) => isConvertible(path.basename(p))).sort();
}

/** Options for sharp's resize(): long side at most maxSide, never enlarge. */
export function resizeOptions(maxSide = IMAGE_CONFIG.maxSide) {
  return { width: maxSide, height: maxSide, fit: 'inside', withoutEnlargement: true };
}

/** Options for sharp's webp(). Alpha is kept by sharp unless told otherwise. */
export function webpOptions(quality = IMAGE_CONFIG.quality) {
  return { quality };
}

/** Skip when the .webp exists and is not older than the source. */
export function isUpToDate(sourceMtimeMs, outputMtimeMs) {
  return Number.isFinite(outputMtimeMs) && outputMtimeMs >= sourceMtimeMs;
}
