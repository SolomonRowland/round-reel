// The ball tracer's maths: the line through three marks, and how fast the ball runs along it.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../js/tracer.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || 'value'}: ${a} is not within ${tol} of ${b}`);
const SHOT = { a: [0.47, 0.9], m: [0.52, 0.12], b: [0.56, 0.5], t0: 2, dur: 5 }; // a full shot filmed from behind the player

test('the line passes through all three marks, and the middle one is its highest point', () => {
  const sh = T.shapeOf(SHOT);
  assert.ok(sh.air, 'a line that climbs and comes back down is a flight');
  assert.deepEqual(T.bez(sh.a, sh.c, sh.b, 0), SHOT.a); assert.deepEqual(T.bez(sh.a, sh.c, sh.b, 1), SHOT.b);
  const top = T.bez(sh.a, sh.c, sh.b, sh.tm); near(top[0], SHOT.m[0], 1e-9, 'top x'); near(top[1], SHOT.m[1], 1e-9, 'top y');
  for (let i = 0; i <= 200; i++) assert.ok(T.bez(sh.a, sh.c, sh.b, i / 200)[1] >= SHOT.m[1] - 1e-9, 'nothing on the line is higher than the top mark');
});

test('a middle mark that is not a top still sits on the line: a putt that bends', () => {
  const putt = { a: [0.3, 0.8], m: [0.52, 0.66], b: [0.7, 0.6], t0: 1, dur: 3 }, sh = T.shapeOf(putt);
  assert.equal(sh.air, false); assert.equal(sh.view, null);
  const mid = T.bez(sh.a, sh.c, sh.b, sh.tm); near(mid[0], 0.52, 1e-9); near(mid[1], 0.66, 1e-9);
  // a rolling ball starts quickly and slows to a stop
  const at = (sec) => T.traceAt(putt, sh, 1 + sec).t;
  assert.ok(at(0.75) > 0.45 && at(0.75) < 0.75, 'a quarter of the time covers about half the roll: ' + at(0.75)); assert.ok(at(1.5) - at(0.75) > at(3 - 0.01) - at(2.25), 'and it is slower at the end');
});

test('the ball never goes backwards, starts at the hit and stops on the landing', () => {
  for (const dur of [0.4, 1.1, 3, 5, 7.6, 12]) for (const m of [[0.52, 0.12], [0.5, 0.45], [0.7, 0.3]]) for (const up of [false, true]) {
    const tr = { ...SHOT, m, dur }, sh = T.shapeOf(tr, up);
    assert.deepEqual(T.traceAt(tr, sh, 1.99), { t: 0, x: 0, since: -1 }, 'nothing before the hit');
    let last = 0;
    for (let i = 1; i < 400; i++) { const at = T.traceAt(tr, sh, 2 + (dur * i) / 400); assert.ok(at.t >= last - 1e-9 && at.t <= 1, `in order at ${i} for ${dur}s: ${at.t} after ${last}`); assert.equal(at.since, -1); last = at.t; }
    assert.ok(last > 0.97, 'it has all but arrived just before the landing: ' + last);
    const down = T.traceAt(tr, sh, 2 + dur + 0.5); assert.equal(down.t, 1); near(down.since, 0.5, 1e-9);
  }
});

test('filmed from behind, the ball leaves fast and then hangs: most of the climb is over in the first fifth of the flight', () => {
  const sh = T.shapeOf(SHOT), y = (sec) => T.bez(sh.a, sh.c, sh.b, T.traceAt(SHOT, sh, 2 + sec).t)[1], climb = SHOT.a[1] - SHOT.m[1];
  assert.ok((SHOT.a[1] - y(1)) / climb > 0.7, 'after one second of five it has climbed ' + (SHOT.a[1] - y(1)) / climb);
  assert.ok(sh.view.tp < 0.45, 'and it tops out in the picture before half its time is gone: ' + sh.view.tp);
  near(y(sh.view.tp * 5), SHOT.m[1], 0.002, 'it is at the top mark at that moment');
  // a line that falls as far as it climbs is a flight seen from the side: the same pace out and back
  const side = { a: [0.1, 0.8], m: [0.5, 0.2], b: [0.9, 0.8], t0: 0, dur: 4 }, ss = T.shapeOf(side);
  near(T.traceAt(side, ss, 2).t, 0.5, 0.03, 'half way at half time');
});

