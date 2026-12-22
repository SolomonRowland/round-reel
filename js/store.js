// Saved data. Rounds, scores and looks are small and live in localStorage.
// Video clips are large and live in IndexedDB, on this device only.

const KEY = 'round-reel-v1';

export function loadState() {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; }
}
export function saveState(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (e) { return false; }
}

let dbPromise = null;
function db() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open('round-reel', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('clips');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}
function tx(mode, run) {
  return db().then((d) => new Promise((resolve, reject) => {
    const t = d.transaction('clips', mode), req = run(t.objectStore('clips'));
    t.oncomplete = () => resolve(req && req.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Storage is full or unavailable'));
  }));
}
export const putClip = (id, blob) => tx('readwrite', (s) => s.put(blob, id));
export const getClip = (id) => tx('readonly', (s) => s.get(id));
export const deleteClip = (id) => tx('readwrite', (s) => s.delete(id));

/** Ask the browser not to clear our clips when the device runs low on space. */
export async function keepStorage() {
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) { /* not supported */ }
}
