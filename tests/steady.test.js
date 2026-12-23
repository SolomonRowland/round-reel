// The camera lock: does the app work out how the scenery moved?
import test from 'node:test';
import assert from 'node:assert/strict';
import { follower, moverFor as mover, trimCam, covers } from '../js/steady.js'; // the app itself never moves a line; these keep the sums honest for later

// a made-up landscape: bumps of many sizes, so there is texture everywhere, the same every run
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const blobs = Array.from({ length: 9000 }, () => [rnd() * 6 - 3, rnd() * 4 - 2, 0.01 + rnd() * rnd() * 0.12, rnd() * 120 - 60]);
const GRID = 40, cells = new Map();
blobs.forEach((b) => { const k = Math.floor(b[0] * GRID / 4) + ':' + Math.floor(b[1] * GRID / 4); (cells.get(k) || cells.set(k, []).get(k)).push(b); });
const land = (x, y, sky) => {
  if (sky && y < sky) return 128; // plain sky above this line
  let v = 128; const cx = Math.floor(x * GRID / 4), cy = Math.floor(y * GRID / 4);
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) for (const b of cells.get((cx + i) + ':' + (cy + j)) || []) { const d = ((x - b[0]) ** 2 + (y - b[1]) ** 2) / (b[2] * b[2]); if (d < 9) v += b[3] * Math.exp(-d); }
  return v;
};
const W = 256, H = 144, ASP = W / H;
/** A picture of the landscape through a camera whose view has moved by `m` since the start. A grey box stands in for the golfer, and moves by itself. */
function shot(m, golfer, sky, walker) {
  const g = new Uint8Array(W * H), q = m[0] * m[0] + m[1] * m[1];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const X = (x - W / 2) / H - m[2], Y = (y - H / 2) / H - m[3], u = (m[0] * X + m[1] * Y) / q, v = (m[0] * Y - m[1] * X) / q; // where this dot was at the start
    let val = land(u, v, sky);
    if (golfer != null && Math.abs(x - 128 - golfer) < 22 && y > 70 && y < 135) val = 60 + ((x + y) % 7) * 6;
    if (walker != null && Math.abs(x - walker) < 45 && y > 8) val = 90 + (((x - Math.round(walker)) * 3 + y * 5) % 23) * 5; // a person close to the camera, with their own pattern, walking through
    g[y * W + x] = Math.max(0, Math.min(255, val + (rnd() - 0.5) * 6));
  }
  return g;
}
const turn = (s, deg, dx, dy) => { const a = (deg * Math.PI) / 180; return [s * Math.cos(a), s * Math.sin(a), dx, dy]; };
const apply = (m, p) => { const x = (p[0] - 0.5) * ASP, y = p[1] - 0.5; return [(m[0] * x - m[1] * y + m[2]) / ASP + 0.5, m[0] * y + m[1] * x + m[3] + 0.5]; };
function run(truth, secs, opt = {}) {
  const F = follower(W, H), n = Math.round(secs * 30);
  for (let i = 0; i <= n; i++) { const t = i / 30; F.push(shot(truth(t), opt.golfer ? opt.golfer(t) : null, opt.sky, opt.walker ? opt.walker(t) : null), 1 + t); }
  const cam = F.path(); let worst = 0;
  if (cam) for (let i = 0; i <= n; i += 3) {
    const t = i / 30, mv = mover(cam, 1, 1 + t, ASP);
    for (const p of [[0.5, 0.5], [0.2, 0.3], [0.8, 0.75], [0.5, 0.15]]) { const want = apply(truth(t), p), got = mv ? mv.to(p) : p; worst = Math.max(worst, Math.hypot((got[0] - want[0]) * ASP, got[1] - want[1])); }
  }
  return { cam, worst, lost: F.lost };
}

