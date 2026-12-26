// The ball tracer's shape and timing. Pure maths: nothing in this file touches the page.
//
// A tracer is three points in the clip's own picture (0 to 1 across and down): where the ball is hit
// (a), a point the line passes through (m: the top of the flight for a shot in the air, the bend for
// a putt) and where the ball lands (b). With them go the moment of the hit (t0, seconds into the
// clip) and the time the ball takes to land (dur).
//
// The line is one smooth curve through the three points. How fast the ball runs along it is worked
// out from the shape. Filmed from behind the player, a ball covers most of its path up the picture
// in the first half second and then seems to hang: it is flying away from the camera, so the same
// speed looks smaller and smaller. A line that moves at an even pace looks wrong next to the real
// ball. So the timing here comes from a simple picture of a ball flying away from a camera, fitted
// to the line that was drawn.

import { trimCam } from './steady.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const hyp = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const smooth = (lo, hi, v) => { const x = clamp((v - lo) / (hi - lo), 0, 1); return x * x * (3 - 2 * x); };
const r4 = (v) => Math.round(v * 10000) / 10000;

/** The point at `t` (0 to 1) on the curve from a to b that is pulled towards c. */
export const bez = (a, c, b, t) => { const u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]; };

/**
 * The curve through a, m and b. For a shot in the air, m is exactly the highest point of the line.
 * Returns the three points, the pull point c that the drawing needs, where along the curve m sits (tm),
 * whether this is a flight with a top (air), and how far it falls for each unit it climbs (ratio).
 */
function curve(a, m, b) {
  const R = a[1] - m[1], F = b[1] - m[1]; // the climb to m and the fall from it; y runs down the picture
  const d1 = hyp(a, m), d2 = hyp(m, b), chord = d1 + d2 > 1e-9 ? clamp(d1 / (d1 + d2), 0.15, 0.85) : 0.5;
  let tm = chord, air = false, ratio = 1;
  if (R > 0.002 && F > 0.002) {
    // the nearer m is to a real top, the more it is treated as one; the hand-over is gradual so the line never jumps while a dot is dragged
    const top = Math.sqrt(R) / (Math.sqrt(R) + Math.sqrt(F)), w = smooth(0.03, 0.12, Math.min(R / F, F / R));
    tm = clamp(chord + (top - chord) * w, 0.15, 0.85); air = w >= 1; ratio = F / R;
  }
  const k = 2 * tm * (1 - tm), u = (1 - tm) * (1 - tm), v = tm * tm;
  return { a, m, b, c: [(m[0] - u * a[0] - v * b[0]) / k, (m[1] - u * a[1] - v * b[1]) / k], tm, air, ratio };
}

/**
 * Everything the drawing needs to know about a saved tracer: its curve, the camera view that fits it
 * (view) and how thin the far end of the line is drawn (far). `upright` says the clip is taller than wide.
 * Tracers drawn before Version 44 were kept as a start, a pull point and an end; they keep their line.
 */
/**
 * A putt's line: one smooth curve through the ball, three points along the roll and the place it stops. Each point
 * bends the line on its own, so a putt can break one way and then the other. Returns where each point sits along
 * the line (0 to 1, by distance), which is how `through` finds its way.
 */
