// Golf course lookup. Course data comes from OpenGolfAPI (opengolfapi.org), an open database of
// US courses under the ODbL licence, built on OpenStreetMap. It needs no key or sign in.
import { holeNo } from './engine.js';

const API = 'https://api.opengolfapi.org/api/v1';

const SLOW = 'The course database is slow or not answering right now. Try again in a little while, or enter the holes by hand.';
async function ask(path) {
  // The database is a free service and has slow spells. Nothing waits on it for more than twelve seconds.
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 12000);
  let res;
  const go = () => fetch(API + path, { headers: { Accept: 'application/json' }, signal: stop.signal });
  try {
    // a dropped connection or a busy moment on their side gets one more try before anything is said about it
    try { res = await go(); if (res.status >= 500) throw new Error('busy'); }
    catch (e) { if (stop.signal.aborted || (typeof navigator !== 'undefined' && navigator.onLine === false)) throw e; await new Promise((ok) => setTimeout(ok, 700)); res = await go(); }
  }
  catch (e) { if (typeof navigator !== 'undefined' && navigator.onLine === false) throw e; throw new Error(SLOW); }
  finally { clearTimeout(timer); }
  if (res.status >= 500) throw new Error(SLOW);
  if (res.status === 404) throw new Error('That course is no longer in the course database. Search for it again, or enter the holes by hand.');
  if (res.status === 429) throw new Error('The course database has had too many lookups from this connection today. Try again tomorrow, or enter the holes by hand.');
  if (!res.ok) throw new Error('The course database did not answer (' + res.status + ').');
  return res.json();
}
/** "Resort/Public" and "municipal" both arrive from the database; show them the same way. */
const kind = (t) => (t ? String(t).split('/').map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' / ') : '');
// the database writes "Tpc" and "Pga"; put the well known initials back in capitals
const proper = (n) => String(n).replace(/\b(tpc|pga|lpga|usga|afb|cc|gc|rv|ii|iii|iv)\b/gi, (m) => m.toUpperCase()).replace(/\s+/g, ' ').trim();
const brief = (c) => ({ id: c.id, name: proper(c.course_name || c.name || 'Course'), city: c.city || (c.country_iso && c.country_iso !== 'US' && !c.state ? c.country_iso : ''), state: c.state || '', // the database now reaches past the United States: a course abroad with no town shows its country there
  par: c.par || 0, holes: c.holes || 0, kind: kind(c.type), miles: c.distance_mi, abroad: !!(c.country_iso && c.country_iso !== 'US') });

const STATES = { alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO', connecticut: 'CT', delaware: 'DE', florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA', kansas: 'KS', kentucky: 'KY', louisiana: 'LA', maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN', mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV', ohio: 'OH', oklahoma: 'OK', oregon: 'OR', pennsylvania: 'PA', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT', virginia: 'VA', washington: 'WA', wisconsin: 'WI', wyoming: 'WY' };
const CODES = new Set([...Object.values(STATES), 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'RI', 'SC', 'SD', 'WV', 'DC']);
const COMMON = new Set(['golf', 'course', 'courses', 'club', 'country', 'links', 'gc', 'cc', 'g', 'c', 'the', 'at', 'of', 'and', 'in', 'resort']); // words nearly every course has, which say nothing about which one is meant
const words = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean);
const lookup = async (q) => ((await ask('/courses/search?' + new URLSearchParams({ limit: '25', q }))).courses || []).map(brief);

/**
 * What a typed search means: the words that single out a course, and a state if one was named.
 * "Edgebrook golf course, Sandwich IL" is the words edgebrook and sandwich, in Illinois.
 */