test('a camera on a tripod is called still, even with a golfer swinging in the picture', () => {
  const r = run(() => [1, 0, 0, 0], 2, { golfer: (t) => Math.sin(t * 5) * 30 });
  assert.equal(r.cam, null);
});
test('handheld shake does not shake the line: it follows the drift and leaves out the tremble', () => {
  // a slow drift to the right, with a hand's tremble and sway on top
  const drift = (t) => 0.05 * t, truth = (t) => turn(1, 0.3 * Math.sin(t * 9), drift(t) + 0.006 * Math.sin(t * 31) + 0.004 * Math.sin(t * 17), 0.005 * Math.cos(t * 26) + 0.004 * Math.sin(t * 13));
  const r = run(truth, 3, { golfer: (t) => Math.sin(t * 5) * 30 });
  assert.ok(r.cam, 'movement was found'); assert.ok(r.worst < 0.02, 'the line stays near the course: worst error ' + r.worst);
  // how hard the line and the scenery each jerk about, sixty times a second, through the middle of the clip
  const p = [0.5, 0.5], jerk = (at) => { let sum = 0, n = 0; for (let i = 30; i < 150; i++) { const a = at((i - 1) / 60), b = at(i / 60), c = at((i + 1) / 60); sum += (((a[0] + c[0] - 2 * b[0]) * ASP) ** 2) + (a[1] + c[1] - 2 * b[1]) ** 2; n++; } return Math.sqrt(sum / n); };
  const line = jerk((t) => { const mv = mover(r.cam, 1, 1 + t, ASP); return mv ? mv.to(p) : p; }), scene = jerk((t) => apply(truth(t), p));
  assert.ok(line < scene * 0.12, 'the line is far steadier than the shaking picture: ' + line + ' against ' + scene);
});
test('a camera that only trembles leaves the line fixed', () => {
  const r = run((t) => turn(1, 0, 0.004 * Math.sin(t * 29) + 0.003 * Math.sin(t * 11), 0.004 * Math.cos(t * 23)), 3);
  assert.equal(r.cam, null);
});
test('a long pan and tilt after the ball, well past the first picture, stays within one and a half percent', () => {
  const r = run((t) => turn(1, 0, -0.22 * t, 0.12 * t), 4);
  assert.ok(r.cam); assert.ok(r.worst < 0.015, 'worst error ' + r.worst);
});
test('a slow zoom with a little roll is followed', () => {
  const r = run((t) => turn(1 + 0.06 * t, 1.2 * t, 0.01 * t, 0), 3);
  assert.ok(r.cam); assert.ok(r.worst < 0.012, 'worst error ' + r.worst);
});
test('a tilt up into plain sky keeps going instead of jumping', () => {
  const r = run((t) => turn(1, 0, 0, 0.15 * t), 3, { sky: -0.15 });
  assert.ok(r.cam); assert.ok(r.worst < 0.03, 'worst error ' + r.worst);
});
test('a path can be cut down to one tracer and still places the line the same', () => {
  const F = follower(W, H); for (let i = 0; i <= 150; i++) F.push(shot(turn(1, 0, -0.1 * (i / 30), 0)), i / 30);
  const cam = F.path(), cut = trimCam(cam, 2, 1.5);
  assert.ok(cut.p.length < cam.p.length); assert.ok(covers(cut, 2)); assert.ok(!covers(cut, 0.5));
  const a = mover(cam, 2, 3, ASP).to([0.4, 0.6]), b = mover(cut, 2, 3, ASP).to([0.4, 0.6]);
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-3);
  const back = mover(cam, 2, 3, ASP).from(a); assert.ok(Math.hypot(back[0] - 0.4, back[1] - 0.6) < 1e-6, 'from undoes to');
  assert.equal(mover(null, 1, 2, ASP), null); assert.equal(mover(cam, 2, 2, ASP), null, 'no movement at the hit itself');
});

// Someone walking between the camera and the shot covers a third of the picture and moves all of it their own way.
const across = (t) => -60 + t * 125; // in from the left, out at the right, in three seconds
test('a person walking in front of a tripod camera does not move the line', () => {
  const r = run(() => [1, 0, 0, 0], 3, { walker: across });
  assert.equal(r.cam, null);
});
test('a person walking in front of a panning camera does not pull the line off the course', () => {
  const r = run((t) => turn(1, 0, 0.06 * t, -0.01 * t), 3, { walker: across });
  assert.ok(r.cam); assert.ok(r.worst < 0.02, 'worst error ' + r.worst);
});
test('a person standing still in the way and then walking off does not move the line', () => {
  const r = run(() => [1, 0, 0, 0], 3, { walker: (t) => (t < 1 ? 128 : 128 + (t - 1) * 110) });
  assert.equal(r.cam, null);
});

test('the app never moves a tracer line: nothing that draws, edits or saves a tracer reads the camera sums', async () => {
  const { readFileSync } = await import('node:fs');
  for (const f of ['graphics.js', 'trace-edit.js', 'tracer.js', 'app.js', 'export.js']) {
    const src = readFileSync(new URL('../js/' + f, import.meta.url), 'utf8');
    assert.ok(!/steady\.js/.test(src), f + ' does not load the camera code');
    assert.ok(!/RR_FOLLOW/.test(src), f + ' has no switch for it either');
  }
});