function stops(pts) { const at = [0]; for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.max(1e-6, Math.sqrt(hyp(pts[i - 1], pts[i])))); return at.map((v) => v / at[at.length - 1]); }
function through(pts, at, t) {
  t = clamp(t, 0, 1); let i = 0; while (i < pts.length - 2 && t > at[i + 1]) i++;
  const p1 = pts[i], p2 = pts[i + 1], t1 = at[i], t2 = at[i + 1], u = (t - t1) / (t2 - t1);
  // the slope at each point looks at its neighbours, so the curve passes through every point without a corner
  const slope = (k) => { const lo = Math.max(0, k - 1), hi = Math.min(pts.length - 1, k + 1), dt = at[hi] - at[lo]; return [(pts[hi][0] - pts[lo][0]) / dt, (pts[hi][1] - pts[lo][1]) / dt]; };
  const m1 = slope(i), m2 = slope(i + 1), h = t2 - t1, u2 = u * u, u3 = u2 * u;
  const f = (d) => (2 * u3 - 3 * u2 + 1) * p1[d] + (u3 - 2 * u2 + u) * h * m1[d] + (-2 * u3 + 3 * u2) * p2[d] + (u3 - u2) * h * m2[d];
  return [f(0), f(1)];
}
export function shapeOf(tr, upright) {
  let sh;
  if (tr.a && tr.m && tr.b) sh = curve(tr.a, tr.m, tr.b);
  else {
    const q = tr.q || [0.5, 0.8, 0.5, 0.2, 0.5, 0.5], a = [q[0], q[1]], c = [q[2], q[3]], b = [q[4], q[5]];
    // find the point on the old curve that the new kind of curve would use as its middle, so the line stays where it was
    const den = a[1] - 2 * c[1] + b[1], top = den > 1e-9 ? (a[1] - c[1]) / den : 0.5;
    let t = top > 0.05 && top < 0.95 ? top : 0.5, m = bez(a, c, b, t);
    for (let i = 0; i < 12; i++) { t = curve(a, m, b).tm; m = bez(a, c, b, t); }
    sh = curve(a, m.map(r4), b);
  }
  if (tr.putt && tr.p && tr.q && tr.a && tr.m && tr.b) { sh.pts = [tr.a, tr.p, tr.m, tr.q, tr.b]; sh.at = stops(sh.pts); sh.air = false; sh.tm = sh.at[2]; } // a putt rolls: no top, and the line goes through all five points
  const dur = Math.max(0.2, tr.dur || 3);
  sh.view = sh.air ? view(sh.ratio, dur, camera(sh, dur, !!upright)) : null;
  const K = sh.view ? sh.view.K : ROLL_K;
  sh.far = 1 - 0.6 * (1 - 1 / (1 + K)) ** 4;
  sh.pace = pace(sh, dur, tr.sync);
  // a shot that curves late, after its top: the way down is pushed sideways by tr.k (a share of the picture's width, at its most at sh.tn)
  sh.k = sh.air && Math.abs(tr.k) > 0.0015 ? tr.k : 0; sh.tn = (2 + sh.tm) / 3;
  return sh;
}
const late = (sh, t) => { if (t <= sh.tm) return 0; const g = (x) => (x - sh.tm) * (x - sh.tm) * (1 - x); return g(t) / g(sh.tn); };
/** The point of the line at `t` (0 at the hit, 1 at the landing), in the clip's own picture. */
export function pointAt(sh, t) {
  if (sh.pts) return through(sh.pts, sh.at, t);
  const q = bez(sh.a, sh.c, sh.b, t);
  if (sh.k) q[0] += sh.k * late(sh, t);
  return q;
}

/* ---------- how the ball moves along the line ----------
 * A flight is described by two simple curves over its time in the air (0 to 1): how high the ball is
 * and how far down the hole it has gone. A chip is a plain arc at an even pace. A full shot is held
 * up by its spin and slowed by the air, so it starts faster and climbs a little later. How long the
 * ball stays up says which kind it is, and about how high it went. Both curves were fitted to
 * flights worked out from the physics of a golf ball, from a chip to a driver.
 *
 * What the picture cannot say by itself is how high the camera was: a phone on the grass and a phone at
 * eye level further back can draw the same line, but the ball leaves the first one faster. The height is
 * guessed from how people frame a golfer. When the guess is off, the user matches the ball by hand once
 * (tr.sync) and the pace of the whole flight follows.
 */