export function readSearch(q) {
  let ws = words(q), state = '';
  const last = ws[ws.length - 1];
  if (ws.length > 1 && CODES.has(last.toUpperCase()) && /\b[A-Za-z]{2}\s*$/.test(q)) { state = last.toUpperCase(); ws = ws.slice(0, -1); }
  else if (ws.length > 1 && STATES[last]) { state = STATES[last]; ws = ws.slice(0, -1); }
  const key = ws.filter((w) => !COMMON.has(w));
  return { key: key.length ? key : ws, state };
}
/** How well a course fits the search: every word found in its name scores most, in its town a little less. */
export function fits(c, want) {
  const name = words(c.name).map((w) => (w === 'saint' ? 'st' : w === 'mount' ? 'mt' : w)), town = words(c.city);
  let n = 0;
  for (const w0 of want.key) { const w = w0 === 'saint' ? 'st' : w0 === 'mount' ? 'mt' : w0; if (name.some((x) => x.startsWith(w))) n += 2; else if (town.some((x) => x.startsWith(w))) n += 1.5; else if (name.join('').includes(w)) n += 1; }
  if (want.state) n += c.state === want.state ? 1 : -1;
  return n - (c.abroad ? 0.75 : c.city || c.state ? 0 : 0.5); // a course with no town is hard to tell apart, so it goes last, and so does one in another country
}
/**
 * Courses by name, or the nearest ones when `near` is { lat, lng }.
 * The database only finds a name that holds exactly what was typed, so "Edgebrook Sandwich" finds nothing.
 * When the words as typed find little, the search is tried again in simpler forms and the answers are put in order here.
 */
export async function searchCourses(q, near) {
  if (near) return ((await ask('/courses/search?' + new URLSearchParams({ limit: '12', lat: near.lat.toFixed(4), lng: near.lng.toFixed(4), radius_mi: '25' }))).courses || []).map(brief);
  const want = readSearch(q), typed = q.trim().replace(/\s+/g, ' '), tries = [typed];
  const add = (t) => { if (t && t.length > 1 && !tries.some((x) => x.toLowerCase() === t.toLowerCase())) tries.push(t); };
  add(want.key.join(' '));
  if (want.key.includes('st')) add(want.key.map((w) => (w === 'st' ? 'saint' : w)).join(' ')); else if (want.key.includes('saint')) add(want.key.map((w) => (w === 'saint' ? 'st' : w)).join(' '));
  [...want.key].sort((x, y) => y.length - x.length).slice(0, 2).forEach((w) => { if (w.length > 2) add(w); }); // then its most telling words, one at a time
  const found = new Map(); let failed = null, answered = false;
  for (const t of tries.slice(0, 4)) { // never more than four lookups for one search: the database allows a few hundred a day
    try { for (const c of await lookup(t)) if (!found.has(c.id)) found.set(c.id, c); answered = true; } catch (e) { failed = e; break; }
    if ([...found.values()].filter((c) => fits(c, want) >= want.key.length * 1.5 + (want.state ? 1 : 0)).length >= 3) break; // enough good answers already
  }
  if (!answered && failed) throw failed;
  const best = Math.max(0, ...[...found.values()].map((c) => fits(c, want)));
  const same = (c) => (words(c.name).join(' ') === words(typed).join(' ') ? 1 : 0); // the name exactly as typed goes first among equals
  return [...found.values()].map((c) => [fits(c, want) + same(c) * 0.25, c]).filter(([n]) => n > 0 && n >= best - 2.5).sort((x, y) => y[0] - x[0] || x[1].name.localeCompare(y[1].name)).slice(0, 12).map(([, c]) => c);
}

// "web" is the database's name for a yardage it took from the course's website with no tee colour given
const title = (s) => (String(s).toLowerCase() === 'web' ? 'Standard' : String(s).replace(/[-_]/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()));
/**
 * Boils the database's answer down to what the app uses: the address, the holes, and each tee that
 * has a yardage, with its rating and slope where the database has them.
 */
