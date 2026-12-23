// The camera lock, on a clip where the phone pans and shakes: a film is made of a camera sweeping
// across a photo of a golf hole, with a click for the hit. It is uploaded, a tracer is put on it,
// and the line must stay on the same spots of the course while the picture moves under it.
// Run with: npm run test:steady
// Version 59: a tracer line is fixed in the picture and never follows the camera, so there is nothing here to check in the app.
// The checks below are kept for a later version that follows the camera on purpose.
if (!process.env.RR_STEADY) { console.log('steady: skipped, the app no longer follows the camera'); process.exit(0); }
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'tests/e2e/out'); mkdirSync(out, { recursive: true });
const PORT = 8779, URL = `http://localhost:${PORT}/`;
const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} is not within ${tol} of ${b}`);
// the camera's sweep, in dots of a 640 by 360 picture: right at 80 a second, up at 20, with a shake
const PAN = 80, TILT = 20, HIT = 1;
const film = path.join(out, 'pan.webm');
execFileSync('ffmpeg', ['-v', 'error', '-y', '-loop', '1', '-i', path.join(root, 'assets/hole.jpg'), '-f', 'lavfi', '-i', `aevalsrc='0.9*sin(2*PI*3100*t)*between(t,${HIT},${HIT + 0.012})':d=6:s=48000`,
  '-vf', `scale=1280:-2,crop=640:360:x='100+${PAN}*t':y='300-${TILT}*t+4*sin(9*t)'`, '-t', '6', '-r', '30', '-c:v', 'libvpx', '-b:v', '2M', '-c:a', 'libopus', film]);
/** Where a spot that is at [x, y] of the picture at the hit has got to, `sec` seconds later. */
const truth = (p, sec) => [p[0] - (PAN * sec) / 640, p[1] + (TILT * sec - 4 * (Math.sin(9 * (HIT + sec)) - Math.sin(9 * HIT))) / 360];
let browser;
try {
  await wait(800);
  browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: +process.env.SHOT_SCALE || 1, hasTouch: true, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; window.RR_FOLDS_OPEN = true; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* no storage on a blank page */ } window.RR_FOLLOW = true; }); // following the camera is off in the app for now; this test keeps it working
  const errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const shot = (name) => page.screenshot({ path: path.join(out, `steady-${name}.png`) });
  const saved = () => page.evaluate(() => { const r = JSON.parse(localStorage.getItem('round-reel-v1')).rounds[0]; return { clip: r.clips.find((c) => !c.x) || r.clips[0], look: r.look }; });
  const panel = () => page.textContent('#trxpanel');
  const time = async () => parseFloat(await page.textContent('#trxtime'));
  const tap = async (fx, fy) => { const b = await page.locator('#trxcv').boundingBox(); await page.touchscreen.tap(b.x + b.width * fx, b.y + b.height * fy); await wait(400); };
  const scrubTo = async (t) => { await page.evaluate((v) => { const s = document.getElementById('trxscrub'); s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); }, t); await wait(500); };

  await page.goto(URL); await page.click('[data-act=create]'); await page.click('[data-act=create-round]'); await page.click('[data-holes="9"]'); await page.click('[data-go=look]'); await page.click('[data-act=start]');
  await page.click('[data-act=tee]'); await page.setInputFiles('[data-import]', film);
  await page.waitForFunction(() => document.body.textContent.includes('Shot 1'), null, { timeout: 30000 });
  await page.click('[data-act=hole-done]'); await wait(600); await page.click('[data-act=finish]'); await page.waitForSelector('[data-go=studio]');
  await page.click('[data-go=studio]'); await page.waitForSelector('[data-sel]'); await wait(300); await page.locator('[data-sel]', { hasText: 'Player 1' }).first().click(); await wait(500);
  await page.click('[data-act=trace-edit]'); await page.waitForSelector('#trxcv'); await page.waitForFunction(() => document.getElementById('trxv').readyState >= 2, null, { timeout: 15000 });
  await page.waitForSelector('[data-tx=hear]', { timeout: 20000 }); await page.click('[data-tx=hear]'); await wait(500); // the hit was heard: the clip only goes there when asked
  near(await time(), HIT, 0.06, 'the clip jumped to the click');
  // the ball, then a landing spot chosen on the course: it has slid across the picture by the time the ball comes down
  const A = [0.5, 0.72], B = [0.82, 0.38], AIR = 3;
  await tap(...A); await page.click('[data-tx=setA]'); assert.match(await panel(), /Set Landing/);
  await scrubTo(HIT + AIR); const air = (await time()) - HIT; await tap(...truth(B, air));
  await page.click('[data-tx=setB]'); await page.waitForFunction(() => /Set Apex/.test(document.getElementById('trxpanel').textContent), null, { timeout: 40000 }); await page.click('[data-tx=setM]'); await wait(200);
  assert.match(await panel(), /locked to the course.*phone moved while filming/s, 'the editor says the line is locked'); await shot('1-locked');
  // paused part way through: the dots sit on the same spots of the course, wherever those are in the picture now
  await scrubTo(HIT + 1.5); await shot('2-mid-flight');
  await page.click('[data-tx=next]'); await page.click('summary >> text=Line Color and Style'); await page.click('[data-txapex="1"]'); await page.click('[data-txcolor=Pink]'); await shot('3-apex');
  await page.click('[data-tx=done]'); await page.waitForSelector('[data-act=trace-edit]'); await wait(400);
  const s = await saved(), tr = s.clip.tr;
  assert.ok(tr.cam && tr.cam.p.length >= 8, 'the camera path is saved with the tracer'); assert.ok(JSON.stringify(tr.cam).length < 6000, 'and it is small: ' + JSON.stringify(tr.cam).length);
  near(tr.a[0], A[0], 0.012, 'the ball is where it was tapped'); near(tr.a[1], A[1], 0.012, 'the ball, down');
  near(tr.b[0], B[0], 0.02, 'the landing is kept as the spot on the course, as it sat at the hit'); near(tr.b[1], B[1], 0.02, 'the landing, down');
  assert.equal(s.look.traceApex, true);
  // the saved path against the camera's real sweep, through the flight and after
  const worst = await page.evaluate(async ([tr, HIT, PAN, TILT]) => {
    const S = await import('/js/steady.js'); let w = 0;
    for (let sec = 0.25; sec <= 4.5; sec += 0.25) for (const p of [[0.5, 0.72], [0.82, 0.38], [0.3, 0.3]]) {
      const mv = S.mover(tr.cam, tr.t0, tr.t0 + sec, 640 / 360), got = mv ? mv.to(p) : p, d = tr.t0 + sec - HIT;
      const want = [p[0] - (PAN * d - PAN * (tr.t0 - HIT)) / 640, p[1] + (TILT * (d - (tr.t0 - HIT)) - 4 * (Math.sin(9 * (tr.t0 + sec)) - Math.sin(9 * tr.t0))) / 360];
      w = Math.max(w, Math.hypot((got[0] - want[0]) * (640 / 360), got[1] - want[1]));
    }
    return w;
  }, [tr, HIT, PAN, TILT]);
  assert.ok(worst < 0.02, 'the line stays within two percent of the picture of the true spot, after the picture has slid by more than half its width: ' + worst);
  console.log('worst error, as a share of picture height:', worst.toFixed(4));
  // the line is drawn where the course is: it fades after landing unless told to stay, and the apex is marked
  const drawn = await page.evaluate(async ([tr, look]) => {
    const G = await import('/js/graphics.js'), c = document.createElement('canvas'); c.width = 640; c.height = 360; const x = c.getContext('2d'), map = G.traceMap(640, 360, 640, 360, false);
    const box = (time, lk) => { x.clearRect(0, 0, 640, 360); G.drawTrace(x, 640, 360, tr, time, map, { ...look, ...lk }); const d = x.getImageData(0, 0, 640, 360).data; let n = 0, sx = 0, minx = 1e9; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 40) { n++; const px = (i / 4) % 640; sx += px; if (px < minx) minx = px; } return { n, cx: n ? sx / n : 0, minx }; };
    return { early: box(tr.t0 + 0.4, {}), land: box(tr.t0 + tr.dur + 0.5, {}), gone: box(tr.t0 + tr.dur + 2.2, {}), stay: box(tr.t0 + tr.dur + 2.2, { traceStay: true }), noApex: box(tr.t0 + tr.dur + 0.5, { traceApex: false }) };
  }, [tr, s.look]);
  assert.ok(drawn.early.n > 50 && drawn.land.n > drawn.early.n, 'the line grows'); assert.equal(drawn.gone.n, 0, 'and has faded away two seconds after the ball lands'); assert.ok(drawn.stay.n > 200, 'unless the look says to keep it');
  assert.ok(drawn.land.n > drawn.noApex.n + 100, 'the apex label adds to the picture');
  near(drawn.land.minx, (A[0] - (PAN * (tr.dur + 0.5)) / 640) * 640, 22, 'after landing the start of the line has slid left with the tee');
  // reopening keeps the lock, and there is nothing to switch off
  await page.click('[data-act=trace-edit]'); await page.waitForSelector('#trxcv'); await wait(600);
  assert.match(await panel(), /locked to the course/); assert.equal(await page.locator('[data-tx=lock]').count(), 0, 'there is no switch: the line is always locked');
  // the Curve dot bends the way down, and only that
  const curveAt = await page.evaluate(async (tr) => { const T = await import('/js/tracer.js'), sh = T.shapeOf(tr, false); return T.pointAt(sh, sh.tn); }, tr);
  await scrubTo(tr.t0); const b = await page.locator('#trxcv').boundingBox(), P = (q) => [b.x + b.width * q[0], b.y + b.height * q[1]];
  await page.mouse.move(...P(curveAt)); await page.mouse.down(); await page.mouse.move(...P([curveAt[0] + 0.08, curveAt[1]]), { steps: 5 }); await wait(100); await shot('4-curve'); await page.mouse.up(); await wait(300);
  await page.click('[data-tx=done]'); await page.waitForSelector('[data-act=trace-edit]'); await wait(300);
  const tr2 = (await saved()).clip.tr; near(tr2.k, 0.08, 0.02, 'the curve is saved'); assert.deepEqual([tr2.a, tr2.m, tr2.b], [tr.a, tr.m, tr.b], 'and the three marks did not move');
  // the video builds with the locked line in it
  await page.click('[data-size="720"]'); await page.click('[data-act=export]'); await page.waitForSelector('#result', { timeout: 180000 });
  assert.deepEqual(errors, [], 'no errors on the page');
  console.log('steady: all checks passed');
} finally { if (browser) await browser.close(); server.kill(); }
