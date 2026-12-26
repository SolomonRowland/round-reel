// A long take: the recording goes to storage in pieces while it is filmed, the clip reads back whole, captions are written
// a minute at a time, and the video still builds. Run with: npm run test:long
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = 8788, URL = `http://localhost:${PORT}/`, SECONDS = +process.env.RR_LONG || 75;
const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let browser;
try {
  await wait(800);
  browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', permissions: ['camera', 'microphone'] });
  const page = await ctx.newPage();
  await page.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; window.RR_FOLDS_OPEN = true; window.RR_NO_NOTES = true; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* no storage on a blank page */ } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const state = () => page.evaluate(() => { const s = JSON.parse(localStorage.getItem('round-reel-v1')); return s.draft || s.rounds.find((x) => x.id === s.current) || s.rounds[0]; });
  // what is in clip storage: the pieces of recordings, and the clips themselves
  const stored = () => page.evaluate(() => new Promise((ok) => { const q = indexedDB.open('round-reel', 1); q.onsuccess = () => { const st = q.result.transaction('clips').objectStore('clips'), k = st.getAllKeys(); k.onsuccess = () => { const v = st.getAll(); v.onsuccess = () => ok(k.result.map((key, i) => ({ key, part: /^rec-/.test(key), note: !(v.result[i] instanceof Blob) && v.result[i] ? v.result[i].parts : '', size: v.result[i] instanceof Blob ? v.result[i].size : 0 }))); }; }; }));
  const heap = () => page.evaluate(() => (performance.memory ? performance.memory.usedJSHeapSize : 0));

  await page.goto(URL); await page.click('[data-act=create]'); await page.click('[data-act=create-round]'); await page.click('[data-act=add-player]'); await page.click('[data-act=add-blank]'); await page.waitForSelector('[data-player-name="1"]');
  await page.click('[data-holes="9"]'); await page.click('[data-go=look]'); await page.waitForSelector('[data-act=start]'); await page.click('[data-look-toggle=captions]');
  await page.click('[data-act=start]'); await page.waitForSelector('[data-act=tee]'); await page.click('[data-act=tee]'); await page.waitForSelector('[data-act=camera]'); await page.click('[data-act=camera]'); await page.waitForSelector('#rec');
  const h0 = await heap();
  await page.click('#rec'); await wait(1500); if (await page.$('#count')) { await page.click('#rec'); await page.click('[data-delay="0"]'); await page.click('#rec'); }
  // partway through, the pieces are already in storage, not waiting in memory
  await wait(20000); const mid = await stored(); assert.ok(mid.filter((x) => x.part).length >= 3, 'pieces are written as it records (this browser hands them over about every five seconds): ' + mid.filter((x) => x.part).length);
  // the page still answers while it records
  const t0 = Date.now(); await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))); assert.ok(Date.now() - t0 < 1000, 'the page is responsive while recording');
  await wait((SECONDS - 20) * 1000); const h1 = await heap();
  await page.click('#rec'); await page.waitForFunction(() => /1 clip on this hole/.test(document.body.textContent), null, { timeout: 60000 });
  const r = await state(), c = r.clips[0]; assert.ok(c.dur > SECONDS - 6 && c.dur < SECONDS + 8, 'the clip is as long as the take: ' + c.dur);
  const after = await stored(), parts = after.filter((x) => x.part), note = after.find((x) => x.key === c.id);
  assert.ok(note && note.note, 'the clip is a note of its pieces, not a second copy'); assert.ok(parts.length >= SECONDS / 7 && parts.every((x) => x.key.startsWith(note.note + ':')), 'every piece belongs to the clip: ' + parts.length);
  assert.equal(parts.reduce((a, x) => a + x.size, 0), c.size, 'the pieces add up to the clip');
  if (h0 && h1) { console.log('memory while recording: ' + Math.round(h0 / 1e6) + ' MB at the start, ' + Math.round(h1 / 1e6) + ' MB at the end, clip ' + Math.round(c.size / 1e6) + ' MB'); assert.ok(h1 - h0 < Math.max(40e6, c.size * 0.5), 'the recording did not pile up in memory'); }
  // the Studio plays it, captions are worked through a minute at a time, and the video builds
  await page.click('[data-go=studio]'); await page.waitForSelector('[data-sel]'); await page.click('[data-act=cap-write]');
  const seen = new Set(); const poll = setInterval(async () => { try { const t = await page.textContent('#capmsg'); if (t) seen.add(t.replace(/\d+%/, 'N%')); } catch (e) { /* gone */ } }, 300);
  await page.waitForFunction(() => { const s = JSON.parse(localStorage.getItem('round-reel-v1')); const rr = s.rounds.find((x) => x.id === s.current); return rr && rr.clips[0] && Array.isArray(rr.clips[0].cap); }, null, { timeout: 240000 }); clearInterval(poll);
  if (SECONDS > 60) assert.ok([...seen].some((t) => /N%/.test(t)), 'a long clip reports how far through it is: ' + [...seen].join(' | '));
  await page.waitForFunction(() => !document.getElementById('capmsg'), null, { timeout: 20000 });
  await page.click('[data-sel="1"]'); await wait(1500); const dur = await page.$eval('#clipv', (v) => new Promise((ok) => { if (v.readyState >= 1) ok(v.duration); else v.onloadedmetadata = () => ok(v.duration); })); assert.ok(dur > 0, 'the joined clip plays');
  await page.evaluate(() => { window.RR_SIZE = 720; }); await page.click('[data-act=export]'); await page.waitForSelector('#result, .insp .warn', { timeout: 420000 });
  assert.ok(await page.$('#result'), 'the video was built: ' + (await page.textContent('.insp')).slice(-300));
  // deleting the clip clears its pieces too
  await page.click('[data-act=del-clip]'); await page.waitForSelector('[data-act=ask-yes]'); await page.click('[data-act=ask-yes]'); await wait(1500);
  assert.deepEqual((await stored()).map((x) => x.key.replace(/-.*/, '')), ['built'], 'only the built video is left in storage after the clip is deleted');
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  console.log('long: all checks passed, ' + c.dur.toFixed(0) + ' second take in ' + parts.length + ' pieces');
} finally {
  if (browser) await browser.close();
  server.kill();
}