// A golf ball's flight worked out from physics (drag and lift), seen through a camera behind the player.
function flight(v0, launch, rpm) {
  const g = 9.81, r = 0.02135, k = (0.5 * 1.225 * Math.PI * r * r) / 0.0459, dt = 0.001, out = [];
  let vy = v0 * Math.sin((launch * Math.PI) / 180), vz = v0 * Math.cos((launch * Math.PI) / 180), y = 0, z = 0, t = 0, w = (rpm * 2 * Math.PI) / 60;
  while (y >= 0) {
    if (Math.round(t / dt) % 20 === 0) out.push({ t, y, z });
    const v = Math.hypot(vy, vz), S = (r * w) / v, Cl = 0.54 * S ** 0.4, Cd = 0.24 + 0.18 * S;
    const ay = -g - k * Cd * v * vy + k * Cl * v * vz, az = -k * Cd * v * vz - k * Cl * v * vy;
    vy += ay * dt; vz += az * dt; y += vy * dt; z += vz * dt; t += dt; w *= 1 - 0.04 * dt;
  }
  out.push({ t, y: 0, z });
  return out;
}
const camera = (back, high, side, fov, aspect, pitch) => (p) => {
  const pt = (pitch * Math.PI) / 180, Y = p.y - high, Z = p.z + back, Y2 = Y * Math.cos(pt) - Z * Math.sin(pt), Z2 = Y * Math.sin(pt) + Z * Math.cos(pt), f = 0.5 / Math.tan((fov * Math.PI) / 360);
  return [0.5 + ((-side / Z2) * f) / aspect, 0.5 - (Y2 / Z2) * f];
};
/** How far the tracer's ball is from the real one over the flight, as shares of the picture's height: [average, worst]. */
function miss(path, see, aspect, sync) {
  const scr = path.map(see), dur = path[path.length - 1].t;
  let top = 0; scr.forEach((q, i) => { if (q[1] < scr[top][1]) top = i; });
  const tr = { a: scr[0], m: scr[top], b: scr[scr.length - 1], t0: 0, dur };
  if (sync) { // one hand match a second into the flight: the dot is put on the place of the line nearest the real ball
    const sh = T.shapeOf(tr, aspect < 1), i = path.findIndex((p) => p.t >= 1); let best = 0, bd = 9;
    for (let n = 1; n < sh.tm * 1000; n++) { const q = T.bez(sh.a, sh.c, sh.b, n / 1000), d = Math.hypot((q[0] - scr[i][0]) * aspect, q[1] - scr[i][1]); if (d < bd) { bd = d; best = n / 1000; } }
    tr.sync = T.withSync(null, path[i].t, best);
  }
  const sh = T.shapeOf(tr, aspect < 1); let sum = 0, worst = 0;
  path.forEach((p, i) => { const q = T.bez(sh.a, sh.c, sh.b, T.traceAt(tr, sh, p.t).t), d = Math.hypot((q[0] - scr[i][0]) * aspect, q[1] - scr[i][1]); sum += d; worst = Math.max(worst, d); });
  return [sum / path.length, worst];
}

test('the tracer keeps up with a real ball: shots worked out from physics, seen from where golfers film', () => {
  const shots = { 'a 7 iron': flight(42, 19, 6000), 'a driver': flight(62, 12, 3200), 'a pitch': flight(22, 32, 6000), 'a chip': flight(11, 28, 3000) };
  const views = { 'behind, phone sideways': [camera(4, 1.3, 0.5, 41, 16 / 9, 0), 16 / 9], 'behind, phone upright': [camera(3, 1.3, 0.5, 69, 9 / 16, 6), 9 / 16], 'low, propped on the bag': [camera(4, 0.5, 0.4, 41, 16 / 9, 8), 16 / 9] };
  for (const [vn, [see, aspect]] of Object.entries(views)) for (const [sn, path] of Object.entries(shots)) {
    const [mean, worst] = miss(path, see, aspect);
    assert.ok(mean < 0.02 && worst < 0.06, `${sn}, ${vn}: on average ${(100 * mean).toFixed(1)}% of the picture's height away, at worst ${(100 * worst).toFixed(1)}%`);
  }
});

test('when the camera is not where the app guessed, matching the ball once pulls the whole flight in', () => {
  const path = flight(53.6, 16.3, 7000), see = camera(8, 1.5, 1, 41, 16 / 9, 2); // filmed from well back, so the golfer is small in the picture
  const [before, worstBefore] = miss(path, see, 16 / 9), [after, worstAfter] = miss(path, see, 16 / 9, true);
  assert.ok(after < before * 0.8 && worstAfter < worstBefore * 0.6, `average ${(100 * before).toFixed(1)}% then ${(100 * after).toFixed(1)}%, worst ${(100 * worstBefore).toFixed(1)}% then ${(100 * worstAfter).toFixed(1)}%`);
});