const CAM = [0.2, 1.6]; // metres: the lowest and highest a phone is taken to be
const REACH = [2.8, 3.7]; // the camera's distance behind the ball times the angle its picture spans top to bottom, sideways and upright. Framing a golfer keeps this much the same, zoomed or not.
const ROLL_K = 1.5; // a putt, or a line with no top: taken to roll away from the camera a little
const roll = (x) => 1 - (1 - x) * (1 - x); // a rolling ball slows steadily to a stop
const far = (w, x) => x + w * 0.3 * (1 - (1 - x) ** 4.4 - x);
const high = (w, x) => 4 * x * (1 - x) * (1 - 0.2 * Math.min(1, w) * (1 - x) ** 5);
// How high in the picture the ball is at time x, seen by a camera it ends up 1 + K times further from. -1 is where it was hit, 0 is level with the camera.
const lift = (v, x) => (v.a * high(v.w, x) - 1) / (1 + v.K * far(v.w, x));
const LINGER = 4; // a moment matched by hand changes the pace until this many times as long after the hit
const seen = new Map(), cams = new Map();
const keep = (map, key, value) => { if (map.size > 800) map.clear(); map.set(key, value); return value; };
/**
 * The camera view that fits a flight which falls `ratio` of what it climbs in the picture and lasts `dur` seconds,
 * filmed from `cam` metres above the ground: how strongly the ball shrinks into the distance (K), and when and
 * how high it peaks in the picture.
 */
function view(ratio, dur, cam) {
  const key = [Math.round(clamp(ratio, 0.1, 1) * 400), Math.round(clamp(dur, 0.2, 12) * 20), Math.round(Math.log(clamp(cam, 0.1, 4)) * 50)].join(':');
  let v = seen.get(key);
  if (v) return v;
  const [rk, dk, ck] = key.split(':'), want = rk / 400, T = dk / 20;
  const w = clamp((T - 1.6) / 5.2, 0, 1.2); // how much the air shapes the flight: 0 for a chip, 1 for a full shot
  const top = ((1 - 0.45 * (1 - (1 - Math.min(1, w)) ** 2.2)) * 9.81 * T * T) / 8; // how high it climbs, in metres: time in the air says so
  v = { K: 0, w, a: top / Math.exp(ck / 50), tp: 0.5, pk: 0 }; // a: the climb in camera heights
  const peak = () => { let lo = 0, hi = 0.9; for (let i = 0; i < 40; i++) { const x1 = lo + (hi - lo) / 3, x2 = hi - (hi - lo) / 3; if (lift(v, x1) < lift(v, x2)) lo = x1; else hi = x2; } v.tp = (lo + hi) / 2; v.pk = lift(v, v.tp); };
  peak();
  if (want < 0.98) { // a flight seen from the side falls as far as it climbs; from behind it falls less, the further it goes
    let lo = 0, hi = 3000;
    for (let i = 0; i < 40; i++) { v.K = (lo + hi) / 2; peak(); if ((v.pk + 1 / (1 + v.K)) / (v.pk + 1) > want) lo = v.K; else hi = v.K; }
  }
  return keep(seen, key, v);
}
const along = (sh, v, x) => {
  const y = lift(v, x);
  if (x <= v.tp) return sh.tm * (1 - Math.sqrt(clamp(1 - (y + 1) / (v.pk + 1), 0, 1)));
  return sh.tm + (1 - sh.tm) * Math.sqrt(clamp((v.pk - y) / (v.pk + 1 / (1 + v.K)), 0, 1));
};
/**
 * How high the camera was, in metres, read from the picture. On a long shot the landing is close to eye level, so how
 * far below it the ball starts shows the camera's height, once the size of a golfer in the picture is assumed.
 */
function camera(sh, dur, upright) {
  const drop = sh.a[1] - sh.b[1], key = [Math.round(sh.ratio * 400), Math.round(dur * 20), Math.round(drop * 200), upright ? 1 : 0].join(':');
  let cam = cams.get(key);
  if (cam) return cam;
  cam = 1.3;
  for (let i = 0; i < 4 && drop > 0.02; i++) cam = clamp((REACH[upright ? 1 : 0] * drop) / Math.max(0.2, 1 - 1 / (1 + view(sh.ratio, dur, cam).K)), CAM[0], CAM[1]);
  return keep(cams, key, cam);
}
/** Where along the curve (0 to 1) the ball is when `x` of its time in the air has passed. */
function paramAt(sh, x) {
  x = clamp(x, 0, 1);
  if (!sh.view) { const g = roll(x); return (g * (1 + ROLL_K)) / (1 + ROLL_K * g); }
  return along(sh, sh.view, x);
}
/** How much of the shot's distance the ball has covered at `x` of its time: used to count the yards up. */
export const carried = (sh, x) => (sh.view ? far(sh.view.w, clamp(x, 0, 1)) : roll(clamp(x, 0, 1)));

