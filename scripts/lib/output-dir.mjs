// Saves real-call check outputs (views, GLB) into real-check-output/<run id>/ (git-ignored).
// Only fixed file names are allowed; the folder is created when the first file is written.
import { join } from 'node:path';

export const OUTPUT_FOLDER = 'real-check-output';
const ALLOWED_NAME = /^(?:(?:front|right|back|left)\.(?:jpg|png|webp)|model\.glb)$/;
const RUN_ID = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z$/;

/** Run start time as YYYY-MM-DDTHH-MM-SSZ (UTC, valid Windows folder name). */
export function makeRunId(date = new Date()) {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z').replace(/:/g, '-');
}

/**
 * @param {{ root: string, runId: string, fs: { mkdirSync: Function, writeFileSync: Function } }} opts
 * @returns {(name: string, buffer: Buffer) => string} saveFile, returns the relative path
 */
export function createOutputSaver({ root, runId, fs }) {
  if (!RUN_ID.test(String(runId))) throw new Error('invalid run id');
  const relDir = `${OUTPUT_FOLDER}/${runId}`;
  let created = false;
  return function saveFile(name, buffer) {
    if (typeof name !== 'string' || !ALLOWED_NAME.test(name)) throw new Error('file name not allowed');
    const dir = join(root, OUTPUT_FOLDER, runId);
    if (!created) {
      fs.mkdirSync(dir, { recursive: true });
      created = true;
    }
    fs.writeFileSync(join(dir, name), buffer);
    return `${relDir}/${name}`;
  };
}
