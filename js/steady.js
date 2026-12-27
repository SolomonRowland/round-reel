// Keeps a tracer pinned to the course when the phone moved while filming.
//
// A tracer is drawn on one picture of the clip: the one at the hit. If the camera then pans, tilts,
// zooms or shakes, the scenery slides across the frame and a line that stays put on the screen slides
// off the ball. So the clip is watched once, and for each moment the app works out how the scenery has
// shifted, turned and grown since the picture before. The line is then moved the same way.
//
// The measuring compares small grey copies of the pictures. Each new picture is matched against a
// "key" picture: first roughly, by sliding one over the other, then closely, patch by patch. The
// patches vote on one movement of the whole picture (a shift, a turn and a zoom), and patches that
// disagree, such as the golfer swinging, are outvoted. Matching against a key picture for as long as
// it still overlaps keeps small errors from piling up.
//
// A movement is kept as four numbers [ar, ai, br, bi]. With a place in the picture written as one
// complex number z (across times the picture's shape, and down, both measured from the middle in
// picture heights), the scenery at z is found at (ar + i ai) z + (br + i bi).

const SIDE = 256; // the long side of the grey copies, in dots
const HZ = 30; // how many movements a second are kept with a tracer: one for each picture of the clip, so the line can sit still on the ground through a shaking hand
const STILL = 0.0025; // a camera that moved the scenery less than this share of the picture's height is taken as still

const ID = [1, 0, 0, 0];
/** First `m`, then `n`. */
const then = (m, n) => [n[0] * m[0] - n[1] * m[1], n[0] * m[1] + n[1] * m[0], n[0] * m[2] - n[1] * m[3] + n[2], n[0] * m[3] + n[1] * m[2] + n[3]];
const undo = (m) => { const q = m[0] * m[0] + m[1] * m[1], ar = m[0] / q, ai = -m[1] / q; return [ar, ai, -(ar * m[2] - ai * m[3]), -(ar * m[3] + ai * m[2])]; };
const mix = (m, n, k) => m.map((v, i) => v + (n[i] - v) * k);

/** The size of the grey copy for a clip `vw` by `vh`. */
export function greySize(vw, vh, side = SIDE) { const k = side / Math.max(vw, vh, 1); return [Math.max(16, Math.round(vw * k)), Math.max(16, Math.round(vh * k))]; }

/** A grey picture with its slow changes of brightness taken out, so only edges and texture are left, and a quarter size copy of it. */
export function prepare(grey, w, h) {
  const R = 6, sum = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += grey[y * w + x]; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row; } }
  const hp = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - R), y1 = Math.min(h, y + R + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - R), x1 = Math.min(w, x + R + 1);
      hp[y * w + x] = grey[y * w + x] - (sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
    }
  }
  const sw = w >> 2, sh = h >> 2, small = new Float32Array(sw * sh);
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { let s = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) s += hp[(y * 4 + j) * w + x * 4 + i]; small[y * sw + x] = s / 16; }
  return { w, h, hp, sw, sh, small };
}

/** The whole-picture slide that best lays A on B, searched around a guess. In dots of the full size copy. */
function rough(A, B, gx, gy) {
  const { sw, sh } = A, R = 9, cx = Math.round(gx / 4), cy = Math.round(gy / 4);
  let best = Infinity, bx = cx, by = cy;
  for (let dy = cy - R; dy <= cy + R; dy++) {
    for (let dx = cx - R; dx <= cx + R; dx++) {
      const x0 = Math.max(1, 1 - dx), x1 = Math.min(sw - 1, sw - 1 - dx), y0 = Math.max(1, 1 - dy), y1 = Math.min(sh - 1, sh - 1 - dy);
      if ((x1 - x0) * (y1 - y0) < sw * sh * 0.3) continue;
      let s = 0;
      for (let y = y0; y < y1; y++) { const ra = y * sw, rb = (y + dy) * sw + dx; for (let x = x0; x < x1; x++) s += Math.abs(A.small[ra + x] - B.small[rb + x]); }
      s /= (x1 - x0) * (y1 - y0);
      if (s < best) { best = s; bx = dx; by = dy; }
    }
  }
  return [bx * 4, by * 4];
}