/**
 * Where the tracer is at `time` seconds into its clip.
 * t is how far along the curve the line has got (0 before the hit, 1 once landed), x is how much of the
 * flight has passed, and since is the time since landing (below 0 while it is still in the air).
 * Moments the user matched by hand (tr.sync: [seconds after the hit, place on the curve]) are passed through exactly:
 * `sh` must come from shapeOf(tr), which works them into the pace.
 */
export function traceAt(tr, sh, time) {
  const dur = Math.max(0.2, tr.dur || 3), x = (time - tr.t0) / dur;
  if (!(x > 0)) return { t: 0, x: 0, since: -1 };
  if (x >= 1) return { t: 1, x: 1, since: time - tr.t0 - dur };
  return { t: paramAt(sh, sh.pace ? bend(sh.pace, x) : x), x, since: -1 };
}
/**
 * The matched moments as a smooth change of pace. Each one says: at this share of the flight's time, the ball is where
 * the worked-out flight would have it at that other share. Between them the pace changes gradually, never backwards.
 */
function pace(sh, dur, sync) {
  if (!sync || !sync.length) return null;
  const xs = [0], ys = [0];
  for (const [sec, at] of sync) {
    const x = sec / dur;
    if (!(x > xs[xs.length - 1] + 0.004) || x > 0.996 || !(at > 0.002) || at > 0.998) continue;
    let lo = 0, hi = 1; // when the worked-out flight reaches this place
    for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (paramAt(sh, mid) < at) lo = mid; else hi = mid; }
    const y = (lo + hi) / 2;
    if (y > ys[ys.length - 1] + 0.002 && y < 0.998) { xs.push(x); ys.push(y); }
  }
  if (xs.length < 2) return null;
  const out = xs[xs.length - 1] * LINGER; // a match changes the pace around its own moment; well after it the flight is as it was worked out
  if (out < 0.97 && out > ys[ys.length - 1] + 0.03) { xs.push(out); ys.push(out); }
  xs.push(1); ys.push(1);
  const n = xs.length, h = [], d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) { h.push(xs[i + 1] - xs[i]); d.push((ys[i + 1] - ys[i]) / h[i]); }
  for (let i = 1; i < n - 1; i++) { const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]); }
  const end = (h0, h1, d0, d1) => { const v = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1); return v <= 0 ? 0 : Math.min(v, 3 * d0); };
  m[0] = end(h[0], h[1], d[0], d[1]); m[n - 1] = end(h[n - 2], h[n - 3], d[n - 2], d[n - 3]);
  return { xs, ys, m };
}
function bend(p, x) {
  let i = 0;
  while (i < p.xs.length - 2 && x > p.xs[i + 1]) i++;
  const h = p.xs[i + 1] - p.xs[i], u = (x - p.xs[i]) / h, u2 = u * u, u3 = u2 * u;
  return clamp((2 * u3 - 3 * u2 + 1) * p.ys[i] + (u3 - 2 * u2 + u) * h * p.m[i] + (-2 * u3 + 3 * u2) * p.ys[i + 1] + (u3 - u2) * h * p.m[i + 1], 0, 1);
}
/** The matched moments with one more: the ball is at `at` on the curve `sec` seconds after the hit. Older matches that disagree with it are dropped. */
export function withSync(sync, sec, at) {
  const keep = (sync || []).filter(([s, t]) => Math.abs(s - sec) > 0.12 && (s < sec ? t < at - 0.01 : t > at + 0.01));
  return [...keep, [Math.round(sec * 1000) / 1000, r4(at)]].sort((p, q) => p[0] - q[0]);
}

/* ---------- starting values ---------- */
/**
 * Where the middle dot starts once the hit and the landing are marked. A shot filmed from behind lands
 * higher in the picture than it starts, and climbs to about twice that. A putt starts as a straight line.
 * `aspect` is the clip's width over its height.
 */