test('a moment matched by hand is passed through exactly, and the pace stays smooth around it', () => {
  const tr = { ...SHOT, sync: [[1.2, 0.3]] }, sh = T.shapeOf(tr), plain = T.shapeOf(SHOT);
  near(T.traceAt(tr, sh, 2 + 1.2).t, 0.3, 1e-4, 'at the matched moment');
  assert.ok(T.traceAt(SHOT, plain, 3.2).t > 0.35, 'without the match the ball would have been further on');
  let last = 0, jump = 0, was = 0;
  for (let i = 1; i < 500; i++) { const t = T.traceAt(tr, sh, 2 + (5 * i) / 500).t; assert.ok(t >= last, 'still never backwards'); if (i > 1) jump = Math.max(jump, Math.abs(t - last - was)); was = t - last; last = t; }
  assert.ok(jump < 0.004, 'no sudden change of speed: ' + jump);
  near(T.traceAt(tr, sh, 2 + 4.9).t, T.traceAt(SHOT, plain, 2 + 4.9).t, 1e-3, 'well after the match the flight is as it was');
  // two matches, both kept
  const two = { ...SHOT, sync: [[0.6, 0.2], [2.5, 0.6]] }, s2 = T.shapeOf(two);
  near(T.traceAt(two, s2, 2.6).t, 0.2, 1e-4); near(T.traceAt(two, s2, 4.5).t, 0.6, 1e-4);
  // matches that make no sense (after the landing, or out of order) are left out
  const odd = { ...SHOT, sync: [[1, 0.5], [2, 0.4], [9, 0.9]] }, so = T.shapeOf(odd);
  near(T.traceAt(odd, so, 3).t, 0.5, 1e-4); assert.ok(T.traceAt(odd, so, 4).t > 0.5);
});

test('a new match replaces an old one close to it, and any that now disagree', () => {
  assert.deepEqual(T.withSync(null, 1.2, 0.31234567), [[1.2, 0.3123]]);
  assert.deepEqual(T.withSync([[1.2, 0.3]], 1.25, 0.35), [[1.25, 0.35]], 'the same moment, matched again');
  assert.deepEqual(T.withSync([[1, 0.5]], 2, 0.4), [[2, 0.4]], 'an earlier moment cannot be further along the line');
  assert.deepEqual(T.withSync([[1, 0.2], [3, 0.8]], 2, 0.5), [[1, 0.2], [2, 0.5], [3, 0.8]], 'in order');
});

test('a tracer drawn before Version 44 keeps its line', () => {
  const q = [0.3, 0.8, 0.5, -0.1, 0.7, 0.5], old = { q, t0: 1, dur: 4 }, sh = T.shapeOf(old);
  for (let i = 0; i <= 20; i++) { // every point of the old curve is on the new one
    const p = T.bez([q[0], q[1]], [q[2], q[3]], [q[4], q[5]], i / 20); let bd = 9;
    for (let n = 0; n <= 2000; n++) { const z = T.bez(sh.a, sh.c, sh.b, n / 2000); bd = Math.min(bd, Math.hypot(z[0] - p[0], z[1] - p[1])); }
    assert.ok(bd < 0.002, 'the old line is ' + bd + ' away at ' + i / 20);
  }
  assert.ok(sh.air); assert.equal(T.traceAt(old, sh, 0.5).t, 0); assert.equal(T.traceAt(old, sh, 5.5).t, 1);
  const flat = T.shapeOf({ q: [0.2, 0.7, 0.5, 0.7, 0.8, 0.7], t0: 0, dur: 2 }); // a straight old line
  near(T.bez(flat.a, flat.c, flat.b, 0.5)[1], 0.7, 1e-6); assert.equal(flat.air, false);
});

test('the top mark starts in a sensible place once the ball and the landing are marked', () => {
  const m = T.topFor([0.47, 0.88], [0.56, 0.5]); // filmed from behind: it lands higher in the picture than it starts
  assert.ok(m[1] < 0.5 - 0.2 && m[1] >= 0.04, 'above the landing: ' + m[1]); assert.ok(m[0] > 0.47 && m[0] < 0.56, 'between the two: ' + m[0]);
  assert.ok(T.shapeOf({ a: [0.47, 0.88], m, b: [0.56, 0.5], t0: 0, dur: 5 }).air, 'and the line it makes is a flight');
  const side = T.topFor([0.1, 0.8], [0.9, 0.78]); assert.ok(side[1] < 0.6, 'a shot across the picture still gets an arc: ' + side[1]);
  assert.deepEqual(T.topFor([0.3, 0.8], [0.7, 0.6], true), [0.5, 0.7], 'a putt starts as a straight line');
  assert.deepEqual(T.topFor([0.5, 0.9], [0.55, 0.02]), [0.525, 0.46], 'a ball that flies out of the top of the picture has no top to mark');
});