/**
 * How the scenery moved from picture A to picture B (both from prepare), as [ar, ai, br, bi] in picture heights,
 * with `sure`: how much good texture agreed on it. `gx, gy` is a guess at the slide, in dots.
 */
export function estimate(A, B, gx = 0, gy = 0) {
  // The rough slide of the whole picture is where to look. But a person walking close to the camera can be the strongest
  // thing in the picture, and the rough slide is then theirs. So the search is also made around where the camera was
  // last known to be, and around no movement at all, and the answer that the most of the picture agrees on is kept:
  // the course is nearly always more of the picture than whoever is crossing it.
  const [rx, ry] = rough(A, B, gx, gy), tries = [[rx, ry]];
  for (const c of [[Math.round(gx), Math.round(gy)], [0, 0]]) if (!tries.some((t) => Math.abs(t[0] - c[0]) <= 3 && Math.abs(t[1] - c[1]) <= 3)) tries.push(c);
  let best = null;
  for (const [sx, sy] of tries) { const e = fitAround(A, B, sx, sy); if (e && (!best || e.agree > best.agree || (e.agree === best.agree && e.sure > best.sure))) best = e; }
  return best;
}
function fitAround(A, B, sx, sy) {
  const { w, h } = A;
  const HB = 12, RS = 5, nx = w >= h ? 11 : 7, ny = w >= h ? 7 : 11, pts = []; // patches overlap a little, so that half the picture can be hidden behind someone and enough is still read
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const cx = Math.round(((i + 0.5) * w) / nx), cy = Math.round(((j + 0.5) * h) / ny);
      if (cx - HB < 0 || cy - HB < 0 || cx + HB >= w || cy + HB >= h) continue;
      if (cx + sx - HB - RS < 0 || cy + sy - HB - RS < 0 || cx + sx + HB + RS >= w || cy + sy + HB + RS >= h) continue; // this patch has left the picture
      let tex = 0, cnt = 0;
      for (let y = -HB; y <= HB; y += 2) for (let x = -HB; x <= HB; x += 2) { tex += Math.abs(A.hp[(cy + y) * w + cx + x]); cnt++; }
      tex /= cnt; if (tex < 1.2) continue; // plain sky or a flat green: nothing to hold on to
      const cost = new Float32Array((2 * RS + 1) ** 2); let lo = Infinity, li = 0, avg = 0;
      for (let dy = -RS; dy <= RS; dy++) for (let dx = -RS; dx <= RS; dx++) {
        let s = 0; const ox = cx + sx + dx, oy = cy + sy + dy;
        for (let y = -HB; y <= HB; y += 2) { const ra = (cy + y) * w + cx, rb = (oy + y) * w + ox; for (let x = -HB; x <= HB; x += 2) s += Math.abs(A.hp[ra + x] - B.hp[rb + x]); }
        const k = (dy + RS) * (2 * RS + 1) + dx + RS; cost[k] = s; avg += s; if (s < lo) { lo = s; li = k; }
      }
      avg /= cost.length;
      const kx = li % (2 * RS + 1), ky = (li - kx) / (2 * RS + 1);
      if (kx === 0 || ky === 0 || kx === 2 * RS || ky === 2 * RS) continue; // the best fit is at the edge of the search: not trusted
      const part = (m, c, p) => { const d = m - 2 * c + p; return d > 1e-6 ? Math.max(-0.5, Math.min(0.5, (0.5 * (m - p)) / d)) : 0; }; // between dots
      const fx = part(cost[li - 1], lo, cost[li + 1]), fy = part(cost[li - (2 * RS + 1)], lo, cost[li + 2 * RS + 1]);
      const sharp = (avg - lo) / (avg + 1e-6); if (sharp < 0.12) continue;
      pts.push([cx - w / 2, cy - h / 2, sx + kx - RS + fx, sy + ky - RS + fy, sharp * Math.min(1, tex / 5)]);
    }
  }
  if (pts.length < 3) return null;
  // When a good share of the picture has not moved at all, the camera has not moved: whatever else is moving is in the scene.
  // (They must be spread out: when a camera rolls, the middle of the picture stays put too.)
  const put = pts.filter((p) => p[2] * p[2] + p[3] * p[3] < 0.05), wide = (k, size) => (Math.max(...put.map((p) => p[k])) - Math.min(...put.map((p) => p[k]))) / size;
  if (put.length >= Math.max(6, pts.length * 0.15) && Math.max(wide(0, w), wide(1, h)) > 0.5) return { m: [1, 0, 0, 0], sure: put.reduce((a, p) => a + p[4], 0) + 3, slide: [0, 0], agree: put.length + 100 };
  // one movement for the whole picture, fitted to the patches; patches far from it count for less each round
  let ar = 1, ai = 0, br = sx, bi = sy, sure = 0, agree = pts.length;
  const wt = pts.map((p) => p[4]);
  for (let round = 0; round < 6; round++) {
    let W = 0, mx = 0, my = 0, ux = 0, uy = 0;
    pts.forEach((p, i) => { W += wt[i]; mx += wt[i] * p[0]; my += wt[i] * p[1]; ux += wt[i] * (p[0] + p[2]); uy += wt[i] * (p[1] + p[3]); });
    if (!(W > 1e-6)) return null;
    mx /= W; my /= W; ux /= W; uy /= W;
    let nr = 0, ni = 0, den = 0;
    pts.forEach((p, i) => { const x = p[0] - mx, y = p[1] - my, X = p[0] + p[2] - ux, Y = p[1] + p[3] - uy; nr += wt[i] * (X * x + Y * y); ni += wt[i] * (Y * x - X * y); den += wt[i] * (x * x + y * y); });
    if (den > 1e-6 && agree >= 14) { ar = nr / den; ai = ni / den; } else { ar = 1; ai = 0; } // a zoom or a roll is only read from plenty of patches spread over the picture
    const size = Math.hypot(ar, ai); if (size < 0.85 || size > 1.18 || Math.abs(ai) > 0.12) { ar = 1; ai = 0; } // no camera zooms or rolls that fast between two pictures
    br = ux - (ar * mx - ai * my); bi = uy - (ar * my + ai * mx);
    sure = 0; agree = 0;
    pts.forEach((p, i) => { const ex = ar * p[0] - ai * p[1] + br - p[0] - p[2], ey = ar * p[1] + ai * p[0] + bi - p[1] - p[3], r2 = ex * ex + ey * ey; wt[i] = p[4] / (1 + r2 / 0.6); if (r2 < 2.5) { sure += p[4]; agree++; } });
  }
  // One thing moving in front of a plain background, such as a golfer against sky and smooth grass, must not be taken for the
  // camera moving. So the patches that agree have to be many, be most of those with any texture, and be spread across the picture.
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  pts.forEach((p) => { const ex = ar * p[0] - ai * p[1] + br - p[0] - p[2], ey = ar * p[1] + ai * p[0] + bi - p[1] - p[3]; if (ex * ex + ey * ey < 2.5) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); } });
  if (agree < 9 || agree < pts.length * 0.5 || ((x1 - x0) / w < 0.33 && (y1 - y0) / h < 0.6)) return null;
  return { m: [ar, ai, br / h, bi / h], sure, slide: [br, bi], agree };
}

