// Hole cards, score pop-ups and the standings bar, end to end: switch them on, film a shot, build a video.
// Run with: npm run test:moments
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), out = path.join(root, 'tests/e2e/out'); mkdirSync(out, { recursive: true });
const PORT = 8793;
const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let browser;
try {
  await wait(800);
  browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, permissions: ['camera', 'microphone'], serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* no storage on a blank page */ } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const shot = (n) => page.screenshot({ path: path.join(out, `moments-${n}.png`) });
  const state = () => page.evaluate(() => { const s = JSON.parse(localStorage.getItem('round-reel-v1')); return s.draft || s.rounds.find((x) => x.id === s.current) || s.rounds[0]; });

  await page.goto(`http://localhost:${PORT}/`); await page.click('[data-act=create]'); await page.click('[data-act=create-round]'); await page.click('[data-holes="9"]');
  await page.click('[data-go=look]'); await page.waitForSelector('[data-look-toggle=holeCards]');
  let r = await state(); assert.ok(!r.look.holeCards && !r.look.status, 'cards and the bar start off'); assert.equal(await page.getAttribute('[data-look-toggle=pops]', 'aria-pressed') ?? await page.getAttribute('[data-look-toggle=pops]', 'aria-checked'), 'true', 'pop-ups start on');
  // the standings bar previews over the Play picture
  await page.click('[data-look-toggle=status]'); await wait(300); assert.equal((await state()).look.status, true); assert.equal(await page.getAttribute('[data-preview=play]', 'aria-pressed'), 'true'); await page.evaluate(() => window.scrollTo(0, 0)); await shot('1-status');
  await page.click('[data-look-toggle=pops]'); await wait(200); assert.equal((await state()).look.pops, false); await page.click('[data-look-toggle=pops]'); await wait(300); assert.equal((await state()).look.pops, true); await page.click('[data-look-toggle=popSound]'); await wait(200); assert.equal((await state()).look.popSound, true, 'the chime switch is saved'); await page.evaluate(() => window.scrollTo(0, 0)); await shot('2-pop');
  // hole cards get a preview tab of their own, and take the place of the bar
  assert.equal(await page.locator('[data-preview=hole]').count(), 0);
  await page.click('[data-look-toggle=holeCards]'); await wait(300);
  assert.equal(await page.getAttribute('[data-preview=hole]', 'aria-pressed'), 'true'); assert.equal(await page.locator('[data-look-toggle=status]').count(), 0, 'the card carries the standings'); await page.evaluate(() => window.scrollTo(0, 0)); await shot('3-hole-card');
  await page.click('[data-look-toggle=replay]'); await wait(200); assert.equal((await state()).look.replay, true); assert.equal(await page.getAttribute('[data-preview=play]', 'aria-pressed'), 'true');
  // no channel name box any more, only a logo; the stats card and the fade are switches
  assert.equal(await page.locator('[data-look-mark]').count(), 0, 'there is no channel name box'); assert.ok(await page.locator('h2:has-text("Your Logo")').count(), 'the logo section is there');
  await page.click('[data-look-toggle=stats]'); await wait(300); assert.equal((await state()).look.stats, true); assert.equal(await page.getAttribute('[data-preview=final]', 'aria-pressed'), 'true'); await page.evaluate(() => window.scrollTo(0, 0)); await shot('3c-stats');
  await page.click('[data-look-toggle=fade]'); await wait(200); assert.equal((await state()).look.fade, true);
  // film one shot: the Studio has the card ahead of it, and the video is longer by it
  await page.click('[data-act=start]'); await page.waitForSelector('[data-act=tee]'); await page.click('[data-act=tee]'); await page.waitForSelector('[data-act=camera]'); await page.click('[data-act=camera]'); await page.waitForSelector('#rec');
  await page.click('#rec'); await wait(1500); if (await page.$('#count')) { await page.click('#rec'); await page.click('[data-delay="0"]'); await page.click('#rec'); await wait(1500); } await page.click('#rec');
  await page.waitForFunction(() => /1 clip on this hole/.test(document.body.textContent), null, { timeout: 20000 });
  await page.click('[data-go=studio]'); await page.waitForSelector('[data-sel]');
  const labels = await page.$$eval('[data-sel]', (els) => els.map((e) => e.textContent.trim()));
  assert.equal(labels[1], 'Card', 'the opening card, then the hole card: ' + labels.join(', '));
  await page.click('[data-sel="1"]'); await wait(400); await shot('4-studio-card');
  await page.click('[data-size="720"]'); await page.click('[data-act=export]'); await page.waitForSelector('#result, .insp .warn', { timeout: 180000 });
  assert.ok(await page.$('#result'), 'the video was built: ' + (await page.textContent('.insp')).slice(-300));
  const secs = await page.$eval('#result', (v) => new Promise((ok) => { if (v.duration) ok(v.duration); else v.onloadedmetadata = () => ok(v.duration); }));
  assert.ok(secs > 4 + 2.6 + 0.5 && secs < 4 + 2.6 + 12, 'opening card, hole card and the shot: ' + secs);
  // a thumbnail from the frame on show, with the words typed for it
  await page.fill('[data-thumb]', 'Birdie Fest'); await page.locator('[data-thumb]').blur(); await page.click('[data-act=thumb]'); await wait(400); assert.equal(await page.locator('#thumb').count(), 0, 'a card has no frame to use');
  await page.click('[data-sel="2"]'); await wait(1200); await page.click('[data-act=thumb]'); await page.waitForSelector('#thumb');
  const tw = await page.$eval('#thumb', (i) => new Promise((ok) => { if (i.naturalWidth) ok(i.naturalWidth + 'x' + i.naturalHeight); else i.onload = () => ok(i.naturalWidth + 'x' + i.naturalHeight); }));
  assert.equal(tw, '1280x720'); assert.equal((await state()).thumb, 'Birdie Fest'); await page.locator('#thumb').scrollIntoViewIfNeeded(); await shot('5-thumbnail');
  // a second shot on the hole: the highlight reel is offered, and is the opening card and the hole's last shot
  assert.equal(await page.locator('[data-act=export-hl]').count(), 0, 'with one shot there is nothing to cut');
  await page.click('.bar [data-go=film]'); await page.waitForSelector('[data-act=camera]'); await page.click('[data-act=camera]'); await page.waitForSelector('#rec');
  await page.click('#rec'); await wait(1500); await page.click('#rec');
  await page.waitForFunction(() => /2 clips on this hole/.test(document.body.textContent), null, { timeout: 20000 });
  await page.click('[data-go=studio]'); await page.waitForSelector('[data-act=export-hl]');
  assert.match(await page.textContent('[data-act=export-hl]'), /Build Highlights · 1 Shot/);
  await page.click('[data-act=export-hl]'); await page.waitForFunction(() => !document.querySelector('[data-act=export]') || document.querySelector('#result, .insp .warn'), null, { timeout: 5000 }); await page.waitForSelector('#result, .insp .warn', { timeout: 180000 });
  const hs = await page.$eval('#result', (v) => new Promise((ok) => { if (v.duration) ok(v.duration); else v.onloadedmetadata = () => ok(v.duration); }));
  assert.ok(hs > 4 + 0.5 && hs < secs - 2, 'shorter than the whole video: ' + hs + ' against ' + secs);
  // a longer shot can be trimmed around the sound of the hit; the fake camera may or may not give one to hear
  await page.click('.bar [data-go=film]'); await page.waitForSelector('[data-act=camera]'); await page.click('[data-act=camera]'); await page.waitForSelector('#rec');
  await page.click('#rec'); await wait(7500); await page.click('#rec');
  await page.waitForFunction(() => /3 clips on this hole/.test(document.body.textContent), null, { timeout: 20000 });
  await page.click('[data-go=studio]'); await page.waitForSelector('[data-sel="4"]'); await page.click('[data-sel="4"]'); await page.waitForSelector('[data-act=trim-hit]');
  await page.click('[data-act=trim-hit]'); await page.waitForFunction(() => /Trimmed to|could not be heard/.test(document.body.textContent), null, { timeout: 30000 });
  const said = await page.evaluate(() => (document.body.textContent.match(/Trimmed to [^.]*\.|The hit could not be heard[^.]*\./) || [''])[0]);
  const c3 = (await state()).clips[2]; assert.ok(c3.b > c3.a && c3.b <= c3.dur + 0.05 && c3.a >= 0, 'the trim stays inside the clip');
  // starring that shot gives it a slow-motion replay: a Replay part follows it, and the built video is longer by it
  assert.ok(!(await page.$$eval('[data-sel]', (els) => els.map((e) => e.textContent.trim()))).includes('Replay'));
  await page.click('[data-act=cd-star]'); await wait(500);
  const parts = await page.$$eval('[data-sel]', (els) => els.map((e) => e.textContent.trim())); assert.equal(parts[5], 'Replay', parts.join(', '));
  await page.click('[data-sel="5"]'); await wait(800); await shot('6-replay');
  await page.click('[data-act=export]'); await page.waitForFunction(() => !document.querySelector('#result'), null, { timeout: 5000 }).catch(() => {}); await page.waitForSelector('#result, .insp .warn', { timeout: 240000 });
  assert.ok(await page.$('#result'), 'the video with a replay was built: ' + (await page.textContent('.insp')).slice(-300));
  const rs = await page.$eval('#result', (v) => new Promise((ok) => { if (v.duration) ok(v.duration); else v.onloadedmetadata = () => ok(v.duration); }));
  const total = (await page.textContent('.bar .step')).match(/(\d+):(\d+)/); const want = +total[1] * 60 + +total[2];
  assert.ok(Math.abs(rs - want) < 2.5 && rs > secs + 8, 'as long as the Studio says, replay included: ' + rs + ' against ' + want);
  console.log('replay: video ' + rs.toFixed(1) + ' seconds, Studio says ' + want);
  // a birdie with the chime switched on: the built video carries the bell notes, and without the switch it does not
  const bell = async (on) => {
    await page.evaluate((on) => { const s = JSON.parse(localStorage.getItem('round-reel-v1')), r = s.rounds.find((x) => x.id === s.current) || s.rounds[0]; r.scores[0] = {}; r.players.forEach((u) => { r.scores[0][u.id] = 3; }); (r.teams || []).forEach((u) => { r.scores[0][u.id] = 3; }); r.pars = r.pars || []; r.stage = 'recap'; r.look.pops = true; r.look.popSound = on; r.look.replay = false; localStorage.setItem('round-reel-v1', JSON.stringify(s)); }, on);
    await page.reload(); await wait(800); await page.evaluate(() => { location.hash = 'studio'; }); await page.waitForSelector('[data-act=export]');
    await page.click('[data-size="720"]'); await page.click('[data-act=export]'); await page.waitForFunction(() => !document.querySelector('#result'), null, { timeout: 5000 }).catch(() => {}); await page.waitForSelector('#result, .insp .warn', { timeout: 240000 });
    assert.ok(await page.$('#result'), 'built: ' + (await page.textContent('.insp')).slice(-300));
    return page.$eval('#result', async (v) => {
      const buf = await (await fetch(v.currentSrc || v.src)).arrayBuffer(), ac = new AudioContext(), au = await ac.decodeAudioData(buf), x = au.getChannelData(0), sr = au.sampleRate, win = Math.round(sr * 0.2);
      const tone = (f, from) => { const w = 2 * Math.cos(2 * Math.PI * f / sr); let a = 0, b = 0; for (let i = from; i < from + win; i++) { const c = x[i] + w * a - b; b = a; a = c; } return Math.sqrt(Math.max(0, a * a + b * b - w * a * b)) / win; };
      let best = 0; for (let i = 0; i + win < x.length; i += win >> 1) best = Math.max(best, Math.min(tone(1046.5, i), tone(1318.5, i), tone(1568, i)));
      return best;
    });
  };
  const loud = await bell(true), quiet = await bell(false);
  console.log('chime: bell notes ' + loud.toFixed(4) + ' with the switch on, ' + quiet.toFixed(4) + ' with it off');
  assert.ok(loud > 0.004 && loud > quiet * 4, 'the chime is in the built video only when asked for: ' + loud + ' against ' + quiet);
  assert.deepEqual(errors, []);
  console.log('trim: ' + said);
  console.log('moments: all checks passed, video ' + secs.toFixed(1) + ' seconds');
} finally { if (browser) await browser.close(); server.kill(); }