test('a saved tracer is rounded and holds nothing left over from editing', () => {
  const tr = T.tidy({ a: [0.123456, 0.9], m: [0.5, 0.123456], b: [0.6, 0.5], t0: 1.23456, dur: 4.5678, sync: [[1, 0.3], [9, 0.9]], yd: 152.4, ft: false, extra: 1 });
  assert.deepEqual(tr, { a: [0.1235, 0.9], m: [0.5, 0.1235], b: [0.6, 0.5], t0: 1.235, dur: 4.57, sync: [[1, 0.3]], yd: 152 });
  assert.deepEqual(T.tidy({ a: [0, 0], m: [0, 0], b: [0, 0], t0: -1, dur: 0, sync: [], yd: 30, ft: true }), { a: [0, 0], m: [0, 0], b: [0, 0], t0: 0, dur: 0.2, yd: 30, ft: true });
});

test('every club has a first guess at its time in the air, longest for the driver', () => {
  assert.ok(T.airTime('driver') > T.airTime('7i') && T.airTime('7i') > T.airTime('lw')); assert.equal(T.airTime(undefined), T.airTime('nothing'));
});

test('the distance counts up with how far the ball has gone, not with the clock', () => {
  const sh = T.shapeOf(SHOT); assert.equal(T.carried(sh, 0), 0); near(T.carried(sh, 1), 1, 1e-9);
  assert.ok(T.carried(sh, 0.5) > 0.5, 'a full shot covers more than half its distance in the first half of its time: ' + T.carried(sh, 0.5));
  let last = 0; for (let i = 1; i <= 50; i++) { const c = T.carried(sh, i / 50); assert.ok(c >= last); last = c; }
});

test('the hit is found by its sound: a sharp crack in a quiet clip, and nothing in steady noise', () => {
  const rate = 16000, pcm = new Float32Array(rate * 6); let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  for (let i = 0; i < pcm.length; i++) pcm[i] = rnd() * 0.01 + 0.02 * Math.sin(i / 40); // wind and a hum
  const noise = Float32Array.from(pcm);
  const at = Math.round(2.437 * rate); for (let i = 0; i < 400; i++) pcm[at + i] += rnd() * 1.2 * Math.exp(-i / 60);
  near(T.hitMoment(pcm, rate), 2.437, 0.01, 'the crack');
  assert.equal(T.hitMoment(noise, rate), -1); assert.equal(T.hitMoment(new Float32Array(100), rate), -1); assert.equal(T.hitMoment(new Float32Array(rate * 3), rate), -1, 'silence');
});

test('a putt is one smooth line through five points, so it can break both ways', async () => {
  const T = await import('../js/tracer.js');
  const tr = { putt: true, a: [0.5, 0.9], p: [0.56, 0.75], m: [0.5, 0.6], q: [0.44, 0.45], b: [0.5, 0.3], t0: 1, dur: 3 };
  const sh = T.shapeOf(tr); assert.equal(sh.air, false);
  const near = (x, y) => Math.abs(x - y) < 1e-6;
  [tr.a, tr.p, tr.m, tr.q, tr.b].forEach((pt, i) => { const q = T.pointAt(sh, sh.at[i]); assert.ok(near(q[0], pt[0]) && near(q[1], pt[1]), 'through point ' + i); });
  const xs = Array.from({ length: 41 }, (_, i) => T.pointAt(sh, i / 40)[0]); assert.ok(Math.max(...xs) > 0.55 && Math.min(...xs) < 0.45, 'right of the line, then left of it');
  const ys = Array.from({ length: 41 }, (_, i) => T.pointAt(sh, i / 40)[1]); for (let i = 1; i < ys.length; i++) assert.ok(ys[i] < ys[i - 1] + 1e-9, 'it keeps going up the picture, with no loop');
  const at = T.traceAt(tr, sh, 2.5); assert.ok(at.t > 0.5 && at.t < 1, 'it rolls out and slows: ' + at.t);
  const saved = T.tidy({ ...tr, sync: [], k: 0.2 }); assert.deepEqual(saved.p, [0.56, 0.75]); assert.equal(saved.putt, true); assert.equal(saved.k, undefined);
  // an older putt with only a middle point keeps its line
  assert.equal(T.shapeOf({ putt: true, a: tr.a, m: tr.m, b: tr.b, t0: 1, dur: 3 }).pts, undefined);
});