/**
 * Follows the scenery through a run of pictures. Give it each grey picture with its time; `path()` returns the
 * movements since the first one, evenly spaced, or null when the camera never really moved.
 */
export function follower(w, h) {
  const out = []; // [time, movement since the first picture]
  let key = null, prev = null, step = ID, lost = 0, good = 0; // good: how well the last few pictures were read, up to 8
  return {
    push(grey, time) {
      const P = prepare(grey, w, h);
      if (!key) { key = prev = { P, G: ID, slide: [0, 0] }; out.push([time, ID]); return; }
      if (time <= out[out.length - 1][0] + 1e-4) return;
      let from = key, e = estimate(key.P, P, prev.rel ? prev.rel[0] : 0, prev.rel ? prev.rel[1] : 0);
      const big = (v) => Math.abs(v.slide[0]) > w * 0.22 || Math.abs(v.slide[1]) > h * 0.22;
      if ((!e || big(e)) && prev !== key) { // the key picture no longer covers enough of this one: carry on from the last picture
        const e2 = estimate(prev.P, P, 0, 0);
        if (e2 && (!e || e2.sure >= e.sure * 0.7 || big(e))) { e = e2; from = prev; }
      }
      let G, rel = null;
      if (e) { G = then(from.G, e.m); step = then(undo(prev.G), G); if (from === key) rel = e.slide; good = Math.min(8, good + 1); }
      else { // nothing to hold on to, such as a frame of plain sky: keep moving as it was, slowing down. One lone reading is not a movement to keep up.
        lost++; step = good >= 4 ? mix(ID, step, 0.85) : ID; good = Math.max(0, good - 0.5); G = then(prev.G, step);
      }
      const cur = { P, G, rel };
      if (!e || from !== key) key = cur; // a new key picture
      prev = cur; out.push([time, G]);
    },
    get count() { return out.length; },
    /** Every reading as it was taken: [time, movement since the first picture]. */
    get readings() { return out; },
    get lost() { return lost; },
    path() {
      if (out.length < 3) return null;
      const t0 = out[0][0], t1 = out[out.length - 1][0], n = Math.max(2, Math.round((t1 - t0) * HZ) + 1), p = [];
      let far = 0, j = 0;
      for (let i = 0; i < n; i++) {
        const t = t0 + i / HZ;
        while (j < out.length - 2 && out[j + 1][0] < t) j++;
        const a = out[j], b = out[j + 1], k = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0] || 1))), m = mix(a[1], b[1], k);
        for (const [x, y] of [[0, 0], [0.7, 0.4], [-0.7, -0.4]]) far = Math.max(far, Math.hypot(m[0] * x - m[1] * y + m[2] - x, m[0] * y + m[1] * x + m[3] - y));
        p.push(Math.round((m[0] - 1) * 1e5), Math.round(m[1] * 1e5), Math.round(m[2] * 1e5), Math.round(m[3] * 1e5));
      }
      if (far < STILL) return null;
      // A picture with little to hold on to, such as flat grass and sky, gives readings that wander by a hair. When many
      // pictures could not be read and what was read barely moved, the camera is taken as still rather than trusted.
      if (lost > out.length * 0.3 && far < 0.01) return null;
      // The line is pinned to the ground, so it moves exactly as the scenery does, tremble and all: nothing is smoothed away.
      return { t: Math.round(t0 * 1000) / 1000, hz: HZ, s: 2, p }; // s 2: saved as measured, and used as it is
    },
  };
}

