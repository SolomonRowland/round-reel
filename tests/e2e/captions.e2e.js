// Captions from real speech: record a voice intro of a spoken sentence, let the app listen to it,
// and build the video with the words on screen. It needs the internet once, for the engine
// that runs the speech model (from cdn.jsdelivr.net). The model itself ships with the app. Run with: npm run test:captions
// SPEECH=/path/to/speech.wav sets the sentence the fake microphone "says" (48 kHz mono wav).
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'tests/e2e/out'); mkdirSync(out, { recursive: true });
const speech = process.env.SPEECH || path.join(out, 'speech.wav');
if (!existsSync(speech)) { // made with espeak-ng when it is installed
  execFileSync('espeak-ng', ['-s', '140', '-w', speech + '.raw.wav', 'Alright, welcome to Sunday skins. We are on the first tee, it is a par four, and I am going with driver.']);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', speech + '.raw.wav', '-ar', '48000', '-ac', '1', speech]);
}
const PORT = 8773, URL = `http://localhost:${PORT}/`;
const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let browser;
try {
  await wait(800);
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-file-for-fake-audio-capture=' + speech], ...(proxy ? { proxy: { server: proxy, bypass: 'localhost' } } : {}) });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ['camera', 'microphone'], serviceWorkers: 'block', ignoreHTTPSErrors: !!proxy });
  const page = await ctx.newPage();
  await page.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; window.RR_FOLDS_OPEN = true; window.RR_NO_NOTES = true; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* no storage on a blank page */ } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const shot = (n) => page.screenshot({ path: path.join(out, n + '.png') });
  const clips = () => page.evaluate(() => JSON.parse(localStorage.getItem('round-reel-v1')).rounds[0].clips);

  await page.goto(URL); await page.click('[data-act=create]'); await page.click('[data-act=create-round]'); await page.click('[data-act=add-player]'); await page.click('[data-act=add-blank]'); await page.click('[data-holes="9"]'); await page.click('[data-go=look]');
  await page.click('[data-look-toggle=captions]'); assert.equal(await page.getAttribute('[data-look-toggle=captions]', 'aria-pressed'), 'true', 'captions are switched on in the layout');
  await page.click('[data-act=start]');
  await page.click('[data-act=side]'); await page.click('[data-act=mic]'); await page.waitForSelector('#rec');
  await page.click('#rec'); await wait(9000); await page.click('#rec');
  await page.waitForFunction(() => document.body.textContent.includes('1 intro clip'), null, { timeout: 20000 });
  await page.click('[data-go=studio]'); await page.waitForSelector('[data-act=cap-write]');
  await page.click('[data-act=cap-write]'); await shot('c1-listening');
  await page.waitForFunction(() => !document.getElementById('capmsg') && document.querySelector('[data-act=cap-write]'), null, { timeout: 300000 });
  const cap = (await clips())[0].cap;
  assert.ok(cap && cap.length, 'no words were heard: ' + (await page.locator('.warn').allTextContents()).join(' / '));
  const said = cap.map((c) => c.t).join(' ').toLowerCase();
  console.log('heard:', JSON.stringify(cap));
  assert.ok(cap.every((c) => Array.isArray(c.w) && c.w.length === c.t.split(/\s+/).length && c.w.every((x, i) => x >= c.a - 0.01 && x <= c.b + 0.01 && (!i || x >= c.w[i - 1]))), 'every word has its own time, in order, inside its line');
  // a robot voice and a small model: most words land, not all
  for (const w of ['welcome', 'first', 'driver']) assert.ok(said.includes(w), 'expected to hear "' + w + '" in: ' + said);
  // white or black, on a card or text only, set here in the Studio
  await page.click('[data-capcolor=black]'); await page.click('[data-capcard="0"]'); await wait(300);
  { const k = (await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('round-reel-v1')); return (s.rounds.find((x) => x.id === s.current) || s.rounds[0]).look; })); assert.equal(k.capColor, 'black'); assert.equal(k.capCard, false); }
  await page.click('[data-capcolor=white]'); await page.click('[data-capcard="1"]'); await wait(300);
  assert.ok(cap.every((c) => c.b > c.a && c.a >= 0 && c.b < 12), 'each caption has a sensible time');
  // the words can be fixed by hand, one caption per line
  await page.click('[data-sel="0"]'); await page.waitForSelector('[data-cap]');
  const typed = (await page.inputValue('[data-cap]')).replace(/welcome/i, 'WELCOME'); await page.fill('[data-cap]', typed);
  assert.ok((await clips())[0].cap.map((c) => c.t).join(' ').includes('WELCOME'), 'a fixed word is saved'); await shot('c2-studio-captions');
  await page.evaluate(() => { window.RR_SIZE = 720; }); await page.click('[data-act=export]');
  await page.waitForSelector('#result, .insp .warn', { timeout: 120000 });
  const b64 = await page.evaluate(async () => {
    const v = document.getElementById('result'); if (!v) return null;
    const buf = new Uint8Array(await (await fetch(v.src)).arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode(...buf.subarray(i, i + 8192)); return btoa(s);
  });
  assert.ok(b64, 'export failed: ' + (await page.textContent('.insp')));
  const file = path.join(out, 'captions.mp4'); writeFileSync(file, Buffer.from(b64, 'base64'));
  const mid = (cap[0].a + cap[0].b) / 2;
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(mid), '-i', file, '-frames:v', '1', path.join(out, 'c3-frame-caption.png')]);
  assert.deepEqual(errors, [], 'page errors');
  console.log('captions e2e passed');
} finally {
  if (browser) await browser.close();
  server.kill();
}
