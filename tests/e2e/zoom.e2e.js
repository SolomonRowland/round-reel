// The camera's zoom. Every start is on the standard 1.0 lens, the wider 0.5 lens can never be
// filmed with, and the zoom can be changed while a clip records: by the buttons on the picture,
// by two fingers, or by the slider. Run with: npm run test:zoom
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'tests/e2e/out'); mkdirSync(out, { recursive: true });
const PORT = 8774, URL = `http://localhost:${PORT}/`;
const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let browser;
try {
  await wait(800);
  browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const open = async (phone) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, permissions: ['camera', 'microphone'], serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; window.RR_FOLDS_OPEN = true; window.RR_NO_NOTES = true; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* no storage on a blank page */ } });
    // A phone with three lenses, as an iPhone reports it: the range starts at 0.5 (the wide lens) and
    // 1 is the standard lens. What the app asks the camera for is written down in window.sent.
    if (phone) await page.addInitScript(() => {
      window.sent = [];
      const caps = MediaStreamTrack.prototype.getCapabilities, apply = MediaStreamTrack.prototype.applyConstraints;
      MediaStreamTrack.prototype.getCapabilities = function () { const c = caps.call(this); if (this.kind === 'video') c.zoom = { min: 0.5, max: 10, step: 0.1 }; return c; };
      MediaStreamTrack.prototype.applyConstraints = function (c) { const z = c && c.advanced && c.advanced[0] && c.advanced[0].zoom; if (z == null) return apply.call(this, c); window.sent.push(z); return new Promise((r) => setTimeout(r, 15)); };
    });
    const errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(URL); await page.click('[data-act=create]'); await page.click('[data-act=create-round]'); await page.click('[data-act=add-player]'); await page.click('[data-act=add-blank]'); await page.click('[data-holes="9"]'); await page.click('[data-go=look]'); await page.click('[data-act=start]');
    await page.click('[data-act=tee]'); await page.click('[data-act=camera]'); await page.waitForSelector('#rec');
    return { ctx, page, errors };
  };
  const chips = (page) => page.locator('.zooms button').allTextContents();
  const pressed = (page) => page.textContent('.zooms button[aria-pressed=true]');
  const clips = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('round-reel-v1')).rounds[0].clips);
  const pinch = (page, from, to) => page.evaluate(([a, b]) => {
    const el = document.getElementById('camcv'), box = el.getBoundingClientRect(), cx = box.left + box.width / 2, cy = box.top + box.height / 2;
    const two = (d) => [new Touch({ identifier: 1, target: el, clientX: cx - d / 2, clientY: cy }), new Touch({ identifier: 2, target: el, clientX: cx + d / 2, clientY: cy })];
    const fire = (type, list) => el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: list, targetTouches: list, changedTouches: list }));
    fire('touchstart', two(a));
    for (let i = 1; i <= 8; i++) fire('touchmove', two(a + ((b - a) * i) / 8));
    el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: two(b) }));
  }, [from, to]);

  /* ---- a phone with a 0.5 lens ---- */
  {
    const { ctx, page, errors } = await open(true);
    const sent = () => page.evaluate(() => window.sent.slice());
    assert.deepEqual(await sent(), [1], 'the camera is put on the standard 1.0 lens as it turns on');
    assert.deepEqual(await chips(page), ['1×', '2×', '3×', '5×'], 'the zoom buttons start at 1×, with nothing wider');
    assert.equal(await pressed(page), '1×');
    await page.screenshot({ path: path.join(out, 'z1-zoom-start.png') });
    // a tap glides to 2×
    await page.click('[data-zoomset="2"]'); await wait(700);
    let s = await sent(); assert.equal(s[s.length - 1], 2, 'a tap on 2× ends at 2'); assert.ok(s.length > 3 && s.every((z, i) => i === 0 || z >= s[i - 1]), 'and it glides there: ' + s.join(' '));
    assert.equal(await pressed(page), '2×');
    // zoom while a clip records: the buttons stay on the picture
    await page.click('#rec'); await page.waitForFunction(() => document.getElementById('rec').getAttribute('aria-label') === 'Stop recording'); await wait(900);
    assert.equal(await page.locator('.zooms button').count(), 4, 'the zoom buttons stay while recording');
    await page.click('[data-zoomset="3"]'); await wait(700);
    s = await sent(); assert.equal(s[s.length - 1], 3, 'zoom moves to 3× while recording'); assert.equal(await pressed(page), '3×');
    assert.equal(await page.getAttribute('#rec', 'aria-label'), 'Stop recording', 'and the clip is still recording');
    await page.screenshot({ path: path.join(out, 'z2-zoom-recording.png') });
    // two fingers on the picture: closing them to a third goes back out, but never past the standard lens
    await pinch(page, 240, 80); await wait(200);
    s = await sent(); assert.equal(s[s.length - 1], 1, 'a pinch in stops at 1.0, got ' + s[s.length - 1]); assert.equal(await pressed(page), '1×');
    await pinch(page, 100, 250); await wait(200);
    s = await sent(); assert.equal(s[s.length - 1], 2.5, 'spreading two fingers zooms in'); assert.equal(await pressed(page), '2.5×', 'the button shows the zoom in between');
    await page.click('#rec'); await page.waitForFunction(() => document.body.textContent.includes('1 clip on this hole'), null, { timeout: 20000 });
    const c = (await clips(page))[0]; assert.ok(!c.z && !c.zk, 'the lens did the zooming, so nothing is cropped later');
    // the slider cannot go under 1 either
    await page.evaluate(() => { const d = document.querySelector('[data-fold=cam]'); if (!d.open) d.querySelector('summary').click(); });
    assert.equal(await page.getAttribute('[data-camzoom]', 'min'), '1'); assert.equal(await page.getAttribute('[data-camzoom]', 'max'), '10');
    await page.locator('[data-camzoom]').evaluate((el) => { el.value = '0.5'; el.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(200);
    s = await sent(); assert.equal(s[s.length - 1], 1, 'the slider stops at 1.0'); assert.equal(await page.textContent('#zoomval'), '1.0×');
    assert.ok(s.every((z) => z >= 1 && z <= 10), 'nothing under 1.0 was ever asked of the camera: ' + s.join(' '));
    // leaving and coming back starts on the standard lens again
    await page.click('[data-zoomset="3"]'); await wait(600);
    await page.click('[data-go=home]'); await page.waitForSelector('.hero [data-act=open]'); await page.evaluate(() => { window.sent.length = 0; });
    await page.click('.hero [data-act=open]'); await page.click('[data-act=camera]'); await page.waitForSelector('#rec');
    assert.deepEqual(await sent(), [1], 'turning the camera on again starts at 1.0'); assert.equal(await pressed(page), '1×');
    assert.deepEqual(errors, [], 'page errors');
    await ctx.close();
  }

  /* ---- a camera whose zoom a web page cannot drive: the app crops, and remembers when the zoom moved ---- */
  {
    const { ctx, page, errors } = await open(false);
    assert.deepEqual(await chips(page), ['1×', '2×', '3×'], 'cropping stops at a sensible zoom');
    await page.click('#rec'); await page.waitForFunction(() => document.getElementById('rec').getAttribute('aria-label') === 'Stop recording'); await wait(1500);
    await page.click('[data-zoomset="2"]'); await wait(1800);
    await page.screenshot({ path: path.join(out, 'z3-zoom-cropped.png') });
    await page.click('#rec'); await page.waitForFunction(() => document.body.textContent.includes('1 clip on this hole'), null, { timeout: 20000 });
    const c = (await clips(page))[0];
    assert.equal(c.z, 1, 'the clip starts at 1.0'); assert.ok(c.zk && c.zk.length > 4, 'the moves are kept with the clip');
    assert.deepEqual(c.zk[0], [0, 1]); assert.equal(c.zk[c.zk.length - 1][1], 2, 'ending at 2×');
    assert.ok(c.zk[1][0] > 1.2 && c.zk[c.zk.length - 1][0] < c.zk[1][0] + 0.6, 'at the moment of the tap: ' + JSON.stringify(c.zk.slice(0, 3)));
    // the finished video zooms at the same moment
    await page.click('[data-act=hole-done]'); await wait(600); await page.click('[data-act=finish]'); await page.waitForSelector('[data-go=studio]');
    await page.click('[data-go=studio]'); await wait(300); await page.setViewportSize({ width: 1280, height: 800 });
    await page.locator('[data-sel]', { hasText: 'Player 1' }).click(); await wait(300); assert.match(await page.textContent('.pv'), /Your zoom shows in the finished video/);
    await page.evaluate(() => { window.RR_SIZE = 720; }); await page.click('[data-act=export]');
    await page.waitForSelector('#result, .insp .warn', { timeout: 120000 });
    const b64 = await page.evaluate(async () => {
      const v = document.getElementById('result'); if (!v) return null;
      const buf = new Uint8Array(await (await fetch(v.src)).arrayBuffer()); let t = ''; for (let i = 0; i < buf.length; i += 8192) t += String.fromCharCode(...buf.subarray(i, i + 8192)); return btoa(t);
    });
    assert.ok(b64, 'export failed: ' + (await page.textContent('.insp')));
    const file = path.join(out, 'zoom.mp4'); writeFileSync(file, Buffer.from(b64, 'base64'));
    for (const [n, ss] of [['z4-frame-before', 0.6], ['z5-frame-after', 2.6]]) execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(ss), '-i', file, '-frames:v', '1', path.join(out, n + '.png')]);
    assert.deepEqual(errors, [], 'page errors');
    await ctx.close();
  }
  console.log('zoom e2e passed');
} finally {
  if (browser) await browser.close();
  server.kill();
}
