// Voice only recordings: talk over the opening card and over the final scorecard, with no picture
// recorded, and build the video. Run with: npm run test:voice
import { createRequire } from 'node:module';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'tests/e2e/out'); mkdirSync(out, { recursive: true });
const PORT = 8772, URL = `http://localhost:${PORT}/`;
const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let browser;
try {
  await wait(800);
  browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera', 'microphone'], serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; window.RR_FOLDS_OPEN = true; window.RR_NO_NOTES = true; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* no storage on a blank page */ } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const shot = (n) => page.screenshot({ path: path.join(out, n + '.png') });
  const clips = () => page.evaluate(() => { const s = JSON.parse(localStorage.getItem('round-reel-v1')); return (s.rounds[0] || { clips: [] }).clips; });

  // an external microphone is chosen in Settings and then used for recording
  await page.goto(URL); await page.click('.gear'); await page.click('[data-go="settings/mic"]'); await page.waitForSelector('[data-act=mic-find]');
  await page.click('[data-act=mic-find]'); await page.waitForSelector('[data-mic]:nth-child(2)');
  const micLabel = await page.textContent('[data-mic] >> nth=-1'); await page.click('[data-mic] >> nth=-1');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('round-reel-v1')).profile.micName), micLabel, 'the chosen microphone is remembered'); await shot('v0-microphones');
  await page.click('[data-go=settings]'); assert.ok((await page.textContent('[data-go="settings/mic"]')).includes(micLabel), 'the Settings row names the microphone'); await page.click('[data-go=home]'); await page.click('[data-act=create]'); await page.click('[data-act=create-round]'); await page.click('[data-act=add-player]'); await page.click('[data-act=add-blank]'); await page.click('[data-holes="9"]');
  await page.click('[data-go=look]'); await page.click('[data-act=start]');
  // a voice intro: the microphone alone, no camera
  await page.click('[data-act=side]'); await page.click('[data-act=mic]'); await page.waitForSelector('#rec');
  assert.match(await page.textContent('#app'), /Voice only\. The opening card shows while you talk/, 'the screen says no picture is recorded');
  assert.equal(await page.locator('[data-camzoom]').count(), 0, 'there is no zoom for a voice recording'); assert.ok((await page.textContent('#caminfo')).includes('Sound from ' + micLabel), 'the chosen microphone is the one in use'); await shot('v1-voice-intro');
  await page.click('#rec'); await wait(6000); await page.click('#rec');
  await page.waitForFunction(() => document.body.textContent.includes('1 intro clip'), null, { timeout: 20000 });
  let cs = await clips(); assert.equal(cs.length, 1); assert.ok(cs[0].au, 'it is kept as a voice recording'); assert.ok(cs[0].dur > 5 && cs[0].dur < 8, 'about six seconds long, got ' + cs[0].dur);
  // the camera comes back for the golf
  await page.click('[data-act=tee]'); await page.click('[data-act=camera]'); await page.waitForSelector('#rec');
  assert.equal(await page.locator('[data-act=mic]').count(), 0, 'voice only is not offered for golf shots');
  await page.click('#rec'); await wait(2200); await page.click('#rec'); await page.waitForFunction(() => document.body.textContent.includes('1 clip on this hole'), null, { timeout: 20000 });
  cs = await clips(); assert.ok(!cs[1].au && cs[1].w > 0, 'the golf shot has a picture');
  await page.click('[data-act=hole-done]'); await wait(600); await page.click('[data-act=finish]'); await page.waitForSelector('[data-act=outro]');
  // a voice closing over the final scorecard
  await page.click('[data-act=outro]'); await page.click('[data-act=mic]'); await page.waitForSelector('#rec');
  await page.click('#rec'); await wait(3000); await page.click('#rec'); await page.waitForFunction(() => document.body.textContent.includes('Closing voice recorded'), null, { timeout: 20000 });
  await shot('v2-voice-closing'); await page.click('[data-act=outro-done] >> nth=1'); await page.waitForSelector('[data-go=studio]');
  await page.click('[data-go=studio]'); await wait(300); await page.setViewportSize({ width: 1280, height: 800 });
  const labels = await page.locator('[data-sel]').allTextContents();
  assert.deepEqual(labels, ['Voice', 'Player 1', 'Recap', 'Final'], 'the opening card rides on the voice intro, and the scorecard on the voice closing');
  await page.click('[data-sel="0"]'); await wait(400); assert.match(await page.textContent('.insp'), /Trim This Voice Recording/); await shot('v3-studio-voice');
  await page.evaluate(() => { window.RR_SIZE = 720; }); await page.click('[data-act=export]');
  await page.waitForSelector('#result, .insp .warn', { timeout: 120000 });
  const b64 = await page.evaluate(async () => {
    const v = document.getElementById('result'); if (!v) return null;
    const buf = new Uint8Array(await (await fetch(v.src)).arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode(...buf.subarray(i, i + 8192)); return btoa(s);
  });
  assert.ok(b64, 'export failed: ' + (await page.textContent('.insp')));
  const file = path.join(out, 'voice.mp4'); writeFileSync(file, Buffer.from(b64, 'base64'));
  const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]).toString());
  const dur = +probe.format.duration;
  // voice intro 6 + shot 2 + recap 4.5 + closing 10 (the scorecard and winner need that long) = about 22.5 seconds
  assert.ok(dur > 20 && dur < 26, 'unexpected length ' + dur);
  // the fake microphone beeps, so the voice is there if the opening seconds are not silent
  const vol = (ss) => +spawnSync('ffmpeg', ['-hide_banner', '-ss', String(ss), '-t', '3', '-i', file, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr.match(/max_volume: (-?[\d.]+) dB/)[1];
  assert.ok(vol(1) > -40, 'the voice intro should be heard, got ' + vol(1) + ' dB'); assert.ok(vol(dur - 9.5) > -40, 'the voice closing should be heard, got ' + vol(dur - 9.5) + ' dB');
  for (const [n, ss] of [['v4-frame-intro', 3], ['v5-frame-closing', dur - 8], ['v6-frame-winner', dur - 1]]) execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(ss), '-i', file, '-frames:v', '1', path.join(out, n + '.png')]);
  assert.deepEqual(errors, [], 'page errors');
  console.log('voice e2e passed:', dur.toFixed(1), 'seconds, intro', vol(1), 'dB, closing', vol(dur - 9.5), 'dB');
} finally {
  if (browser) await browser.close();
  server.kill();
}