// A hand never holds a phone perfectly still, and no reading of a picture is perfect either. A line that copied every
// tremble would shiver on the screen. So the saved path is smoothed before it is used: the line follows where the camera
// is going (a pan, a drift, a zoom) and ignores the shake on top. A camera that only trembled leaves the line fixed.
const SMOOTH = 0.3, CALM = 0.012; // seconds of smoothing; and the share of the picture's height under which smoothed movement counts as none
const eased = new WeakMap();
function ease(cam) {
  let e = eased.get(cam); if (e) return e;
  const n = cam.p.length / 4, q = new Float64Array(n * 4);
  for (let c = 0; c < 4; c++) {
    const raw = new Float64Array(n), med = new Float64Array(n);
    for (let i = 0; i < n; i++) raw[i] = cam.p[i * 4 + c] / 1e5;
    if (cam.s) { for (let i = 0; i < n; i++) q[i * 4 + c] = raw[i]; continue; } // saved already smoothed
    for (let i = 0; i < n; i++) { const a = raw[Math.max(0, i - 1)], b = raw[i], d = raw[Math.min(n - 1, i + 1)]; med[i] = Math.max(Math.min(a, b), Math.min(Math.max(a, b), d)); } // one wild reading is dropped
    // past either end the path is carried on as it was going, so a steady pan is not held back there
    const sig = SMOOTH * cam.hz * (c < 2 ? 2 : 1), r = Math.ceil(sig * 3); // zoom and roll change slowly, and are read less surely
    for (let i = 0; i < n; i++) { let sum = 0, wt = 0; for (let j = i - r; j <= i + r; j++) { const w = Math.exp(-((j - i) ** 2) / (2 * sig * sig)), v = j < 0 ? 2 * med[0] - med[Math.min(n - 1, -j)] : j >= n ? 2 * med[n - 1] - med[Math.max(0, 2 * (n - 1) - j)] : med[j]; sum += v * w; wt += w; } q[i * 4 + c] = sum / wt; }
  }
  let far = 0;
  for (let i = 0; i < n; i++) { const m = [1 + q[i * 4] - q[0], q[i * 4 + 1] - q[1], q[i * 4 + 2] - q[2], q[i * 4 + 3] - q[3]]; for (const [x, y] of [[0, 0], [0.7, 0.4], [-0.7, -0.4]]) far = Math.max(far, Math.hypot(m[0] * x - m[1] * y + m[2] - x, m[0] * y + m[1] * x + m[3] - y)); }
  eased.set(cam, (e = { q, calm: cam.s !== 2 && far < CALM })); // a path saved as measured is followed however little it moves
  return e;
}
/** The camera's movement at `time`, from a saved path, smoothed. Before and after the part that was watched, it is held. */
function at(cam, time) {
  const n = cam.p.length / 4; if (n < 2) return ID;
  const { q, calm } = ease(cam); if (calm) return ID;
  const f = Math.max(0, Math.min(n - 1, (time - cam.t) * cam.hz)), i = Math.min(n - 2, Math.floor(f)), k = f - i, g = (j) => { j = Math.max(0, Math.min(n - 1, j)); return [1 + q[j * 4], q[j * 4 + 1], q[j * 4 + 2], q[j * 4 + 3]]; };
  // a curve through the readings rather than straight pieces, so the line never changes pace with a jerk
  const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2), k2 = k * k, k3 = k2 * k;
  return b.map((v, x) => 0.5 * (2 * v + (c[x] - a[x]) * k + (2 * a[x] - 5 * v + 4 * c[x] - d[x]) * k2 + (3 * v - a[x] - 3 * c[x] + d[x]) * k3));
}
/** True when the saved path, once smoothed, moves the line at all. */
export const moves = (cam) => !!cam && !!cam.p && cam.p.length >= 8 && !ease(cam).calm;
/**
 * How a spot on the course moves in the picture between the hit (`t0`) and `time`, for a clip `asp` times as wide as
 * it is high: { to([x, y]) -> [x, y], from([x, y]) -> [x, y] } in the clip's own picture, or null when nothing moves.
 */
