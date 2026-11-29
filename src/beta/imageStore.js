// The reference image is kept in this browser (IndexedDB: images are too big
// for localStorage), so it's still there after a reload, like the draft.
// Everything fails quietly: without storage the image just isn't kept.
const DB = "bv-editor-beta";
const STORE = "files";
const KEY = "reference-image";

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** { blob, settings } or null. */
export async function readImage() {
  try {
    const v = await run("readonly", (s) => s.get(KEY));
    return v && v.blob instanceof Blob ? v : null;
  } catch {
    return null;
  }
}

export async function writeImage(blob, settings) {
  try {
    await run("readwrite", (s) => s.put({ blob, settings }, KEY));
  } catch {
    /* not kept */
  }
}

export async function removeImage() {
  try {
    await run("readwrite", (s) => s.delete(KEY));
  } catch {
    /* nothing to remove */
  }
}
