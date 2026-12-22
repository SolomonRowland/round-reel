// Golf course lookup. Course data comes from OpenGolfAPI (opengolfapi.org), an open database of
// US courses under the ODbL licence, built on OpenStreetMap. It needs no key or sign in.
const API = 'https://api.opengolfapi.org/api/v1';

async function ask(path) {
  const res = await fetch(API + path, { headers: { Accept: 'application/json' } });
  if (res.status === 429) throw new Error('The course database has had too many lookups from this connection today. Try again tomorrow, or enter the holes by hand.');
  if (!res.ok) throw new Error('The course database did not answer (' + res.status + ').');
  return res.json();
}
const brief = (c) => ({ id: c.id, name: c.course_name || c.name || 'Course', city: c.city || '', state: c.state || '', par: c.par || 0, holes: c.holes || 0, miles: c.distance_mi });

/** Courses by name, or the nearest ones when `near` is { lat, lng }. */
export async function searchCourses(q, near) {
  const p = new URLSearchParams({ limit: '12' });
  if (near) { p.set('lat', near.lat.toFixed(4)); p.set('lng', near.lng.toFixed(4)); p.set('radius_mi', '25'); } else p.set('q', q.trim());
  return ((await ask('/courses/search?' + p)).courses || []).map(brief);
}

const title = (s) => String(s).replace(/[-_]/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
/** Boils the database's answer down to what the app uses: the holes, and the tees that have a yardage on them. */
export function shapeCourse(d) {
  const holes = (d.holes_data || []).slice().sort((a, b) => a.number - b.number).map((h) => ({ par: h.par || 4, si: h.handicap_index || 0, yards: h.yardages || {} }));
  const keys = [...new Set(holes.flatMap((h) => Object.keys(h.yards)))];
  const tees = keys.map((key) => ({ key, name: title(key), yards: holes.reduce((a, h) => a + (h.yards[key] || 0), 0) })).filter((t) => t.yards > 0).sort((a, b) => b.yards - a.yards);
  return { ...brief(d), holes, tees };
}
export const getCourse = async (id) => shapeCourse(await ask('/courses/' + encodeURIComponent(id)));

/** Fills a round's pars, yardages and hole handicaps from a course and one of its tees. A 9 hole round takes the first nine. */
export function applyCourse(r, c, teeKey) {
  const tee = c.tees.find((t) => t.key === teeKey) || c.tees[0] || null;
  r.pars = Array.from({ length: 18 }, (_, h) => (c.holes[h] ? c.holes[h].par : 4));
  r.yards = {}; r.si = {};
  c.holes.slice(0, 18).forEach((h, i) => { if (tee && h.yards[tee.key]) r.yards[i] = h.yards[tee.key]; if (h.si) r.si[i] = h.si; });
  r.course = { id: c.id, name: c.name, city: c.city, state: c.state, tee: tee ? tee.name : '', teeKey: tee ? tee.key : '', count: c.holes.length };
  return r;
}
