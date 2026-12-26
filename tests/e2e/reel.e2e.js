// A Reel from start to finish: pick Reel, fill in the label, add one upright clip, trace it, and build the video.
// Run with: npm run test:reel
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'tests/e2e/out'); mkdirSync(out, { recursive: true });
const PORT = 8781, URL = `http://localhost:${PORT}/`;
const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const HIT = 1;
const film = (name, secs) => { const f = path.join(out, name); execFileSync('ffmpeg', ['-v', 'error', '-y', '-loop', '1', '-i', path.join(root, 'assets/par3.jpg'), '-f', 'lavfi', '-i', `aevalsrc='0.9*sin(2*PI*3100*t)*between(t,${HIT},${HIT + 0.012})':d=${secs}:s=48000`,
  '-vf', 'scale=-2:640,crop=360:640,drawbox=x=176:y=508:w=9:h=9:color=white:t=fill', '-t', String(secs), '-r', '30', '-c:v', 'libvpx', '-b:v', '1500k', '-c:a', 'libopus', f]); return f; };
const first = film('reel-a.webm', 3), second = film('reel-b.webm', 5);
let browser;
try {
  await wait(800);
  browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: +process.env.SHOT_SCALE || 1, hasTouch: true, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; window.RR_FOLDS_OPEN = true; window.RR_NO_NOTES = true; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* no storage on a blank page */ } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const shot = (name) => page.screenshot({ path: path.join(out, `reel-${name}.png`) });
  const reel = () => page.evaluate(() => JSON.parse(localStorage.getItem('round-reel-v1')).rounds.find((r) => r.reel));
  const body = () => page.textContent('body');
  const tap = async (fx, fy) => { const b = await page.locator('#trxcv').boundingBox(); await page.touchscreen.tap(b.x + b.width * fx, b.y + b.height * fy); await wait(400); };
  // where the label sits in a 720 by 1280 picture, and how much of it is painted
  const label = () => page.evaluate(async () => {
    const r = JSON.parse(localStorage.getItem('round-reel-v1')).rounds.find((x) => x.reel), E = await import('/js/engine.js'), G = await import('/js/graphics.js');
    const c = document.createElement('canvas'); c.width = 720; c.height = 1280; const x = c.getContext('2d'), R = G.drawBoard(x, 720, 1280, E.boardModel(r, 0, r.look, 1, 'p1', r.clips[0]), r.look, {});
    const d = x.getImageData(0, 0, 720, 1280).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++;
    return { ...R, n };
  });

  // the first question: a full round or a Reel
  await page.goto(URL); await page.click('[data-act=create]'); await page.waitForSelector('[data-act=create-reel]');
  assert.ok(await page.isVisible('[data-act=create-round]') && await page.isVisible('[data-act=create-reel]'), 'a new video asks: Full Round or Reel'); await shot('1-choice');
  await page.click('[data-act=create-round]'); await page.waitForSelector('[data-dd=format]'); // Full Round opens the round setup
  await page.goBack(); await page.waitForSelector('[data-act=create]'); await page.click('[data-act=create]'); await page.waitForSelector('[data-act=create-reel]'); // back is Home, and the choice is a sheet over it
  await page.click('[data-act=create-reel]'); await page.waitForSelector('[data-rtag=name]');
  assert.ok(await page.locator('#frame.tall').count(), 'a Reel starts upright');
  await page.fill('[data-rtag=name]', 'Sam Player'); await page.fill('[data-rtag=course]', 'Edgebrook, Sandwich IL'); await page.fill('[data-rtag=hole]', '3'); await page.fill('[data-rtag=yards]', '140'); await page.click('[data-rpar="5"]'); await page.selectOption('[data-rtag=club]', '8i');
  await wait(300); await shot('2-setup');
  await page.click('[data-act=reel-start]'); await page.waitForSelector('[data-import]', { state: 'attached' });
  let r = await reel();
  assert.equal(r.look.shape, 'tall'); assert.equal(r.look.tracer, true); assert.deepEqual(r.tag, { name: 'Sam Player', course: 'Edgebrook, Sandwich IL', hole: 3, par: 5, yards: 140, club: '8i' });
  assert.match(await body(), /SAM PLAYER · HOLE 3 · PAR 5 · 140 YDS/); assert.equal(await page.locator('[data-act=reel-done]').count(), 0, 'no tracer step before there is a clip');
  assert.equal(await page.locator('[data-act=hole-done]').count() + await page.locator('[data-score]').count(), 0, 'no scores on a Reel');
  // one recording: a second take replaces the first
  await page.setInputFiles('[data-import]', first); await page.waitForFunction(() => document.body.textContent.includes('Shot 1'), null, { timeout: 30000 });
  await page.setInputFiles('[data-import]', second); await page.waitForFunction(() => document.body.textContent.includes('Shot filmed, 0:05'), null, { timeout: 30000 });
  r = await reel(); assert.equal(r.clips.length, 1, 'only the last take is kept'); assert.equal(r.clips[0].club, '8i'); await shot('3-filmed');
  // straight to the tracer
  await page.click('[data-act=reel-done]'); await page.waitForSelector('#trxcv'); await page.waitForFunction(() => document.getElementById('trxv').readyState >= 2, null, { timeout: 15000 });
  await page.waitForSelector('[data-tx=hear]', { timeout: 20000 }); await wait(300); // the hit was heard, and is offered, but the clip stays where it is
  await tap(0.52, 0.815); // a finger's width off the ball: the dot snaps onto it
  assert.match(await page.textContent('#trxpanel'), /snapped onto the ball/); await page.click('[data-tx=setA]'); await tap(0.6, 0.45); await page.click('[data-tx=setB]'); await page.waitForFunction(() => /Set Apex/.test(document.getElementById('trxpanel').textContent), null, { timeout: 40000 }); await page.click('[data-tx=setM]');
  await page.waitForFunction(() => /Adjust the Flight/.test(document.getElementById('trxpanel').textContent), null, { timeout: 40000 }); await shot('4-tracer');
  await page.click('[data-tx=done]'); await page.waitForSelector('[data-act=export]'); await wait(500);
  r = await reel(); assert.ok(r.clips[0].tr, 'the tracer is saved'); assert.equal(r.done, true);
  assert.ok(Math.abs(r.clips[0].tr.a[0] - 180.5 / 360) < 0.008 && Math.abs(r.clips[0].tr.a[1] - 512.5 / 640) < 0.008, 'the line starts on the middle of the ball: ' + r.clips[0].tr.a);
  assert.match(await body(), /Your Reel/); assert.equal(await page.locator('[data-sel]').count(), 1, 'the timeline is the one shot: no opening card, no scorecards');
  let L = await label(); assert.ok(L.n > 3000 && L.x > 200 && L.x + L.w > 660 && L.y < 60 && L.h < 260, 'the label is a small tag in the top right corner: ' + JSON.stringify(L)); await shot('5-studio');
  // the label can be changed in the Studio, and emptied
  await page.click('summary >> text=Label'); await page.fill('[data-rtag=course]', 'Pebble Creek'); await wait(200);
  assert.equal((await reel()).tag.course, 'Pebble Creek');
  for (const f of ['name', 'course', 'hole', 'yards']) await page.fill(`[data-rtag=${f}]`, ''); await page.click('[data-rpar="0"]'); await wait(300);
  await page.selectOption('[data-cdclub]', ''); await wait(300);
  L = await label(); assert.equal(L.n, 0, 'an empty label draws nothing'); await page.fill('[data-rtag=name]', 'Sam Player'); await page.click('[data-rpar="4"]'); await wait(300); assert.ok((await label()).n > 1000);
  // the Rounds tab lists it as a Reel, and opening it comes back to the Studio
  await page.click('[data-go=home]'); await page.waitForSelector('[data-act=create]'); assert.match(await body(), /Reel/); assert.match(await body(), /Tracer added/); assert.doesNotMatch(await body(), /Round in progress|Ready to build/); await shot('6-home');
  await page.click('[data-act=open]'); await page.waitForSelector('[data-act=export]');
  // build: an upright video of the clip's length
  await page.evaluate(() => { window.RR_SIZE = 720; }); await page.click('[data-act=export]'); await page.waitForSelector('#result', { timeout: 180000 });
  const v = await page.evaluate(() => new Promise((res) => { const e = document.getElementById('result'); const go = () => res({ w: e.videoWidth, h: e.videoHeight, d: e.duration }); if (e.readyState) go(); else e.onloadedmetadata = go; }));
  assert.ok(v.h > v.w, 'the video is upright: ' + v.w + ' by ' + v.h); assert.ok(Math.abs(v.d - 5) < 0.6, 'and is just the shot, ' + v.d + ' seconds');
  // deleting the clip goes back to filming
  await page.click('[data-act=del-clip]'); await page.click('[data-act=ask-yes]'); await page.waitForSelector('[data-import]', { state: 'attached', timeout: 10000 });
  assert.equal((await reel()).clips.length, 0);
  assert.deepEqual(errors, [], 'no errors on the page');
  console.log('reel: all checks passed');
} finally { if (browser) await browser.close(); server.kill(); }
