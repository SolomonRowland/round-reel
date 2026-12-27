// The tracer editor: one full screen for putting a tracer on a shot.
//
// Three taps make a tracer. Move to the hit and tap the ball, move to the landing and tap where the
// ball comes down, then drag the top of the line until it fits. Everything after that is fine tuning,
// and the picture always shows the line exactly as it will be in the video.
//
// The editor owns its own piece of the page and redraws only what changes, so the clip never reloads
// while a dot is being dragged.

import { shapeOf, withSync, topFor, airTime, tidy, pointAt } from './tracer.js';
import { watchCamera, mover, covers } from './steady.js';
import { tidyTitles } from './titles.js';
import { drawTrace, traceMap, TRACE_COLORS, TRACE_DEFAULT, TRACE_STYLES, TRACE_WIDTHS } from './graphics.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const icon = (d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>`;
const PLAY = 'M8 5v14l11-7z', PAUSE = 'M6 5h4v14H6zm8 0h4v14h-4z', BACK1 = 'M14.6 5l1.9 1.9L11.4 12l5.1 5.1L14.6 19l-7-7z', FWD1 = 'M9.4 5L7.5 6.9 12.6 12l-5.1 5.1L9.4 19l7-7z';
const HOT = () => getComputedStyle(document.documentElement).getPropertyValue('--hot').trim() || '#FDC82F'; // the app's highlight color
const NAMES = { a: 'Ball', m: 'Top', b: 'Lands', n: 'Curve', p: 'Bend', q: 'Bend' };

/**
 * Opens the editor inside `root`.
 *   url      the clip, as an address a <video> can play
 *   clip     the clip's record: a and b (the part kept), fps, w and vh, club, tr (a tracer it already has)
 *   look     the video's look: the tracer's color, style and width live there, shared by every shot
 *   W, H     the size of the picture to draw on, the same shape as the finished video
 *   contain  true when the clip is shown whole inside the frame instead of filling it
 *   state    an object the caller keeps, so the editor comes back as it was if the page is drawn again
 *   heard    a promise of the moment of the hit, found by its sound (seconds, or -1)
 *   onDone(tracer), onCancel(changed), onLook(changes)
 * Returns a function that shuts the editor down.
 */