export function mover(cam, t0, time, asp) {
  if (!cam || !cam.p || cam.p.length < 8 || !(asp > 0) || !Number.isFinite(time)) return null;
  const m = then(undo(at(cam, t0)), at(cam, time)), back = undo(m);
  if (Math.abs(m[0] - 1) + Math.abs(m[1]) + Math.abs(m[2]) + Math.abs(m[3]) < 2e-4) return null;
  const run = (q) => (p) => { const x = (p[0] - 0.5) * asp, y = p[1] - 0.5; return [(q[0] * x - q[1] * y + q[2]) / asp + 0.5, q[0] * y + q[1] * x + q[3] + 0.5]; };
  return { to: run(m), from: run(back) };
}
/** Only the part of a path that a tracer hit at `t0` and lasting `dur` seconds needs: kept short so many tracers stay small. */
export function trimCam(cam, t0, dur) {
  if (!cam || !cam.p || cam.p.length < 8) return null;
  const n = cam.p.length / 4, i0 = Math.max(0, Math.floor((t0 - 0.4 - cam.t) * cam.hz)), i1 = Math.min(n, Math.ceil((t0 + dur + 2.6 - cam.t) * cam.hz) + 1);
  if (i1 - i0 < 2) return null;
  const c = cam.s ? cam : { t: cam.t, hz: cam.hz, p: Array.from(ease(cam).q, (v) => Math.round(v * 1e5)) }; // a path saved before smoothing is smoothed whole, then cut
  return { t: Math.round((cam.t + i0 / cam.hz) * 1000) / 1000, hz: cam.hz, s: cam.s || 1, p: c.p.slice(i0 * 4, i1 * 4) };
}
/** Whether a saved path covers a hit at `t0`. */
export const covers = (cam, t0) => !!cam && t0 >= cam.t - 0.05 && t0 <= cam.t + (cam.p.length / 4 - 1) / cam.hz;

