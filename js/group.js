// Group Round: several phones film one round.
//
// One phone owns the round. It keeps the scores, and it is the only one that edits and builds the video. Any other
// phone joins as a camera: it films clips and remembers who hit, which hole it thought it was on and the moment each
// clip started. The phones never need to reach each other while the round is played. Afterwards the camera's clips
// are handed to the owner's phone, and each one is put on the right hole, in the right order, by the time it was
// filmed. Everything here is plain data in and out, so it can be tested without a phone.

const enc = (s) => { const b = new TextEncoder().encode(s); let x = ''; for (const c of b) x += String.fromCharCode(c); return btoa(x).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const dec = (s) => { const x = atob(String(s).replace(/-/g, '+').replace(/_/g, '/')); return new TextDecoder().decode(Uint8Array.from(x, (c) => c.charCodeAt(0))); };
const safe = (s) => String(s == null ? '' : s).replace(/[^A-Za-z0-9]/g, '');

/** The invite a camera needs to join: which round, whose it is, and who is playing. Small enough for a code on the screen. */
export function invite(r, owner, shape = 'wide') {
  const o = { v: 1, r: r.id, o: String(owner || '').trim().slice(0, 40), n: String((r.course && r.course.name) || '').slice(0, 60), h: r.holes, s: r.start || 0, k: shape === 'tall' ? 't' : 'w', p: r.players.map((p) => [p.id, String(p.name || '').slice(0, 30), p.team || 0]) };
  if (r.teams) o.t = (r.teamDefs || []).map((t) => [String(t.name || '').slice(0, 30), t.color || '']);
  return enc(JSON.stringify(o));
}
/** Reads an invite back. It takes the code alone or a whole link with the code in it. Returns null for anything else. */
export function readInvite(text) {
  try {
    const m = /(?:#|^|\/)join\/([A-Za-z0-9_-]+)/.exec(String(text || '').trim()), raw = m ? m[1] : String(text || '').trim();
    if (!/^[A-Za-z0-9_-]{20,}$/.test(raw)) return null;
    const o = JSON.parse(dec(raw));
    if (!o || o.v !== 1 || !safe(o.r) || !Array.isArray(o.p) || !o.p.length) return null;
    const players = o.p.filter((p) => Array.isArray(p) && safe(p[0])).map((p) => ({ id: safe(p[0]), name: String(p[1] || 'Player').slice(0, 30), team: +p[2] || 0 }));
    if (!players.length) return null;
    return { rid: safe(o.r), owner: String(o.o || '').slice(0, 40), course: String(o.n || '').slice(0, 60), holes: Math.max(1, Math.min(18, +o.h || 18)), start: +o.s || 0, shape: o.k === 't' ? 'tall' : 'wide', players, teams: Array.isArray(o.t) ? o.t.map((t) => ({ name: String((t && t[0]) || 'Team').slice(0, 30), color: String((t && t[1]) || '') })) : null };
  } catch (e) { return null; }
}

/*
 * What travels with a clip. It rides in two places, because a phone may keep one and lose the other on the way:
 * the file's name, and a few spare bytes on the end of the file that a video player skips over.
 *   r round, c the clip's id on the camera, t when it started (ms), h the hole the camera was set to, p who hit, n the camera's name
 */
const MARK = 'RRCAM1';
export const clipName = (m, ext = 'mp4') => ['RoundReel', safe(m.r), safe(m.c), Math.round(+m.t || 0), Math.max(0, Math.round(+m.h || 0)), safe(m.p) || 'x', safe(m.n).slice(0, 16) || 'Camera'].join('_') + '.' + ext;
export function readName(name) {
  const m = /RoundReel_([A-Za-z0-9]+)_([A-Za-z0-9]+)_(\d+)_(\d+)_([A-Za-z0-9]+)_([A-Za-z0-9]+)/.exec(String(name || ''));
  return m ? { r: m[1], c: m[2], t: +m[3], h: +m[4], p: m[5] === 'x' ? '' : m[5], n: m[6] } : null;
}
/** The spare bytes for the end of an MP4: a 'free' box, which every player ignores, holding the note. */
export function tail(m) {
  const body = new TextEncoder().encode(MARK + JSON.stringify({ r: m.r, c: m.c, t: Math.round(+m.t || 0), h: Math.max(0, Math.round(+m.h || 0)), p: m.p || '', n: String(m.n || '').slice(0, 30) }) + MARK);
  const out = new Uint8Array(8 + body.length), size = out.length;
  out.set([(size >>> 24) & 255, (size >>> 16) & 255, (size >>> 8) & 255, size & 255, 0x66, 0x72, 0x65, 0x65]); out.set(body, 8);
  return out;
}
export const TAIL_MAX = 1024; // how much of the end of a file is read to look for the note
export function readTail(bytes) {
  try {
    let s = ''; for (const c of bytes) s += String.fromCharCode(c);
    const b = s.lastIndexOf(MARK), a = b > 0 ? s.lastIndexOf(MARK, b - 1) : -1;
    if (a < 0) return null;
    const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(s.slice(a + MARK.length, b), (c) => c.charCodeAt(0))));
    return o && safe(o.r) && safe(o.c) ? { r: safe(o.r), c: safe(o.c), t: +o.t || 0, h: Math.max(0, +o.h || 0), p: safe(o.p), n: String(o.n || 'Camera').slice(0, 30) } : null;
  } catch (e) { return null; }
}