export function tracerEditor(root, o) {
  const s = o.state, c = o.clip, W = o.W, H = o.H, look = o.look;
  const lo = c.a || 0, hi = Math.max(lo + 0.1, (c.b || c.dur || 1) - 0.02);
  const fps = c.fps > 5 && c.fps < 130 ? c.fps : 30, frame = 1 / fps, guess0 = airTime(c.club);
  let putt = s.d ? !!s.d.putt : c.tr ? !!c.tr.putt || c.club === 'putter' : c.club === 'putter', guess = putt ? 3 : guess0; // a putt: the line lies on the green and follows the roll
  if (!s.step) { // first time in
    if (c.tr) { const sh = shapeOf(c.tr); s.d = { a: sh.a.slice(), m: sh.m.slice(), b: sh.b.slice(), t0: c.tr.t0, dur: c.tr.dur || 3, sync: (c.tr.sync || []).map((x) => x.slice()), yd: c.tr.yd || 0, ft: !!c.tr.ft, k: c.tr.k || 0, ap: c.tr.ap || 0, cam: c.tr.cam || null, cv: c.tr.cv || 0, putt }; if (putt && c.tr.p && c.tr.q) { s.d.p = c.tr.p.slice(); s.d.q = c.tr.q.slice(); } s.camRaw = s.d.cam; s.cam = 'done'; s.step = 'flight'; s.time = clamp(c.tr.t0, lo, hi); }
    else { s.d = { t0: 0, dur: 0, sync: [], yd: 0, ft: false, putt }; s.step = 'hit'; s.time = lo; }
    s.fold = {}; s.dirty = false; s.touched = false; s.slow = false;
  }

  root.className = 'trx' + (H > W ? ' up' : '');
  root.innerHTML = `<div class="bar"><button class="btn ghost" data-tx="cancel">Cancel</button><span class="step">Shot Tracer</span><button class="btn trx-done" data-tx="done">Done</button></div>
  <div class="trx-main"><div class="trx-pic">
    <div class="frame"><video id="trxv" playsinline preload="auto"></video><canvas id="trxcv" width="${W}" height="${H}"></canvas></div>
    <div class="trx-bar"><button class="btn icon" data-tx="back" aria-label="One frame back">${icon(BACK1)}</button><button class="btn icon trx-play" data-tx="play" aria-label="Play">${icon(PLAY)}</button><button class="btn icon" data-tx="fwd" aria-label="One frame on">${icon(FWD1)}</button>
      <span class="grow" id="trxtime" aria-live="off"></span>${hi - lo > 15 ? '<button class="chip" data-tx="jb" aria-label="One second back">\u22121s</button><button class="chip" data-tx="jf" aria-label="One second on">+1s</button>' : ''}<button class="chip" data-tx="slow" aria-pressed="${!!s.slow}">Slow</button></div>
    <div class="trx-scrub"><input type="range" id="trxscrub" min="${lo}" max="${hi}" step="0.01" value="${s.time}" aria-label="Move through the clip"><i id="trxhit" hidden></i><i id="trxland" hidden></i></div>
  </div><div class="trx-panel col" id="trxpanel"></div></div>`;
  const $ = (q) => root.querySelector(q), v = $('#trxv'), cv = $('#trxcv'), ctx = cv.getContext('2d'), scrub = $('#trxscrub'), panel = $('#trxpanel');
  if (o.contain) v.style.objectFit = 'contain';
  const map = traceMap(c.w, c.vh, W, H, o.contain);
  // A dot is kept as a spot on the course, as it sat in the picture at the hit. When the camera moved, that spot is somewhere
  // else in the picture being looked at now, so every dot is moved with the scenery on its way to the screen and back.
  const moved = () => (s.d.cam && s.d.a ? mover(s.d.cam, s.d.t0, cur(), map.asp) : null);
  const to = (q) => { const mv = moved(), r = mv ? mv.to(q) : q; return map.to(r[0], r[1]); };
  const from = (p, wide) => { const mv = moved(), f = map.from(p[0], p[1]), q = mv ? mv.from(f) : f, r = wide || mv ? 0.9 : 0.03; return [clamp(q[0], -r, 1 + r), clamp(q[1], -r, 1 + r)]; };
  const pathOn = (sh, t0 = 0, t1 = 1) => { ctx.beginPath(); for (let i = 0; i <= 48; i++) { const q = to(pointAt(sh, t0 + ((t1 - t0) * i) / 48)); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); } };

  /* ---------- the clip: where it is, moving through it, playing ---------- */
  let dead = false, shown = s.time, want = null, sent = null, stopAt = 0, scrubbing = false, px = 1, head = null, headAt = 0;
  const cur = () => (want != null ? want : shown);
  // A moment that was read off a picture is the very start of that picture, and a video asked for exactly that can show the
  // one before. So every move aims a few thousandths of a second later, inside the picture that is meant.
  // A move to where the last move went is only skipped when the clip is still there. It may have been played or dragged
  // somewhere else since, and then the move is made again (once, so a clip that cannot reach the spot is not asked forever).
  let again = false;
  const pump = () => {
    if (want == null || v.seeking) return;
    if (want === sent) { if (again || Math.abs(v.currentTime - want - 0.004) < 0.05) { want = null; again = false; return; } again = true; } else again = false;
    sent = want; try { v.currentTime = want + 0.004; } catch (e) { want = null; }
  };
  const seek = (t) => { want = clamp(t, lo, hi); pump(); showTime(); paint(); };
  const showTime = () => { const t = cur(); $('#trxtime').textContent = t.toFixed(2) + ' s'; if (!scrubbing) scrub.value = t; };
  const tick = () => { // a new picture is on screen
    if (dead) return;
    if (!v.paused && ((stopAt && shown >= stopAt) || shown >= hi)) v.pause();
    if (s.drag && s.drag.follow) { if (v.paused) return drop(); sample(); }
    showTime(); paint();
  };
  // One picture on or back. The aim is a quarter of the way into the next picture, never on the join. A phone does not
  // always record at the pace it says, so if the same picture is still showing afterwards, the step reaches further.
  let stepping = null, seq = 0; // seq counts the pictures that have reached the screen
  const step = (dir) => { s.touched = true; if (!v.paused) v.pause(); stepping = { dir, from: shown, tries: 0, seq, waits: 0 }; seek(cur() + dir * frame * (dir > 0 ? 1.25 : 0.75)); };
  const stepOn = () => {
    const g = stepping; if (!g || dead || want != null || v.seeking) return;
    // the new picture can reach the screen a moment after the move is reported done. Until it has, there is nothing to judge by:
    // stepping again here would jump several pictures on a slow phone.
    if (v.requestVideoFrameCallback && seq === g.seq && ++g.waits <= 10) { setTimeout(stepOn, 50); return; }
    if (Math.abs(shown - g.from) > 1e-4 || ++g.tries > 5 || !v.paused) { stepping = null; return; }
    const next = clamp((sent != null ? sent : shown) + g.dir * frame, lo, hi); if (next === sent) { stepping = null; return; } // the end of the clip
    g.seq = seq; g.waits = 0; seek(next);
  };
  const play = (fromT, until) => {
    stopAt = until || 0; v.playbackRate = s.slow ? 0.25 : 1;
    if (fromT != null) seek(fromT); else if (cur() >= hi - 0.05) seek(lo);
    v.play().catch(() => {});
  };
  v.src = o.url + '#t=' + Math.max(0.001, s.time);
  if (v.requestVideoFrameCallback) { const each = (n, meta) => { if (dead) return; seq++; shown = meta.mediaTime; tick(); v.requestVideoFrameCallback(each); }; v.requestVideoFrameCallback(each); }
  else { // older browsers: follow the clock instead of the pictures
    const loop = () => { if (dead || v.paused) return; shown = v.currentTime; tick(); requestAnimationFrame(loop); };
    v.addEventListener('play', loop); v.addEventListener('timeupdate', () => { shown = v.currentTime; tick(); });
  }
  v.addEventListener('seeked', () => { if (!v.requestVideoFrameCallback) shown = v.currentTime; pump(); tick(); if (stepping) setTimeout(stepOn, 50); });
  v.addEventListener('loadeddata', () => { measure(); tick(); });
  const playBtn = () => { const b = $('[data-tx=play]'); b.innerHTML = icon(v.paused ? PLAY : PAUSE); b.setAttribute('aria-label', v.paused ? 'Play' : 'Pause'); paint(); };
  v.addEventListener('play', playBtn); v.addEventListener('pause', playBtn); v.addEventListener('ended', playBtn);

  /* ---------- the words and buttons under the picture ---------- */
  const steps = (n) => `<div class="trx-steps" role="img" aria-label="Step ${n} of 5">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}<span>Step ${n} of 5</span></div>`;
  const panelHTML = () => {
    const d = s.d, n = (d.sync || []).length;
    const col = look.traceColor || TRACE_DEFAULT, sty = look.traceStyle || 'line', wid = look.traceWidth || 1;
    if (s.step === 'hit') return `${steps(1)}<div class="seg" role="group" aria-label="Kind of shot"><button data-tx="kind-shot" aria-pressed="${!putt}">Full Shot</button><button data-tx="kind-putt" aria-pressed="${putt}">Putt</button></div><h2>Set impact</h2>
      <p>Go to the frame where the club meets the ball. <b>Tap the ball</b>, then press Set Impact.</p>
      ${s.jumped ? '<p class="note">The app listened for the hit and jumped to it. Step a frame either way if it is off.</p>' : s.heard >= 0 && !d.a ? '<button class="btn" data-tx="hear">Jump to the Hit</button>' : ''}
      ${d.a && s.snapped ? '<p class="trx-lock"><i></i><span>The dot snapped onto the ball. Drag it, or tap again, if that is not the ball.</span></p>' : ''}
      <button class="btn trx-go" data-tx="setA" ${d.a ? '' : 'disabled'}>Set Impact</button>
      ${d.a ? '<button class="btn ghost" data-tx="clearA">Undo the Dot</button>' : '<p class="muted">The arrows move one frame. Hold one to keep moving.</p>'}`;
    if (s.step === 'land') return `${steps(2)}<h2>Set landing</h2>
      <p>${putt ? 'Play the clip and watch the ball roll. Pause where it drops or stops, <b>tap that spot</b>, then press Set Landing.' : 'Play the clip and watch the ball. Pause where it lands, <b>tap the landing spot</b>, then press Set Landing.'}</p>
      <p class="muted">Ball left the picture? Tap where it left.</p>
      <button class="btn trx-go" data-tx="setB" ${d.b ? '' : 'disabled'}>Set Landing</button>
      <p class="muted">Clip stops before the ball comes down? Tap where it was heading, then press this instead. The line will still be in flight when the clip ends.</p>
      <button class="btn" data-tx="setCut" ${d.b ? '' : 'disabled'}>The Clip Ends Before It Lands</button>
      <button class="btn ghost" data-tx="tohit">Undo Impact</button>`;
    if (s.step === 'apex') return `${steps(3)}<h2>${putt ? 'Shape the line' : 'Set apex'}</h2>
      <p>${putt ? 'A putt has no top. Play the clip and drag the three dots onto the path the ball rolled along. Each dot bends the line on its own, so it can break one way and then the other. Then press Set the Line.' : 'Drag <b>Top</b> to the highest point the ball reached, or tap that spot, then press Set Apex.'}</p>
      <button class="btn trx-go" data-tx="setM">${putt ? 'Set the Line' : 'Set Apex'}</button>
      <button class="btn ghost" data-tx="toland">Undo Landing</button>`;
    if (s.step === 'flight') return `${steps(4)}<h2>Adjust the flight</h2>
      <p>Watch the line against the ball. Drag any dot to fix the shape.${putt ? '' : ' If the ball bent on the way down, drag the small dot below Top sideways.'}</p>
      <button class="btn trx-go" data-tx="watch">${icon(PLAY)} Watch It</button>
      ${d.cam ? '<p class="trx-lock"><i></i><span>Line locked to the course. The phone moved while filming, and the line stays on its spot.</span></p>' : ''}
      <button class="btn" data-tx="next">Next: Match the Speed</button>
      <button class="btn ghost" data-tx="toapex">${putt ? 'Back to the Line' : 'Back to the Apex'}</button>
      <button class="btn ghost" data-tx="again">Start Over</button>`;
    return `${steps(5)}<h2>Match the speed</h2>${d.cut ? '<p class="note">This clip ends before the ball lands, so the line is still in flight at the end. Use Time in the Air below if it runs too fast or too slow.</p>' : ''}
      <p><b>Hold the ring</b> and keep it on the ball. The clip plays in slow motion while you hold, and the line learns the ball\u2019s speed.</p>
      <div class="row"><button class="btn grow" data-tx="tostart">Back to the Hit</button><button class="btn grow" data-tx="watch">${icon(PLAY)} Watch It</button></div>
      ${n ? `<p class="note">Speed matched to the ball at ${n === 1 ? 'one moment' : n + ' moments'}. <button class="btn ghost" data-tx="unsync" style="min-height:32px">Undo the Matching</button></p>` : ''}
      <div class="card"><div class="prow"><div class="grow">The hit<br><span class="muted">${d.t0.toFixed(2)} seconds into the clip</span></div><button class="stepper" data-tx="t0-" aria-label="The hit, one frame earlier">−</button><button class="stepper" data-tx="t0+" aria-label="The hit, one frame later">+</button></div>
        <div class="prow"><div class="grow">Time in the air<br><span class="muted">${d.dur.toFixed(1)} seconds</span></div><button class="stepper" data-tx="dur-" aria-label="Less time in the air">−</button><button class="stepper" data-tx="dur+" aria-label="More time in the air">+</button></div></div>
      <details class="card pad" data-txfold="look" ${s.fold.look ? 'open' : ''}><summary>Line Color and Style</summary><div class="col" style="margin-top:12px;gap:14px">
        <div class="trx-sw" role="group" aria-label="Line color">${Object.entries(TRACE_COLORS).map(([name, hex]) => `<button data-txcolor="${name}" aria-pressed="${col === name}" aria-label="${name}" title="${name}"><i style="background:${hex}"></i></button>`).join('')}</div>
        <div class="seg">${TRACE_STYLES.map(([id, name]) => `<button data-txstyle="${id}" aria-pressed="${sty === id}">${name}</button>`).join('')}</div>
        <div class="seg">${TRACE_WIDTHS.map(([w, name]) => `<button data-txwidth="${w}" aria-pressed="${wid === w}">${name}</button>`).join('')}</div>
        <div class="trx-opt"><span class="grow">Mark the top of the flight</span><div class="seg"><button data-txapex="0" aria-pressed="${!look.traceApex}">Off</button><button data-txapex="1" aria-pressed="${!!look.traceApex}">On</button></div></div>
        <p class="muted">Every tracer in this video shares this color and style.</p></div></details>
      ${putt ? '' : `<details class="card pad" data-txfold="dist" ${s.fold.dist || d.yd || d.ap ? 'open' : ''}><summary>Apex Height</summary><div class="col" style="margin-top:12px">
        <input type="number" inputmode="numeric" min="1" max="999" data-txap value="${d.ap || ''}" placeholder="How high it went, in feet" aria-label="How high the shot went, in feet"><p class="muted">Optional. Shown at the top of the flight when the top is marked.</p></div></details>`}
      <button class="btn ghost" data-tx="prev">Back to the Flight</button>
      <button class="btn ghost" data-tx="again">Start Over</button>`;
  };
  const marks = () => { // where the hit and the landing sit on the slider
    const d = s.d, at = (el, t, on) => { el.hidden = !on; if (on) el.style.setProperty('--at', clamp((t - lo) / (hi - lo), 0, 1)); };
    at($('#trxhit'), d.t0, !!d.a); at($('#trxland'), d.t0 + d.dur, !!d.b && !!d.m);
  };
  const refresh = () => { panel.innerHTML = panelHTML(); tidyTitles(panel); $('[data-tx=done]').disabled = !(s.d.a && s.d.m && s.d.b && (s.step === 'flight' || s.step === 'speed')); marks(); };

  /* ---------- drawing ---------- */
  const measure = () => { const w = cv.getBoundingClientRect().width; px = w > 0 ? W / w : 1; }; // picture dots per dot on the screen
  const spot = (k) => (k === 'n' ? (() => { const sh = shapeOf(s.d, map.upright); return pointAt(sh, sh.tn); })() : s.d[k]); // the Curve dot rides on the line, part of the way down
  const pos = (k) => { const q = to(spot(k)), e = 13 * px; return [clamp(q[0], e, W - e), clamp(q[1], e, H - e)]; }; // a dot dragged out of the picture waits at its edge
  const live = () => ({ ...s.d, sync: (s.drag && s.drag.sync) || s.d.sync });
  function dot(k) {
    const p = pos(k), on = !!(s.drag && s.drag.k === k), small = k === 'n', r = (small ? 5 : 7.5) * px;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 4 * px;
    ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 7); ctx.fillStyle = on ? 'rgba(253,200,47,.28)' : 'rgba(255,255,255,.16)'; ctx.fill();
    ctx.lineWidth = (small ? 1.6 : 2) * px; ctx.strokeStyle = on ? HOT() : '#FFFFFF'; ctx.stroke();
    if (!small) { ctx.shadowBlur = 0; ctx.fillStyle = on ? HOT() : '#FFFFFF'; ctx.beginPath(); ctx.arc(p[0], p[1], 1.8 * px, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  /** The dots' names, as small tags beside them. A tag that would sit on another tag or dot is left out. */
  function tags(keys) {
    if (s.drag) return;
    const taken = keys.map((k) => { const p = pos(k), e = 11 * px; return [p[0] - e, p[1] - e, p[0] + e, p[1] + e]; });
    if (head) taken.push([head[0] - 14 * px, head[1] - 14 * px, head[0] + 14 * px, head[1] + 14 * px]);
    const hits = (b) => taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]);
    ctx.save(); ctx.font = `600 ${11 * px}px system-ui,sans-serif`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    for (const k of ['a', 'm', 'b'].filter((n) => keys.includes(n))) {
      const name = putt && k === 'm' ? 'Middle' : putt && k === 'b' ? 'Stops' : NAMES[k], p = pos(k), w = ctx.measureText(name).width + 14 * px, h = 20 * px, gap = 13 * px;
      const spots = [[p[0] + gap, p[1] - h / 2], [p[0] - gap - w, p[1] - h / 2], [p[0] - w / 2, p[1] - gap - h], [p[0] - w / 2, p[1] + gap]];
      const at = spots.map(([x, y]) => [x, y, x + w, y + h]).find((b) => b[0] > 2 * px && b[2] < W - 2 * px && b[1] > 2 * px && b[3] < H - 2 * px && !hits(b));
      if (!at) continue;
      taken.push(at);
      ctx.fillStyle = 'rgba(10,14,12,.72)'; ctx.beginPath(); ctx.roundRect(at[0], at[1], w, h, h / 2); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.fillText(name, at[0] + 7 * px, at[1] + h / 2 + 0.5 * px);
    }
    ctx.restore();
  }
  /** A magnified view of the spot under the dot, drawn where the finger does not cover it. */
  function loupe(p, sh) {
    const r = 58 * px, z = 3.2, gap = 4 * px;
    let x = p[0], y = p[1] - r * 1.8;
    if (y - r < gap) { y = p[1]; x = p[0] + (p[0] < W / 2 ? 1 : -1) * r * 2.2; } // no room above: beside it
    x = clamp(x, r + gap, W - r - gap); y = clamp(y, r + gap, H - r - gap);
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
    ctx.fillStyle = '#0E1512'; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    ctx.translate(x, y); ctx.scale(z, z); ctx.translate(-p[0], -p[1]);
    if (v.videoWidth) { const k = (o.contain ? Math.min : Math.max)(W / v.videoWidth, H / v.videoHeight); try { ctx.drawImage(v, (W - v.videoWidth * k) / 2, (H - v.videoHeight * k) / 2, v.videoWidth * k, v.videoHeight * k); } catch (e) { /* the picture is not ready */ } }
    if (sh) { pathOn(sh); ctx.lineWidth = 1.2 * px; ctx.strokeStyle = 'rgba(253,200,47,.95)'; ctx.stroke(); }
    ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.lineWidth = 4 * px; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.stroke(); ctx.lineWidth = 2 * px; ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
    ctx.beginPath(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(x + dx * 5 * px, y + dy * 5 * px); ctx.lineTo(x + dx * 16 * px, y + dy * 16 * px); } // cross hairs, open in the middle so the ball stays visible
    ctx.lineWidth = 3.5 * px; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.stroke(); ctx.lineWidth = 1.5 * px; ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
    ctx.restore();
  }
  function paint() {
    if (dead) return;
    ctx.clearRect(0, 0, W, H);
    const d = s.d, t = cur(), sh = d.a && d.m && d.b && s.step !== 'hit' && s.step !== 'land' ? shapeOf(live(), map.upright) : null;
    head = null;
    const ring = (on) => { ctx.save(); ctx.beginPath(); ctx.arc(head[0], head[1], 17 * px, 0, 7); ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 5 * px; ctx.fillStyle = on ? 'rgba(253,200,47,.18)' : 'rgba(255,255,255,.1)'; ctx.fill(); ctx.lineWidth = 3 * px; ctx.strokeStyle = on ? HOT() : '#FFFFFF'; ctx.stroke(); ctx.restore(); };
    const following = !!(s.drag && s.drag.follow);
    if (sh && !v.paused) { // playing: exactly what the video will show
      const got = drawTrace(ctx, W, H, live(), t, map, look, sh);
      if (s.step === 'speed' && got && got.flying) { head = got.head; headAt = got.t; ring(following); } // on the speed step the ball keeps its ring, so it can be caught and followed
    }
    else if (sh) {
      const flying = t > d.t0 + 0.004 && t < d.t0 + d.dur - 0.004;
      // the whole path as a dotted line, then the line itself: all of it, or as far as the ball has got at this moment
      ctx.save(); ctx.setLineDash([3 * px, 6 * px]); ctx.lineCap = 'round'; ctx.lineWidth = 1.5 * px; ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 2 * px;
      pathOn(sh); ctx.stroke(); ctx.restore();
      const got = drawTrace(ctx, W, H, live(), flying ? t : Infinity, map, look, sh, t);
      if (flying && got && (s.step === 'flight' || s.step === 'speed')) { head = got.head; headAt = got.t; ring(!!(s.drag && s.drag.k === 'head')); } // the ball at this moment, ringed because it can be dragged onto the real one
      if (!(s.drag && s.drag.k === 'head') && s.step !== 'speed') { const keys = putt && d.p && d.q ? ['a', 'b', 'p', 'q', 'm'] : s.step === 'apex' || !sh.air || putt ? ['a', 'b', 'm'] : ['a', 'b', 'n', 'm']; keys.forEach(dot); tags(keys); } // the speed step is about the ring alone
    } else {
      if (d.a && d.b) { const A = to(d.a), B = to(d.b); ctx.save(); ctx.setLineDash([3 * px, 6 * px]); ctx.lineCap = 'round'; ctx.lineWidth = 1.5 * px; ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke(); ctx.restore(); }
      const keys = ['a', 'b'].filter((k) => d[k]); keys.forEach(dot); tags(keys);
    }
    if (s.drag && s.drag.loupe && !following && (s.drag.k !== 'head' || head)) loupe(s.drag.k === 'head' ? head : to(spot(s.drag.k)), sh);
  }

  /* ---------- fingers on the picture ---------- */
  const point = (ev) => { const b = cv.getBoundingClientRect(); return [((ev.clientX - b.left) / b.width) * W, ((ev.clientY - b.top) / b.height) * H]; };
  // The place on the line nearest the finger, found by sliding along the line from where the dot is. A shot filmed from
  // straight behind goes up and comes down almost the same path, and the dot must not hop from one side to the other.
  const slide = (p, sh, at) => {
    const off = (t) => { const q = to(pointAt(sh, t)); return (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2; };
    for (let st = 0.02; st > 1e-4; st /= 2) { while (at + st <= 0.99 && off(at + st) < off(at)) at += st; while (at - st >= 0.01 && off(at - st) < off(at)) at -= st; }
    return at;
  };
  const move = (p) => {
    const g = s.drag, d = s.d; if (!g) return;
    if (!g.p0) g.p0 = p; else if (far(p, g.p0) > 6 * px) g.dragged = true;
    if (g.follow) { g.at = Math.max(g.at, slide([p[0] + g.dx, p[1] + g.dy], shapeOf(d), g.at)); g.dx *= 0.9; g.dy *= 0.9; sample(); return paint(); } // the ball only goes forwards; the ring eases under the finger
    if (g.k === 'head') { g.at = slide([p[0] + g.dx, p[1] + g.dy], shapeOf(d), g.at); g.sync = withSync(d.sync, cur() - d.t0, g.at); }
    else if (g.k === 'n') { const sh = shapeOf({ ...d, k: 0 }, map.upright), q = from([p[0] + g.dx, p[1] + g.dy], true); d.k = clamp(q[0] - pointAt(sh, sh.tn)[0], -0.5, 0.5); if (Math.abs(d.k) < 0.004) d.k = 0; } // only sideways counts; near the plain line it snaps back to it
    else d[g.k] = from([p[0] + g.dx, p[1] + g.dy], g.k === 'm');
    paint();
  };
  cv.addEventListener('pointerdown', (ev) => {
    if (ev.button > 0 || s.drag) return;
    ev.preventDefault(); measure();
    const p = point(ev), d = s.d, reach = 36 * px, grab = (k) => { const q = to(spot(k)); return { k, dx: q[0] - p[0], dy: q[1] - p[1], loupe: k !== 'n' }; };
    const nearest = (keys) => keys.filter((n) => far(pos(n), p) < reach).sort((x, y) => far(pos(x), p) - far(pos(y), p))[0];
    let g = null;
    if (s.step === 'speed' && head && far(head, p) < reach * 1.4 && d.t0 + d.dur - cur() > 0.05) {
      // the ring is held: the clip plays in slow motion for as long as it is, and where the finger keeps the ring is where the ball is
      g = { k: 'head', follow: true, at: clamp(headAt, 0.005, 0.99), dx: head[0] - p[0], dy: head[1] - p[1], pts: [], sync: [] };
      s.drag = g; try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* the pointer has already gone */ }
      stopAt = Math.min(hi, d.t0 + d.dur); v.playbackRate = 0.25; v.play().catch(() => {});
      return paint();
    }
    if (!v.paused) v.pause();
    if (s.step === 'hit') { // a tap puts the dot down, and tapping again moves it; nothing moves on until Set Impact
      if (d.a && far(pos('a'), p) < reach) g = grab('a'); else { d.a = from(p); g = { k: 'a', dx: 0, dy: 0, loupe: true, placing: true }; }
    } else if (s.step === 'land') {
      const k = nearest(d.b ? ['b', 'a'] : ['a']);
      if (k) g = grab(k); else { d.b = from(p); g = { k: 'b', dx: 0, dy: 0, loupe: true, placing: true }; }
    } else if (s.step === 'apex') {
      const k = nearest(putt && d.p && d.q ? ['m', 'p', 'q', 'b', 'a'] : ['m', 'b', 'a']);
      if (k) g = grab(k); else if (putt && d.p && d.q) g = null; else { d.m = from(p, true); g = { k: 'm', dx: 0, dy: 0, loupe: true }; } // a putt's dots are dragged; a tap on empty grass moves none of them
    } else if (s.step === 'flight') {
      const air = !putt && shapeOf(d, map.upright).air, k = nearest(putt && d.p && d.q ? ['m', 'p', 'q', 'b', 'a'] : air ? ['m', 'b', 'a', 'n'] : ['m', 'b', 'a']);
      if (head && far(head, p) < reach && (!k || far(head, p) < far(pos(k), p))) g = { k: 'head', at: clamp(headAt, 0.01, 0.99), dx: head[0] - p[0], dy: head[1] - p[1], loupe: true };
      else if (k) g = grab(k);
    }
    if (!g) return;
    s.drag = g; try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* the pointer has already gone */ }
    move(p);
  });
  cv.addEventListener('pointermove', (ev) => { if (s.drag) move(point(ev)); });
  const drop = () => {
    const g = s.drag, d = s.d; if (!g) return;
    s.drag = null; s.dirty = true; s.touched = true;
    if (g.follow) { if (!v.paused) v.pause(); v.playbackRate = s.slow ? 0.25 : 1; if (g.sync.length) d.sync = g.sync; }
    else if (g.k === 'head') { if (g.sync) d.sync = g.sync; }
    else if (g.placing && g.k === 'a') s.snapped = !g.dragged && snapBall();
    refresh(); paint();
  };
  /** While the ring is being followed: note where the ball is at this moment, and keep a tidy set of those notes as the matching. */
  function sample() {
    const g = s.drag, d = s.d; if (!g || !g.follow) return;
    const sec = cur() - d.t0; if (!(sec > 0.08) || sec > d.dur - 0.05) return;
    const last = g.pts[g.pts.length - 1];
    if (last && sec - last[0] < 0.02) last[1] = Math.max(last[1], g.at); else g.pts.push([sec, g.at]);
    // a note every quarter of a second or so is plenty, and each must be further along the line than the one before
    const out = []; let at0 = 0.004, t0 = -1;
    for (const [t, a] of g.pts) if (t - t0 >= 0.25 && a > at0 + 0.012 && a < 0.985) { out.push([Math.round(t * 1000) / 1000, Math.round(a * 1e4) / 1e4]); t0 = t; at0 = a; }
    g.sync = out;
  }
  /**
   * A finger is wider than a golf ball. After a plain tap for the ball, the picture close around the tap is searched for
   * a small, round, white thing, and the dot is put on the middle of the nearest one. Returns true when it moved the dot.
   */
  function snapBall() {
    try {
      const vw = v.videoWidth, vh = v.videoHeight, d = s.d; if (!vw || !vh || !d.a) return false;
      const R = Math.max(12, Math.round(vh * 0.035)), cx = Math.round(d.a[0] * vw), cy = Math.round(d.a[1] * vh);
      const x0 = clamp(cx - R, 0, vw - 2), y0 = clamp(cy - R, 0, vh - 2), w = Math.min(2 * R + 1, vw - x0), h = Math.min(2 * R + 1, vh - y0);
      const can = document.createElement('canvas'); can.width = w; can.height = h;
      const g = can.getContext('2d', { willReadFrequently: true }); g.drawImage(v, x0, y0, w, h, 0, 0, w, h);
      const data = g.getImageData(0, 0, w, h).data, n = w * h, L = new Float32Array(n);
      let sum = 0, sq = 0;
      for (let i = 0; i < n; i++) { const l = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]; L[i] = l; sum += l; sq += l * l; }
      const mean = sum / n, sd = Math.sqrt(Math.max(0, sq / n - mean * mean)), thr = Math.max(mean + 1.8 * sd, mean + 30, 150);
      const on = new Uint8Array(n);
      for (let i = 0; i < n; i++) { const r = data[i * 4], gg = data[i * 4 + 1], b = data[i * 4 + 2]; if (L[i] > thr && Math.max(r, gg, b) - Math.min(r, gg, b) < 70) on[i] = 1; } // bright, and white rather than a colour
      const lo = Math.max(2, vh * 0.003), hi2 = vh * 0.03, tx = cx - x0, ty = cy - y0, stack = [];
      let best = null;
      for (let i = 0; i < n; i++) {
        if (on[i] !== 1) continue;
        let cnt = 0, sx = 0, sy = 0, ax = w, bx = 0, ay = h, by = 0; on[i] = 2; stack.push(i);
        while (stack.length) {
          const k = stack.pop(), x = k % w, y = (k - x) / w; cnt++; sx += x; sy += y; if (x < ax) ax = x; if (x > bx) bx = x; if (y < ay) ay = y; if (y > by) by = y;
          if (x > 0 && on[k - 1] === 1) { on[k - 1] = 2; stack.push(k - 1); } if (x < w - 1 && on[k + 1] === 1) { on[k + 1] = 2; stack.push(k + 1); }
          if (y > 0 && on[k - w] === 1) { on[k - w] = 2; stack.push(k - w); } if (y < h - 1 && on[k + w] === 1) { on[k + w] = 2; stack.push(k + w); }
        }
        const bw = bx - ax + 1, bh = by - ay + 1;
        if (ax === 0 || ay === 0 || bx === w - 1 || by === h - 1) continue; // runs out of the patch: part of something bigger
        if (bw < lo || bh < lo || bw > hi2 || bh > hi2 || bw / bh < 0.55 || bw / bh > 1.8 || cnt / (bw * bh) < 0.5) continue; // not the size or shape of a ball
        const mx = sx / cnt, my = sy / cnt, dist = Math.hypot(mx - tx, my - ty);
        if (dist <= R * 0.9 && (!best || dist < best.dist)) best = { mx, my, dist };
      }
      if (!best || best.dist < 1) return false;
      d.a = [clamp((x0 + best.mx + 0.5) / vw, 0, 1), clamp((y0 + best.my + 0.5) / vh, 0, 1)];
      return true;
    } catch (e) { return false; } // the picture could not be read: the tap stands as it is
  }
  /** The landing has been tapped, on the picture at s.landAt, and the camera's movement is known: finish the line. */
  function landed() {
    const d = s.d;
    const air = s.landAt - d.t0; d.dur = Math.round((air > 0.25 ? air : Math.max(0.3, Math.min(guess, hi - d.t0))) * 100) / 100;
    // The clip was cut before the ball came down: the flight is taken to be a little over half done when the picture
    // stops, so the line is still on its way. Time in the Air on the last step sets it exactly.
    if (s.cutShort) { const seen = Math.max(0.3, hi - d.t0); d.dur = Math.round(Math.max(seen + 0.6, seen / 0.6) * 100) / 100; d.cut = true; } else delete d.cut;
    d.m = topFor(d.a, d.b, putt, (c.w || W) / (c.vh || H)); d.k = 0; s.step = 'apex';
    const part = (k) => [d.a[0] + (d.b[0] - d.a[0]) * k, d.a[1] + (d.b[1] - d.a[1]) * k];
    if (putt) { d.p = part(0.25); d.q = part(0.75); } else { delete d.p; delete d.q; } // a putt starts as a straight line with three points to bend it
  }
  /* ---------- did the phone move? ---------- */
  let camJob = null;
  function camStart() {
    const d = s.d;
    if (s.cam === 'done' && (s.camRaw ? covers(s.camRaw, d.t0) : s.camFrom <= d.t0 && d.t0 <= s.camTo)) { d.cam = s.camRaw; return; } // already watched
    if (camJob) camJob.stop();
    s.cam = 'run'; s.camPct = 0; s.camRaw = null; delete d.cam;
    const a = Math.max(lo, d.t0 - 0.5), b = Math.min(hi, d.t0 + (putt ? 30 : 12)), job = (camJob = watchCamera(o.url, a, b, { host: root, onProgress: (k) => { s.camPct = k; const bar = $('#trxprog'); if (bar) bar.style.width = Math.round(k * 100) + '%'; } }));
    job.then((res) => {
      if (dead || camJob !== job) return;
      const cam = s.camSkip ? null : res.cam, t = s.d;
      camJob = null; s.cam = 'done'; s.camRaw = cam; s.camFrom = a; s.camTo = b; s.camSkip = false;
      // a landing tapped before the movement was known was taken as a place in its own picture: put it where that spot was at the hit
      const at = s.step === 'wait' ? s.landAt : s.step === 'land' && s.drag && s.drag.k === 'b' ? cur() : null, mv = cam && at != null && t.b ? mover(cam, t.t0, at, map.asp) : null;
      if (mv) { const q = mv.from(t.b); t.b = [clamp(q[0], -0.9, 1.9), clamp(q[1], -0.9, 1.9)]; }
      t.cam = cam; t.cv = 2;
      const was = s.step; if (was === 'wait') landed();
      refresh(); paint();
    });
  }
  cv.addEventListener('pointerup', drop); cv.addEventListener('pointercancel', drop);

  /* ---------- buttons ---------- */
  const nudge = { 't0-': -1, 't0+': 1, 'dur-': -1, 'dur+': 1 };
  const go = () => { panel.scrollTop = 0; refresh(); paint(); };
  const act = {
    cancel: () => o.onCancel(s.dirty && !!s.d.a),
    done: () => { if (s.d.a && s.d.m && s.d.b && (s.step === 'flight' || s.step === 'speed')) o.onDone(tidy(s.d)); },
    play: () => { s.touched = true; if (v.paused) play(); else v.pause(); },
    slow: () => { s.slow = !s.slow; v.playbackRate = s.slow ? 0.25 : 1; $('[data-tx=slow]').setAttribute('aria-pressed', s.slow); },
    hear: () => { s.touched = true; s.jumped = true; seek(s.heard); refresh(); },
    tohit: () => { s.step = 'hit'; s.snapped = false; delete s.d.b; delete s.d.m; delete s.d.p; delete s.d.q; delete s.d.cam; s.jumped = false; seek(s.d.t0); refresh(); },
    again: () => { s.d = { t0: 0, dur: 0, sync: [], yd: s.d.yd, ft: s.d.ft, ap: s.d.ap, putt }; s.step = 'hit'; s.snapped = false; s.dirty = true; s.jumped = false; refresh(); paint(); },
    skipcam: () => { s.camSkip = true; if (camJob) camJob.stop(); },
    // each mark is put down with a tap and kept with its own button, so nothing moves on by itself
    setA: () => {
      const d = s.d; if (!d.a) return;
      // the sound of the hit is known far more finely than one picture: when the clip is still on the picture the sound fell in, the hit is put at the sound
      const on = cur(); d.t0 = s.heard >= 0 && s.heard >= on - 0.002 && s.heard < on + frame ? Math.max(lo, s.heard - 0.006) : on;
      delete d.b; delete d.m; delete d.p; delete d.q; d.sync = []; s.cutShort = false; s.step = 'land'; s.jumped = false; s.dirty = true; camStart(); go();
    },
    clearA: () => { delete s.d.a; s.snapped = false; refresh(); paint(); },
    'kind-shot': () => { putt = false; s.d.putt = false; delete s.d.p; delete s.d.q; guess = guess0; go(); },
    'kind-putt': () => { putt = true; s.d.putt = true; guess = 3; go(); },
    setCut: () => { s.cutShort = true; act.setB(); },
    setB: () => { const d = s.d; if (!d.b) return; if (!v.paused) v.pause(); s.landAt = cur(); s.dirty = true; if (s.cam === 'run') s.step = 'wait'; else landed(); go(); },
    setM: () => { s.step = 'flight'; s.dirty = true; go(); },
    toland: () => { delete s.d.m; delete s.d.p; delete s.d.q; s.cutShort = false; s.step = 'land'; go(); },
    toapex: () => { s.step = 'apex'; go(); },
    // The step opens just after the hit, where the ring is. A clip does not always hold a picture where its pace says one
    // should be, and the move can then land on the picture before the hit, with no ring to hold: one step on fixes that.
    next: () => { s.step = 'speed'; go(); if (v.paused) { seek(Math.min(hi, s.d.t0 + frame * 1.5)); setTimeout(() => { if (!dead && s.step === 'speed' && v.paused && !s.drag && cur() <= s.d.t0 + 0.004) step(1); }, 350); } },
    prev: () => { s.step = 'flight'; go(); },
    tostart: () => { if (!v.paused) v.pause(); seek(Math.min(hi, s.d.t0 + frame * 1.5)); },
    watch: () => { play(Math.max(lo, s.d.t0 - 0.8), Math.min(hi, s.d.t0 + s.d.dur + 1.2)); },
    unsync: () => { s.d.sync = []; s.dirty = true; refresh(); paint(); },
  };
  root.addEventListener('click', (ev) => {
    const el = ev.target.closest('button'); if (!el || el.disabled || !root.contains(el)) return;
    const d = el.dataset, t = s.d;
    if (d.tx === 'jb' || d.tx === 'jf') { v.pause(); seek(clamp(cur() + (d.tx === 'jb' ? -1 : 1), lo, hi)); return; } // a long clip: the slider is coarse, so there are one second steps as well as one frame steps
    if (d.tx === 'back' || d.tx === 'fwd') { if (Date.now() - held > 600) step(d.tx === 'back' ? -1 : 1); return; } // a finger already stepped on the way down; this is for keyboards
    if (d.tx in nudge) {
      if (!v.paused) v.pause();
      if (d.tx[0] === 't') { const land = t.t0 + t.dur; t.t0 = clamp(Math.round((t.t0 + nudge[d.tx] * frame) * 1000) / 1000, lo, Math.min(hi, land - 0.2)); t.dur = Math.round((land - t.t0) * 100) / 100; seek(t.t0); } // the landing stays where it was marked
      else { t.dur = clamp(Math.round((t.dur + nudge[d.tx] * 0.1) * 100) / 100, 0.2, 20); seek(Math.min(hi, t.t0 + t.dur)); }
      s.dirty = true; refresh(); return;
    }
    if (d.tx && act[d.tx]) return act[d.tx]();
    if (d.txcolor) { look.traceColor = d.txcolor; o.onLook({ traceColor: d.txcolor }); }
    else if (d.txstyle) { look.traceStyle = d.txstyle; o.onLook({ traceStyle: d.txstyle }); }
    else if (d.txwidth) { look.traceWidth = +d.txwidth; o.onLook({ traceWidth: +d.txwidth }); }
    else if (d.txapex) { look.traceApex = d.txapex === '1'; o.onLook({ traceApex: look.traceApex }); }
    else return;
    s.fold.look = true; refresh(); paint();
  });
  // the frame arrows step once when pressed and keep stepping while held
  let held = 0, rep = 0, down = false;
  const release = () => { down = false; clearTimeout(rep); clearInterval(rep); rep = 0; };
  for (const name of ['back', 'fwd']) {
    const b = $(`[data-tx=${name}]`), dir = name === 'back' ? -1 : 1;
    b.addEventListener('pointerdown', (ev) => { if (ev.button > 0) return; held = Date.now(); release(); down = true; step(dir);
      // Holding keeps stepping. A busy phone can run this timer before it has heard that the finger lifted, which would turn one
      // tap into several steps, so the finger is checked again after the screen has had a turn to report it.
      rep = setTimeout(() => requestAnimationFrame(() => setTimeout(() => { if (down) rep = setInterval(() => { if (down) step(dir); }, 110); }, 0)), 380); });
    for (const n of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(n, release);
  }
  scrub.addEventListener('pointerdown', () => { scrubbing = true; });
  for (const n of ['pointerup', 'pointercancel', 'change']) scrub.addEventListener(n, () => { scrubbing = false; });
  scrub.addEventListener('input', () => { s.touched = true; if (!v.paused) v.pause(); seek(+scrub.value); });
  root.addEventListener('input', (ev) => { if ('txap' in ev.target.dataset) { const n = parseInt(ev.target.value, 10); s.d.ap = n > 0 ? Math.min(999, n) : 0; s.dirty = true; s.fold.dist = true; paint(); } });
  root.addEventListener('input', (ev) => { if ('txyd' in ev.target.dataset) { const n = parseInt(ev.target.value, 10); s.d.yd = n > 0 ? Math.min(999, n) : 0; s.d.ft = false; s.dirty = true; s.fold.dist = true; paint(); } });
  root.addEventListener('toggle', (ev) => { const id = ev.target.dataset && ev.target.dataset.txfold; if (id) s.fold[id] = ev.target.open; }, true);
  const keys = (ev) => {
    if (dead || !root.isConnected || (ev.target.matches && ev.target.matches('input,textarea,select'))) return;
    if (ev.key === 'ArrowLeft') step(-1); else if (ev.key === 'ArrowRight') step(1); else if (ev.key === ' ' && !(ev.target.matches && ev.target.matches('button'))) act.play(); else return;
    ev.preventDefault();
  };
  document.addEventListener('keydown', keys);
  window.addEventListener('resize', measure);

  // the hit, found by its sound: a new tracer starts there unless the user has already moved off
  if (s.heard === undefined && o.heard) o.heard.then((sec) => { if (dead) return; s.heard = sec >= lo && sec <= hi ? sec : -1; refresh(); }).catch(() => { s.heard = -1; });

  // A tracer set before the line was pinned to every movement of the picture is checked again, quietly, when it is opened.
  if (c.tr && s.d && s.d.cv !== 2 && s.cam === 'done' && !camJob) {
    const d = s.d, a = Math.max(lo, d.t0 - 0.5), b = Math.min(hi, d.t0 + (putt ? 30 : 12)), job = (camJob = watchCamera(o.url, a, b, { host: root }));
    job.then((res) => { if (dead || camJob !== job) return; camJob = null; if (s.d !== d || !res.seen) return; d.cam = res.cam; d.cv = 2; s.camRaw = res.cam; s.camFrom = a; s.camTo = b; s.dirty = true; refresh(); paint(); });
  }
  if (s.cam === 'run') { if (s.step === 'wait') s.step = 'land'; if (s.step === 'land') delete s.d.b; s.cam = ''; camStart(); } // the editor was closed part way through the check: start it again
  measure(); refresh(); showTime(); paint();
  return () => { dead = true; if (camJob) camJob.stop(); release(); s.time = cur(); s.drag = null; document.removeEventListener('keydown', keys); window.removeEventListener('resize', measure); try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) { /* already gone */ } };
}
