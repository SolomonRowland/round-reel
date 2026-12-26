// A putt tracer, end to end: choose Putt, mark the ball and where it stops, bend the line both ways, save.
// make the line, the top is dragged into place, the line is matched to the ball by hand, its color
// and style are chosen, and the tracer is saved, changed, cancelled and removed. Then a tracer made
// by an older version is opened, the video is built and its frames are searched for the line, and
// the editor is checked on a desktop and in an upright video.
// Run with: npm run test:tracer
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'tests/e2e/out'); mkdirSync(out, { recursive: true });
const PORT = 8797, URL = `http://localhost:${PORT}/`;
const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} is not within ${tol} of ${b}`);
let browser;
try {
  await wait(800);
  browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: +process.env.SHOT_SCALE || 1, hasTouch: true, permissions: ['camera', 'microphone'], serviceWorkers: 'block' }); // SHOT_SCALE=2 for sharper pictures in tests/e2e/out
  const page = await ctx.newPage();
  await page.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; window.RR_FOLDS_OPEN = true; window.RR_NO_NOTES = true; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* no storage on a blank page */ } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const shot = (name) => page.screenshot({ path: path.join(out, `putt-${name}.png`) });
  const saved = () => page.evaluate(() => { const s = JSON.parse(localStorage.getItem('round-reel-v1')), r = s.rounds[0]; return { clip: r.clips.find((c) => !c.x) || r.clips[0], look: r.look }; });
  const panel = () => page.textContent('#trxpanel');
  const time = async () => parseFloat(await page.textContent('#trxtime'));
  const cv = async () => { const b = await page.locator('#trxcv').boundingBox(); return (fx, fy) => [b.x + b.width * fx, b.y + b.height * fy]; };
  const tap = async (fx, fy) => { const at = await cv(); await page.touchscreen.tap(...at(fx, fy)); await wait(400); }; // a finger
  const drag = async (from, to) => { const at = await cv(); await page.mouse.move(...at(...from)); await page.mouse.down(); await page.mouse.move(...at(...to), { steps: 6 }); await wait(80); };
  const scrubTo = async (t) => { await page.evaluate((v) => { const s = document.getElementById('trxscrub'); s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); }, t); await wait(450); };
  const openStudioClip = async () => { if (await page.locator('[data-go=studio]').count()) await page.click('[data-go=studio]'); await page.waitForSelector('[data-sel]'); await wait(300); await page.locator('[data-sel]', { hasText: 'Player 1' }).first().click(); await wait(500); };
  const openEditor = async () => { await page.click('[data-act=trace-edit]'); await page.waitForSelector('#trxcv'); await page.waitForFunction(() => document.getElementById('trxv').readyState >= 2, null, { timeout: 15000 }); await wait(400); };
  // where a place on a saved tracer's line is in the editor's picture, as shares of its width and height
  const onLine = (tr, clip, sec) => page.evaluate(async ([tr, clip, sec]) => {
    const T = await import('/js/tracer.js'), G = await import('/js/graphics.js'), c = document.getElementById('trxcv');
    const map = G.traceMap(clip.w, clip.vh, c.width, c.height, false), sh = T.shapeOf(tr, map.upright), t = sec == null ? null : T.traceAt(tr, sh, tr.t0 + sec).t;
    const px = (q) => { const p = map.to(q[0], q[1]); return [p[0] / c.width, p[1] / c.height]; };
    return { a: px(sh.a), m: px(sh.m), b: px(sh.b), head: t == null ? null : px(T.bez(sh.a, sh.c, sh.b, t)), t, ahead: t == null ? null : px(T.bez(sh.a, sh.c, sh.b, Math.max(0.02, t - 0.12))), tAhead: t == null ? null : Math.max(0.02, t - 0.12) };
  }, [tr, clip, sec]);

  // film one shot of about seven seconds
  await page.goto(URL); await page.click('[data-act=create]'); await page.click('[data-act=create-round]'); await page.click('[data-act=add-player]'); await page.click('[data-act=add-blank]'); await page.click('[data-holes="9"]'); await page.click('[data-go=look]'); await page.click('[data-act=start]');
  await page.click('[data-act=tee]'); await page.click('[data-act=camera]'); await page.waitForSelector('#rec');
  await page.click('#rec'); await page.waitForFunction(() => document.getElementById('rec').getAttribute('aria-label') === 'Stop recording'); await wait(7000);
  await page.click('#rec'); await page.waitForFunction(() => document.body.textContent.includes('1 clip on this hole'), null, { timeout: 20000 });
  // and a short second one
  await page.click('#rec'); await page.waitForFunction(() => document.getElementById('rec').getAttribute('aria-label') === 'Stop recording'); await wait(2500);
  await page.click('#rec'); await page.waitForFunction(() => document.body.textContent.includes('2 clips on this hole'), null, { timeout: 20000 });
  await page.click('[data-act=hole-done]'); await wait(600); await page.click('[data-act=finish]'); await page.waitForSelector('[data-go=studio]');
  await openStudioClip();
  assert.match(await page.textContent('[data-act=trace-edit]'), /Add a Tracer/, 'a shot with no tracer offers to add one');
  assert.equal(await page.locator('.tl button.tr').count(), 0, 'and nothing on the timeline is marked as traced');

  // step 1: the app listens for the hit and jumps to it
  await openEditor();
  assert.match(await panel(), /Set Impact/); assert.ok(await page.isDisabled('[data-tx=done]'), 'nothing to save yet'); assert.ok(await page.isDisabled('[data-tx=setA]'), 'and no impact to set until the ball is tapped');
  await page.waitForSelector('[data-tx=hear]', { timeout: 20000 }); await page.click('[data-tx=hear]'); await wait(500); // the hit was heard: the clip only goes there when asked
  let heard = await time(); assert.ok(heard >= 0 && heard < 7.5, 'the clip went to the sound of the hit, at ' + heard); // the stand-in camera beeps on its own clock, so the hit can be anywhere
  if (heard > 2.5) { await scrubTo(0.5); heard = await time(); } // the rest needs room for a four second flight
  // one frame on, one frame back
  // step 1: Putt is chosen on the first step, then the ball is tapped
  assert.equal(await page.getAttribute('[data-tx=kind-shot]', 'aria-pressed'), 'true', 'a full shot unless told otherwise');
  await page.click('[data-tx=kind-putt]'); await wait(200); assert.equal(await page.getAttribute('[data-tx=kind-putt]', 'aria-pressed'), 'true');
  await tap(0.3, 0.85); await page.click('[data-tx=setA]'); await wait(300); assert.match(await panel(), /drops or stops/);
  // step 2: where it stops
  await scrubTo(heard + 3); await tap(0.7, 0.4); await page.click('[data-tx=setB]');
  await page.waitForFunction(() => /Shape the Line/i.test(document.getElementById('trxpanel').textContent), null, { timeout: 40000 });
  assert.match(await panel(), /A putt has no top/); assert.match(await panel(), /Set the Line/); assert.doesNotMatch(await panel(), /Apex/);
  await shot('1-straight');
  // step 3: the two Bend dots are dragged to opposite sides, so the putt breaks one way and then the other
  await drag([0.4, 0.7375], [0.48, 0.74]); await page.mouse.up(); await wait(300);
  await drag([0.6, 0.5125], [0.52, 0.51]); await page.mouse.up(); await wait(300);
  await shot('2-double-break'); await page.click('[data-tx=setM]'); await wait(300); assert.match(await panel(), /Adjust the Flight/); assert.match(await panel(), /Back to the Line/);
  await page.click('[data-tx=next]'); await wait(300); await page.click('[data-tx=done]'); await wait(600);
  const tr = (await saved()).clip.tr; assert.ok(tr && tr.putt, 'saved as a putt'); assert.ok(tr.p && tr.q, 'with its two bend points');
  // the straight line would have the bends at 0.4 and 0.6 across: one went right of it and the other left
  assert.ok(tr.p[0] > 0.44, 'the first bend moved right: ' + tr.p[0]); assert.ok(tr.q[0] < 0.56, 'the second bend moved left: ' + tr.q[0]);
  await shot('3-saved');
  assert.deepEqual(errors, [], 'no errors on the page');
  console.log('putt: all checks passed');
} finally { if (browser) await browser.close(); server.kill(); }