/**
 * Watches the clip at `url` from `from` to `to` seconds and works out how the camera moved.
 * Resolves with { cam, seen, lost }: cam is the path, or null when the camera was still (or nothing could be read).
 * `opt.onProgress(0 to 1)` is called as it goes, and `opt.host` is where the unseen player is put. The returned
 * promise has a stop() that ends the watching early.
 */
export function watchCamera(url, from, to, opt = {}) {
  let stop = () => {};
  const job = new Promise((done) => {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
    v.style.cssText = 'position:absolute;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
    (opt.host || document.body).appendChild(v);
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
    let F = null, w = 0, h = 0, over = false, last = Date.now(), timer = 0, seekT = from;
    // Reading a picture takes longer than showing one. So while the clip plays, each picture is only copied, small and
    // grey, and none is missed. They are read once the clip has played, a few at a time so the page stays awake.
    const kept = []; let head = 0; // head: how many have been read already, when a long clip had to be read as it played
    const finish = () => {
      let cam = null; try { cam = F ? F.path() : null; } catch (e) { cam = null; }
      done({ cam, seen: F ? F.count : 0, lost: F ? F.lost : 0, readings: F ? F.readings : [] });
    };
    const end = (quit) => {
      if (over) return; over = true; clearInterval(timer);
      try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) { /* already gone */ }
      v.remove();
      if (quit === true || head >= kept.length) return finish();
      let i = head; const n = kept.length;
      const some = () => {
        const until = Date.now() + 24;
        try { while (i < n && Date.now() < until) { F.push(kept[i][0], kept[i][1]); kept[i] = null; i++; } } catch (e) { i = n; }
        if (opt.onProgress) opt.onProgress(0.6 + 0.4 * ((i - head) / (n - head)));
        if (i < n) setTimeout(some, 0); else finish();
      };
      some();
    };
    stop = () => end(true);
    const grab = (time) => {
      if (over || !v.videoWidth) return;
      if (!F) { [w, h] = greySize(v.videoWidth, v.videoHeight, opt.side); cv.width = w; cv.height = h; F = follower(w, h); }
      try {
        ctx.drawImage(v, 0, 0, w, h);
        const d = ctx.getImageData(0, 0, w, h).data, g = new Uint8Array(w * h);
        for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
        if (!kept.length || time > kept[kept.length - 1][1] + 1e-4) kept.push([g, time]);
        if (kept.length - head > 450) { F.push(kept[head][0], kept[head][1]); kept[head++] = null; } // a very long clip: keep the pile small
      } catch (e) { /* this picture could not be read */ }
      last = Date.now();
      if (opt.onProgress) opt.onProgress(0.6 * Math.max(0, Math.min(1, (time - from) / Math.max(0.1, to - from))));
    };
    timer = setInterval(() => { if (Date.now() - last > 5000) end(); }, 500); // the clip stopped giving pictures: use what there is
    v.addEventListener('error', () => end());
    if (v.requestVideoFrameCallback) { // play it through, faster than life, and read each picture as it is shown
      const each = (now, meta) => { if (over) return; grab(meta.mediaTime); if (meta.mediaTime >= to - 0.02 || v.ended) return end(); v.requestVideoFrameCallback(each); };
      v.addEventListener('loadeddata', () => { v.requestVideoFrameCallback(each); v.playbackRate = opt.rate || 1.5; v.play().catch(() => { v.playbackRate = 1; v.play().catch(end); }); }, { once: true });
      v.addEventListener('ended', () => setTimeout(end, 60));
      v.addEventListener('pause', () => { if (!over && v.currentTime < to - 0.1 && !v.ended) v.play().catch(() => {}); });
    } else { // older browsers: step through it
      const next = () => { if (over) return; if (seekT > to) return end(); try { v.currentTime = seekT; } catch (e) { end(); } };
      v.addEventListener('seeked', () => { grab(v.currentTime); seekT += 1 / 10; next(); });
      v.addEventListener('loadeddata', next, { once: true });
    }
    v.src = url + '#t=' + Math.max(0.001, from);
  });
  job.stop = () => stop();
  return job;
}


// ---- Steadying a shaky clip ----
//
// The same readings that pin a tracer to the course can take the shake out of a clip. The camera's path is smoothed,
// and each picture is then nudged by the difference between where the camera was and where a steady hand would have
// had it. The picture is enlarged a little so the nudging never shows an empty edge.

