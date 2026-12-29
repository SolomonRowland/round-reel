// Saved data. Rounds, scores and looks are small and live in localStorage.
// Video clips are large and live in IndexedDB, on this device only.

const KEY = 'round-reel-v1';

/**
 * Saved data that cannot be used as it stands is put right before the app sees it: a round with no players or no list of
 * clips is left out, and lists that are not lists start again empty. Returns the data and whether anything was left out.
 */
export function mend(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return [null, v != null];
  let changed = false;
  const list = (k, ok) => { if (v[k] == null) return; const was = Array.isArray(v[k]) ? v[k] : null, now = (was || []).filter(ok); if (!was || now.length !== was.length) changed = true; v[k] = now; };
  const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  list('rounds', (r) => obj(r) && !!r.id && Array.isArray(r.players) && r.players.every(obj) && Array.isArray(r.clips) && r.clips.every(obj));
  list('templates', (t) => obj(t) && !!t.id && obj(t.look));
  if (v.draft != null && !(obj(v.draft) && Array.isArray(v.draft.players))) { v.draft = null; changed = true; }
  if (v.account != null && !obj(v.account)) { v.account = null; changed = true; }
  return [v, changed];
}
export const ASIDE = KEY + '-aside'; // a copy of saved data the app could not use, kept so nothing is thrown away
export function loadState() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { return null; }
  if (!raw) return null;
  let parsed = null, bad = false;
  try { parsed = JSON.parse(raw); } catch (e) { bad = true; }
  const [state, changed] = bad ? [null, true] : mend(parsed);
  if (changed) { try { localStorage.setItem(ASIDE, raw); } catch (e) { /* no room for the copy */ } if (state) state.mended = Date.now(); }
  return state;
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
/*
 * A recording is written to storage a second at a time while it is filmed, so a long take never sits in the phone's memory.
 * Those pieces stay where they are: the clip itself is a small note that says which pieces it is made of, and reading the
 * clip joins them. The joined clip is still on disk, not in memory. A clip added from a file is stored whole, as before.
 */
const partRange = (rid) => IDBKeyRange.bound(rid + ':', rid + ':\uffff');
export const putPart = (rid, n, blob) => tx('readwrite', (s) => s.put(blob, rid + ':' + String(n).padStart(6, '0')));
export const getParts = (rid) => tx('readonly', (s) => s.getAll(partRange(rid)));
export const countParts = (rid) => tx('readonly', (s) => s.count(partRange(rid)));
export const deleteParts = (rid) => tx('readwrite', (s) => s.delete(partRange(rid)));
const isNote = (v) => !!v && typeof v === 'object' && !(v instanceof Blob) && typeof v.parts === 'string';
export async function getClip(id) {
  const v = await tx('readonly', (s) => s.get(id));
  if (!isNote(v)) return v;
  const parts = await getParts(v.parts);
  return parts.length ? new Blob(parts, { type: v.type || 'video/mp4' }) : undefined;
}
export async function deleteClip(id) {
  const v = await tx('readonly', (s) => s.get(id)).catch(() => null);
  if (isNote(v)) await deleteParts(v.parts).catch(() => {});
  if (!String(id).startsWith('steady-')) await tx('readwrite', (s) => s.delete('steady-' + id)).catch(() => {}); // the clip's steadying notes go with it
  return tx('readwrite', (s) => s.delete(id));
}
/** Pieces of recordings that never became a clip, because the app was closed or the phone ran out of room mid take. They are cleared away. */
export async function sweepParts() {
  const keys = await tx('readonly', (s) => s.getAllKeys()), d = await db();
  const used = new Set(); await Promise.all(keys.filter((k) => !/^rec-[^:]+:\d+$/.test(k)).map((k) => new Promise((ok) => { const q = d.transaction('clips', 'readonly').objectStore('clips').get(k); q.onsuccess = () => { if (isNote(q.result)) used.add(q.result.parts); ok(); }; q.onerror = () => ok(); })));
  const stray = new Set(keys.filter((k) => /^rec-[^:]+:\d+$/.test(k)).map((k) => k.split(':')[0]).filter((rid) => !used.has(rid)));
  for (const rid of stray) await deleteParts(rid).catch(() => {});
  return stray.size;
}

/** Ask the browser not to clear our clips when the device runs low on space. */
export async function keepStorage() {
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) { /* not supported */ }
}