const shot = (c) => c.h >= 0 && !c.after && !c.end && c.t > 0;
/**
 * The hole a camera's clip belongs to, from the moment it was filmed.
 *
 * The owner's own clips say when each hole was being played, and finishing a hole says it was over. A clip filmed while
 * the owner was filming a hole is on that hole. A clip filmed in a gap, such as a tee shot hit while the owner was still
 * walking off the last green, could be either side of it: there the camera's own hole counter decides, and if that is no
 * help, whichever hole was being played nearer to that moment.
 *
 * `hint` is the hole the camera was set to (0 is the first hole played). Nothing lands past the hole the owner is on.
 */
export function placeHole(r, t, hint = -1) {
  const top = Math.max(0, Math.min(r.holes - 1, r.hole || 0)); // a round ended early stops at the hole it ended on
  const clampH = (h) => Math.max(0, Math.min(top, h));
  if (!(t > 0)) return clampH(hint >= 0 ? hint : top);
  const win = {}; // each hole's first and last moment on the owner's phone
  for (const c of r.clips) if (shot(c) && c.h <= top) { const e = c.t + (c.dur || 0) * 1000, w = win[c.h] || (win[c.h] = [c.t, e]); w[0] = Math.min(w[0], c.t); w[1] = Math.max(w[1], e); }
  let lo = 0, hi = top;
  for (let h = 0; h <= top; h++) if (r.ht && r.ht[h] > 0 && t > r.ht[h]) lo = Math.max(lo, h + 1); // the hole was finished before this was filmed
  lo = clampH(lo);
  const away = (h) => (t < win[h][0] ? win[h][0] - t : t > win[h][1] ? t - win[h][1] : 0);
  const SLACK = 20000; // two phones can film the same shot a few seconds apart
  let near = -1;
  for (let h = lo; h <= top; h++) if (win[h] && away(h) <= SLACK && (near < 0 || away(h) < away(near))) near = h;
  if (near >= 0) return near;
  for (let h = lo; h <= top; h++) if (win[h] && win[h][1] < t) lo = Math.max(lo, h); // the owner was already on this hole
  for (let h = top; h >= 0; h--) if (win[h] && win[h][0] > t) hi = Math.min(hi, h); // the owner had not got past this hole yet
  hi = Math.max(lo, hi);
  if (lo === hi) return lo;
  if (hint >= lo && hint <= hi) return hint;
  // nearer in time to the end of play on the earlier hole, or to the start of play on the later one
  let best = lo, gap = Infinity;
  for (let h = lo; h <= hi; h++) if (win[h] && away(h) < gap) { gap = away(h); best = h; }
  return best;
}
/** Where in the round's list of clips a camera's clip goes: among that hole's shots, in the order they were filmed. */
export function placeIndex(r, h, t) {
  let last = -1;
  for (let i = 0; i < r.clips.length; i++) {
    const c = r.clips[i];
    if (c.h !== h || c.after || c.end) continue;
    if (t > 0 && c.t > t) return i;
    last = i;
  }
  return last < 0 ? r.clips.length : last + 1;
}
/** The cameras that have added clips to a round, with how many each. */
export function cameras(r) {
  const out = [];
  for (const c of r.clips) { if (!c.cam) continue; const x = out.find((o) => o.name === c.cam); if (x) x.n++; else out.push({ name: c.cam, n: 1 }); }
  return out;
}