export function topFor(a, b, rolls, aspect = 16 / 9) {
  const mid = [r4((a[0] + b[0]) / 2), r4((a[1] + b[1]) / 2)];
  if (rolls) return mid;
  const up = a[1] - b[1], low = Math.min(a[1], b[1]);
  let y = Math.abs(up) > 0.06 ? low - 0.8 * Math.abs(up) : low - Math.max(0.12, 0.3 * Math.abs(b[0] - a[0]) * aspect);
  if (y < 0.04) { if (low < 0.1) return mid; y = 0.04; } // no room above: the ball left the top of the picture, so the line just runs out
  const R = Math.sqrt(a[1] - y), F = Math.sqrt(b[1] - y);
  return [r4(a[0] + ((b[0] - a[0]) * R) / (R + F)), r4(y)];
}
/** A first guess at how long a shot with this club stays in the air, in seconds. */
export function airTime(club) {
  const t = { driver: 5.6, '3w': 5.5, '5w': 5.4, '7w': 5.3, hy: 5.2, '3i': 5.1, '4i': 5.1, '5i': 5, '6i': 5, '7i': 4.9, '8i': 4.8, '9i': 4.7, pw: 4.5, gw: 4.2, sw: 3.8, lw: 3.6, putter: 3 };
  return t[club] || 4.8;
}
/** A tracer ready to be saved: rounded, and without anything left over from editing. */
export function tidy(d) {
  const tr = { a: d.a.map(r4), m: d.m.map(r4), b: d.b.map(r4), t0: Math.max(0, Math.round(d.t0 * 1000) / 1000), dur: clamp(Math.round(d.dur * 100) / 100, 0.2, 20) };
  if (d.sync && d.sync.length) tr.sync = d.sync.filter((s) => s[0] > 0 && s[0] < tr.dur);
  if (tr.sync && !tr.sync.length) delete tr.sync;
  if (d.yd > 0) { tr.yd = Math.min(999, Math.round(d.yd)); if (d.ft) tr.ft = true; }
  if (!d.putt && Math.abs(d.k) > 0.0015) tr.k = clamp(r4(d.k), -0.5, 0.5);
  if (d.ap > 0) tr.ap = Math.min(999, Math.round(d.ap));
  if (d.putt) { tr.putt = true; if (d.p && d.q) { tr.p = d.p.map(r4); tr.q = d.q.map(r4); } } // a putt: the line goes as soon as the ball has dropped or stopped
  if (d.cv === 2) tr.cv = 2; // the camera was watched picture by picture
  const cam = trimCam(d.cam, tr.t0, tr.dur); if (cam) tr.cam = cam; // how the camera moved, so the line stays on the course
  return tr;
}

/* ---------- finding the hit by its sound ---------- */
/**
 * The moment of the loudest sudden sound in `pcm` (one channel at `rate` samples a second), in seconds:
 * a club on a ball is a sharp crack, far louder than the moment before it. Returns -1 when nothing stands out.
 */
export function hitMoment(pcm, rate) {
  const hop = Math.max(1, Math.round(rate * 0.004)), n = Math.floor(pcm.length / hop);
  if (n < 60) return -1;
  const e = new Float32Array(n); // how much sharp, high sound there is in each 4 thousandths of a second
  for (let k = 0; k < n; k++) { let s = 0; for (let i = k * hop + 1, end = (k + 1) * hop; i < end; i++) { const d = pcm[i] - pcm[i - 1]; s += d * d; } e[k] = s; }
  let best = 0;
  for (let k = 1; k < n; k++) if (e[k] > e[best]) best = k;
  const usual = Float32Array.from(e).sort()[n >> 1];
  let before = 0, cnt = 0;
  for (let k = Math.max(0, best - 40); k < best - 6; k++) { before += e[k]; cnt++; }
  before = cnt ? before / cnt : 0;
  if (!(e[best] > 1e-7) || e[best] < 12 * usual || e[best] < 6 * before) return -1;
  let k = best;
  while (k > 0 && e[k - 1] > e[best] * 0.08) k--; // back to where the sound starts
  return (k * hop) / rate;
}
