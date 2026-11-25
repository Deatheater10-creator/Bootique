/**
 * KIROWEEN — Uploaded image store (IndexedDB)
 *
 * Keeps photos that are uploaded into homepage image slots, so they survive
 * a page refresh. Images are stored as Blobs, never as base64 strings, and
 * are shown through object URLs.
 *
 * This uses its own database ("kiroween-media") so the Stage 5 wardrobe
 * database can define its own schema and versions without clashing.
 *
 * Every function fails soft: if IndexedDB is unavailable or a record is
 * corrupted, callers get null/false and the page keeps working (the upload
 * still shows for the current visit, it just isn't saved).
 */

const DB_NAME    = 'kiroween-media';
const DB_VERSION = 1;
const STORE      = 'images';
const RECORD_VERSION = 1;

/** Old LocalStorage key prefixes from earlier builds. */
const LEGACY_PREFIX = 'kiroween-img-';
const LEGACY_SLIDE_PREFIX = 'kiroween-slide-';

let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) { reject(new Error('IndexedDB not supported')); return; }
    let req;
    try { req = indexedDB.open(DB_NAME, DB_VERSION); }
    catch (err) { reject(err); return; }

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      // If another tab upgrades the database, close so it isn't blocked.
      db.onversionchange = () => { db.close(); dbPromise = null; };
      resolve(db);
    };
    req.onerror   = () => reject(req.error);
    req.onblocked = () => reject(new Error('IndexedDB open blocked'));
  });
  // Allow a retry later if opening failed.
  dbPromise.catch(() => { dbPromise = null; });
  return dbPromise;
}

/** Run one request in a transaction and resolve with its result. */
async function run(mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx  = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    let result;
    if (req) req.onsuccess = () => { result = req.result; };
    tx.oncomplete = () => resolve(result);
    tx.onerror    = () => reject(tx.error);
    tx.onabort    = () => reject(tx.error || new Error('Transaction aborted'));
  });
}

function isValidRecord(r) {
  return r && typeof r.key === 'string'
    && r.blob instanceof Blob
    && typeof r.blob.type === 'string' && r.blob.type.startsWith('image/');
}

/**
 * Save an image for a slot key. Returns true when stored.
 * @param {string} key
 * @param {Blob} blob
 */
export async function saveImage(key, blob) {
  if (!(blob instanceof Blob) || !blob.type.startsWith('image/')) return false;
  try {
    await run('readwrite', store => store.put({
      key, blob, type: blob.type, size: blob.size,
      updatedAt: Date.now(), version: RECORD_VERSION,
    }));
    return true;
  } catch (err) {
    console.warn('[kiroween] Could not save image to IndexedDB:', err);
    return false;
  }
}

/**
 * Load every saved image. Corrupted records are deleted and skipped.
 * @returns {Promise<Map<string, Blob>>}
 */
export async function loadAllImages() {
  const out = new Map();
  try {
    const records = await run('readonly', store => store.getAll()) || [];
    const bad = [];
    for (const r of records) {
      if (isValidRecord(r)) out.set(r.key, r.blob);
      else if (r && typeof r.key === 'string') bad.push(r.key);
    }
    if (bad.length) {
      console.warn('[kiroween] Removing corrupted image records:', bad);
      await run('readwrite', store => { bad.forEach(k => store.delete(k)); return null; });
    }
  } catch (err) {
    console.warn('[kiroween] Could not read images from IndexedDB:', err);
  }
  return out;
}

/** Delete one saved image. */
export async function deleteImage(key) {
  try { await run('readwrite', store => store.delete(key)); return true; }
  catch (err) { console.warn('[kiroween] Could not delete image:', err); return false; }
}

/** Convert a base64 data URL to a Blob without fetch() (works offline). */
function dataUrlToBlob(dataUrl) {
  const m = /^data:(image\/[\w.+-]+);base64,(.*)$/s.exec(dataUrl || '');
  if (!m) return null;
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: m[1] });
}

/**
 * One-time move of images saved by earlier builds in LocalStorage.
 * - Hero slideshow uploads are dropped, not migrated (slideshow photos were
 *   removed on request).
 * - Everything else is copied to IndexedDB; the LocalStorage entry is only
 *   removed after the copy succeeds, so nothing is lost if IndexedDB fails.
 */
export async function migrateFromLocalStorage(isSlideshowKey) {
  let keys;
  try { keys = Object.keys(localStorage); } catch { return; }

  for (const lsKey of keys) {
    if (lsKey.startsWith(LEGACY_SLIDE_PREFIX)) {
      localStorage.removeItem(lsKey);
      continue;
    }
    if (!lsKey.startsWith(LEGACY_PREFIX)) continue;

    const slotKey = lsKey.slice(LEGACY_PREFIX.length);
    if (isSlideshowKey(slotKey)) { localStorage.removeItem(lsKey); continue; }

    const blob = dataUrlToBlob(localStorage.getItem(lsKey));
    if (!blob) { localStorage.removeItem(lsKey); continue; }   // unreadable, discard
    if (await saveImage(slotKey, blob)) localStorage.removeItem(lsKey);
  }
}
