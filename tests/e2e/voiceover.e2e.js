// Voiceover in the Studio: record over a clip and over a card, hear it in the built video, and remove it.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../..', import.meta.url));
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = 8796, server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let browser;
try {
  await wait(800); browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2, permissions: ['camera', 'microphone'], serviceWorkers: 'block' }); const page = await ctx.newPage();
  await page.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; window.RR_NO_NOTES = true; window.RR_FOLDS_OPEN = true; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) {} });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const st = () => page.evaluate(() => { const S = JSON.parse(localStorage.getItem('round-reel-v1')); return S.rounds[S.rounds.length - 1]; });
  await page.goto(`http://localhost:${PORT}/`); await page.click('[data-act=create]'); await page.click('[data-act=create-round]');
  await page.fill('[data-player-name="0"]', 'Solomon Rowland'); await page.click('[data-holes="custom"]'); for (let i = 0; i < 17; i++) { if (!(await page.locator('[data-act=holes-step][data-d="-1"]:not([disabled])').count())) break; await page.click('[data-act=holes-step][data-d="-1"]'); }
  await page.click('[data-go=look]'); await wait(300);
  await page.click('[data-act=start]'); await wait(500); await page.click('[data-act=tee]'); await page.click('[data-act=camera]'); await page.waitForSelector('#rec');
  for (let k = 0; k < 2; k++) { await page.click('#rec'); await wait(2300); await page.click('#rec'); await wait(1500); }
  await page.click('[data-act=hole-done]'); await wait(800);
  for (let k = 0; k < 3 && !/final|studio/.test(await page.evaluate(() => location.hash)); k++) { const b = await page.$('[data-act=finish], [data-act=end-round], [data-act=ask-yes], .modal .btn.primary'); if (b) { await b.click(); await wait(700); } }
  await page.evaluate(() => { location.hash = 'studio'; }); await wait(1500);
  const labels = await page.$$eval('[data-sel]', (b) => b.map((x) => x.textContent.trim())); assert.deepEqual(labels, ['Intro', 'Shot 1', 'Shot 2', 'Recap', 'Final']);
  const build = async () => { await page.evaluate(() => { window.RR_SIZE = 720; }); await page.click('[data-act=export]'); await page.waitForSelector('#result', { timeout: 120000 });
    return page.evaluate(async () => { const b = await (await fetch(document.getElementById('result').src)).blob(), buf = await new OfflineAudioContext(1, 48000, 48000).decodeAudioData(await b.arrayBuffer()), d = buf.getChannelData(0), out = []; for (let s = 0; s + 0.5 <= buf.duration; s += 0.5) { let e = 0; const a = Math.floor(s * buf.sampleRate), z = Math.floor((s + 0.5) * buf.sampleRate); for (let i = a; i < z; i++) e += d[i] * d[i]; out.push(Math.round(Math.sqrt(e / (z - a)) * 1000)); } return out.join(' '); }); };
  // music off, so the cards are silent
  await page.evaluate(() => { const b = document.querySelector('[data-act=music-on][aria-pressed=true]'); if (b) b.click(); }); await wait(300);
  const quiet = (await build()).split(' ').map(Number);
  assert.ok(quiet.slice(-8).every((v) => v < 5), 'with no music the final card is silent: ' + quiet.join(' '));
  // a voiceover on the first shot: the clip plays without its sound while the microphone records
  await page.click('[data-sel="1"]'); await wait(800);
  assert.equal(await page.textContent('[data-act=vo-rec]'), 'Record a Voiceover');
  await page.click('[data-act=vo-rec]'); await wait(1800);
  assert.match(await page.textContent('#vobtn'), /^Stop \u00b7 0:0[12]$/); assert.equal(await page.$eval('#clipv', (v) => v.muted + ' ' + !v.paused), 'true true', 'the clip plays muted while recording');
  await page.click('[data-act=vo-rec]'); await wait(1200);
  let vo = (await st()).vo; assert.equal(Object.keys(vo).length, 1); assert.ok(Object.values(vo)[0].dur > 1 && Object.values(vo)[0].dur < 3, JSON.stringify(vo));
  assert.equal(await page.textContent('#vobtn'), 'Record Again'); assert.ok(await page.$eval('#vo', (a) => !!a.src), 'it can be played back'); assert.equal(await page.$eval('#clipv', (v) => v.muted), false);
  // and one on the final card
  await page.click(`[data-sel="${labels.length - 1}"]`); await wait(600); await page.click('[data-act=vo-rec]'); await wait(2500); await page.click('[data-act=vo-rec]'); await wait(1200);
  vo = (await st()).vo; assert.ok(vo.final && vo.final.dur > 2, JSON.stringify(vo));
  const loud = (await build()).split(' ').map(Number);
  assert.ok(loud.filter((v, i) => i >= loud.length - 14 && v > 40).length >= 4, 'the voiceover is heard over the final card: ' + loud.join(' '));
  // removing it deletes the recording
  await page.click('[data-act=vo-del]'); await page.waitForSelector('.modal'); await page.click('.modal .btn.primary, .modal [data-act=ask-yes]'); await wait(600);
  vo = (await st()).vo; assert.ok(!vo.final && Object.keys(vo).length === 1, JSON.stringify(vo));
  assert.deepEqual(errors, []);
  console.log('voiceover: all checks passed');
} finally { if (browser) await browser.close(); server.kill(); }
