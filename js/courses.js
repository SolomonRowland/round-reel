// Golf course lookup. Course data comes from OpenGolfAPI (opengolfapi.org), an open database of
// US courses under the ODbL licence, built on OpenStreetMap. It needs no key or sign in.
import { holeNo } from './engine.js';

const API = 'https://api.opengolfapi.org/api/v1';

async function ask(path) {
  const res = await fetch(API + path, { headers: { Accept: 'application/json' } });
  if (res.status === 429) throw new Error('The course database has had too many lookups from this connection today. Try again tomorrow, or enter the holes by hand.');
  if (!res.ok) throw new Error('The course database did not answer (' + res.status + ').');
  return res.json();
}
/** "Resort/Public" and "municipal" both arrive from the database; show them the same way. */
const kind = (t) => (t ? String(t).split('/').map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' / ') : '');
const brief = (c) => ({ id: c.id, name: c.course_name || c.name || 'Course', city: c.city || '', state: c.state || '', par: c.par || 0, holes: c.holes || 0, kind: kind(c.type), miles: c.distance_mi });

/** Courses by name, or the nearest ones when `near` is { lat, lng }. */
export async function searchCourses(q, near) {
  const p = new URLSearchParams({ limit: '12' });
  if (near) { p.set('lat', near.lat.toFixed(4)); p.set('lng', near.lng.toFixed(4)); p.set('radius_mi', '25'); } else p.set('q', q.trim());
  return ((await ask('/courses/search?' + p)).courses || []).map(brief);
}

// "web" is the database's name for a yardage it took from the course's website with no tee colour given
const title = (s) => (String(s).toLowerCase() === 'web' ? 'Standard' : String(s).replace(/[-_]/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()));
/**
 * Boils the database's answer down to what the app uses: the address, the holes, and each tee that
 * has a yardage, with its rating and slope where the database has them.
 */
export function shapeCourse(d) {
  const holes = (d.holes_data || []).slice().sort((a, b) => a.number - b.number).map((h) => ({ par: h.par || 4, si: h.handicap_index || 0, yards: h.yardages || {} }));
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
export const getCourse = async (id) => shapeCourse(await ask('/courses/' + encodeURIComponent(id)));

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