export const STEADY_ZOOM = 1.08; // how much the picture is enlarged to make room for the nudging
const STEADY_HZ = 30, STEADY_SMOOTH = 0.55; // nudges kept a second; and the seconds of smoothing that count as "where the camera was going"

/**
 * From a clip's readings, the nudge for each moment: { t, hz, p: [ar - 1, ai, br, bi, ...] times 1e5 }, or null when
 * there are too few readings or the camera was already steady.
 */
export function steadyPlan(readings, hz = STEADY_HZ) {
  if (!readings || readings.length < 6) return null;
  const t0 = readings[0][0], t1 = readings[readings.length - 1][0], n = Math.max(2, Math.round((t1 - t0) * hz) + 1);
  const raw = [new Float64Array(n), new Float64Array(n), new Float64Array(n), new Float64Array(n)];
  for (let i = 0, j = 0; i < n; i++) {
    const t = t0 + i / hz;
    while (j < readings.length - 2 && readings[j + 1][0] < t) j++;
    const a = readings[j], b = readings[j + 1], k = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0] || 1))), m = mix(a[1], b[1], k);
    for (let c = 0; c < 4; c++) raw[c][i] = m[c];
  }
  const smooth = raw.map((v, c) => {
    const sig = STEADY_SMOOTH * hz * (c < 2 ? 2 : 1), r = Math.ceil(sig * 3), o = new Float64Array(n);
    // past either end the path is carried on as it was going, so a pan that is under way is not held back there
    const at = (j) => (j < 0 ? 2 * v[0] - v[Math.min(n - 1, -j)] : j >= n ? 2 * v[n - 1] - v[Math.max(0, 2 * (n - 1) - j)] : v[j]);
    for (let i = 0; i < n; i++) { let sum = 0, wt = 0; for (let j = i - r; j <= i + r; j++) { const w = Math.exp(-((j - i) ** 2) / (2 * sig * sig)); sum += at(j) * w; wt += w; } o[i] = sum / wt; }
    return o;
  });
  const p = []; let far = 0;
  for (let i = 0; i < n; i++) {
    const c = then(undo([raw[0][i], raw[1][i], raw[2][i], raw[3][i]]), [smooth[0][i], smooth[1][i], smooth[2][i], smooth[3][i]]);
    far = Math.max(far, Math.hypot(c[2], c[3]));
    p.push(Math.round((c[0] - 1) * 1e5), Math.round(c[1] * 1e5), Math.round(c[2] * 1e5), Math.round(c[3] * 1e5));
  }
  if (far < 0.0008) return null; // under a dot of a full HD picture: nothing to steady
  return { t: Math.round(t0 * 1000) / 1000, hz, p };
}

/**
 * The nudge at `time` as a canvas transform about the middle of the frame: { cos, sin, x, y }, x and y in dots, for a
 * picture `hpx` dots high shown in a frame `W` by `H`. The turn and the shift are held inside the room the zoom makes.
 */
export function steadyAt(plan, time, hpx, W, H) {
  if (!plan || !plan.p || plan.p.length < 8) return null;
  const n = plan.p.length / 4, f = Math.max(0, Math.min(n - 1, (time - plan.t) * plan.hz)), i = Math.min(n - 2, Math.floor(f)), k = f - i;
  const g = (c) => (plan.p[i * 4 + c] + (plan.p[(i + 1) * 4 + c] - plan.p[i * 4 + c]) * k) / 1e5;
  const turn = Math.max(-0.012, Math.min(0.012, Math.atan2(g(1), 1 + g(0)))), room = (STEADY_ZOOM - 1) / 2;
  // a turn swings the corners, so it uses up some of the room
  const mx = Math.max(0, room * W - Math.abs(turn) * H * 0.55) / STEADY_ZOOM, my = Math.max(0, room * H - Math.abs(turn) * W * 0.55) / STEADY_ZOOM;
  return { cos: Math.cos(turn), sin: Math.sin(turn), x: Math.max(-mx, Math.min(mx, g(2) * hpx)), y: Math.max(-my, Math.min(my, g(3) * hpx)) };
}
