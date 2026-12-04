// Converts PNG/JPG photos in public/assets/{wardrobe,create,how} to WebP next to the source.
// Usage: npm run images. Originals are never deleted. Safe to run again.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import {
  IMAGE_CONFIG, selectSources, webpPathFor, resizeOptions, webpOptions, isUpToDate,
} from './convert-images-lib.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function walk(dir) {
  let entries;
  try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return []; }
  const out = [];
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...await walk(full));
    else if (e.isFile()) out.push(full);
  }
  return out;
}

const kb = (n) => `${(n / 1024).toFixed(0)} KB`;

async function main() {
  const files = [];
  for (const folder of IMAGE_CONFIG.folders) files.push(...await walk(path.join(root, folder)));
  const sources = selectSources(files);
  if (!sources.length) console.log('No PNG/JPG files found.');
  for (const src of sources) {
    const out = webpPathFor(src);
    const rel = path.relative(root, src);
    const srcStat = await fs.stat(src);
    const outStat = await fs.stat(out).catch(() => null);
    if (outStat && isUpToDate(srcStat.mtimeMs, outStat.mtimeMs)) {
      console.log(`skip  ${rel} (webp is up to date, ${kb(outStat.size)})`);
      continue;
    }
    await sharp(src).rotate().resize(resizeOptions()).webp(webpOptions()).toFile(out);
    const after = (await fs.stat(out)).size;
    console.log(`ok    ${rel}  ${kb(srcStat.size)} -> ${kb(after)}`);
  }
}

main().catch((err) => { console.error(err.message); process.exit(1); });