export function shapeCourse(d) {
  // Some scorecards arrive with a hole listed twice, or with a 19th and 20th. One of each hole from 1 to 18 is kept: the one with the most tee distances.
  const byNo = new Map();
  for (const h of d.holes_data || []) { const n = Math.round(+h.number); if (!(n >= 1 && n <= 18)) continue; const have = byNo.get(n), size = (x) => Object.keys((x && x.yardages) || {}).length; if (!have || size(h) > size(have)) byNo.set(n, h); }
  const holes = [...byNo.values()].sort((a, b) => a.number - b.number).map((h) => ({ par: h.par || 4, si: h.handicap_index || 0, yards: h.yardages || {} }));
  const rated = {}; // tee colour -> { men: { rating, slope }, women: { ... } }
  for (const t of d.tees || []) {
    const key = String(t.tee_key || t.tee_color || t.tee_name || '').replace(/-(male|female)$/i, '').toLowerCase();
    if (!key || !(t.course_rating || t.slope)) continue;
    (rated[key] = rated[key] || {})[/female/i.test(t.gender || t.tee_key || '') ? 'women' : 'men'] = { rating: t.course_rating || 0, slope: t.slope || 0 };
  }
  const keys = [...new Set(holes.flatMap((h) => Object.keys(h.yards)))];
  const seen = new Map(); // the database sometimes lists one set of tees twice under two names; keep the one that has a rating
  for (const key of keys.sort((a, b) => !!rated[b.toLowerCase()] - !!rated[a.toLowerCase()])) {
    const sig = holes.map((h) => h.yards[key] || 0).join(','); if (!seen.has(sig)) seen.set(sig, key);
  }
  const tees = [...seen.values()].map((key) => ({ key, name: title(key), yards: holes.reduce((a, h) => a + (h.yards[key] || 0), 0), ...(rated[key.toLowerCase()] || {}) }))
    .filter((t) => t.yards > 0).sort((a, b) => b.yards - a.yards);
  return { ...brief(d), address: d.address || '', phone: d.phone || '', holes, tees };
}
// A scorecard that was fetched once is kept on the phone, so a course you have used comes back at once and works with no signal.
const KEPT = 'round-reel-courses';
const kept = () => { try { return JSON.parse(localStorage.getItem(KEPT)) || []; } catch (e) { return []; } };
export const getCourse = async (id) => {
  const have = kept().find((x) => String(x.id) === String(id));
  if (have && have.c && have.c.holes && have.c.holes.length) return have.c;
  const c = shapeCourse(await ask('/courses/' + encodeURIComponent(id)));
  try { if (c.holes.length) localStorage.setItem(KEPT, JSON.stringify([{ id, c }, ...kept().filter((x) => String(x.id) !== String(id))].slice(0, 8))); } catch (e) { /* no room: it is fetched again next time */ }
  return c;
};

/**
 * Fills a round's pars, yardages and hole handicaps from a course and one of its tees, in the order
 * the round plays them: a round that starts on the 9th gets the 9th hole's numbers first. With
 * `yardsOnly` only the distances change, which is what switching tees does, so a par or hole
 * handicap that was corrected by hand stays corrected.
 */
export function applyCourse(r, c, teeKey, yardsOnly) {
  const tee = c.tees.find((t) => t.key === teeKey) || c.tees[0] || null;
  r.course = { id: c.id, name: c.name, city: c.city, state: c.state, address: c.address || '', tee: tee ? tee.name : '', teeKey: tee ? tee.key : '', count: c.holes.length, card: { holes: c.holes.slice(0, 18), tees: c.tees } };
  if (!yardsOnly) { r.pars = Array(18).fill(4); r.si = {}; }
  r.yards = {};
  for (let i = 0; i < 18; i++) {
    const h = c.holes[holeNo(r, i) - 1]; if (!h) continue;
    if (tee && h.yards[tee.key]) r.yards[i] = h.yards[tee.key];
    if (!yardsOnly) { r.pars[i] = h.par; if (h.si) r.si[i] = h.si; }
  }
  return r;
}

/** How many holes of a round no longer match the course's own scorecard, because someone corrected them. */
export function courseEdits(r) {
  const card = r.course && r.course.card; if (!card) return 0;
  let n = 0;
  for (let i = 0; i < r.holes; i++) {
    const c = card.holes[holeNo(r, i) - 1]; if (!c) continue;
    if (r.pars[i] !== c.par || (r.yards[i] || 0) !== (c.yards[r.course.teeKey] || 0) || ((r.si || {})[i] || 0) !== (c.si || 0)) n++;
  }
  return n;
}
