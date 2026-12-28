// The opening of a round: three choices, a filmed intro for each player with their card on it, and the Profile's About Me.
// Run with: npm run test:pintro
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'tests/e2e/out'); mkdirSync(out, { recursive: true });
const PORT = 8786, URL = `http://localhost:${PORT}/`;
const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let browser;
try {
  await wait(800);
  browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', permissions: ['camera', 'microphone'] });
  const page = await ctx.newPage();
  await page.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; window.RR_FOLDS_OPEN = true; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* no storage on a blank page */ } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const shot = (n) => page.screenshot({ path: path.join(out, `pintro-${n}.png`) });
  const state = () => page.evaluate(() => { const s = JSON.parse(localStorage.getItem('round-reel-v1')); return { s, r: s.draft || s.rounds.find((x) => x.id === s.current) || s.rounds[0] }; });
  const rec = async (ms) => { await page.waitForSelector('#rec'); await page.click('#rec'); await wait(ms); await page.click('#rec'); await page.waitForFunction(() => !document.getElementById('badge') || document.getElementById('badge').hidden, null, { timeout: 20000 }); await wait(800); };

  // About Me in the Profile goes into Player 1 of a new round
  await page.goto(URL + '#settings/profile'); await page.waitForSelector('[data-prof=nick]');
  await page.fill('[data-prof=name]', 'John Doe'); await page.fill('[data-prof=nick]', 'The King'); await page.fill('[data-prof=from]', 'San Diego'); await page.fill('[data-prof=known]', 'Long drives'); await page.fill('[data-prof=fun]', 'Allergic to fairways'); await page.locator('[data-prof=fun]').blur();
  await page.setInputFiles('[data-photo="@me"]', path.join(root, 'assets/par3.jpg')); await page.waitForSelector('[data-act=crop-save]'); await page.click('[data-act=crop-save]'); await wait(400);
  assert.ok((await state()).s.profile.photo, 'the profile keeps a photo'); await shot('1-profile');
  await page.evaluate(() => { location.hash = 'home'; }); await page.click('[data-act=create]'); await page.click('[data-act=create-round]'); await page.click('[data-act=add-player]'); await page.click('[data-act=add-blank]'); await page.waitForSelector('[data-player-name="1"]');
  let { r } = await state(); const p1 = r.players[0];
  assert.deepEqual([p1.name, p1.nick, p1.from, p1.known, p1.fun], ['John Doe', 'The King', 'San Diego', 'Long drives', 'Allergic to fairways']); assert.ok(r.photos[p1.id], 'and the photo');
  await page.click('[data-holes="9"]'); await page.fill('[data-player-name="1"]', 'Sam Lee'); await page.click('[data-go=look]'); await page.waitForSelector('[data-act=start]');
  // every tracer option shows even with the tracer off
  assert.equal(await page.locator('[data-look-toggle=traceApex]').count(), 1); assert.ok(await page.locator('[data-trcolor]').count() > 3, 'the line colors show');
  // Pro Layout is there to pick, with everything on and the tracer in black
  await page.click('[data-dd=tpl] summary'); await page.click('[data-use-tpl=pro]'); await wait(400);
  ({ r } = await state()); assert.deepEqual([r.look.theme, r.look.traceColor, r.look.tracer, r.look.captions, r.look.meet, r.look.holeCards, r.look.stats, r.look.replay, r.look.music.on], ['Black', 'Black', true, true, true, true, true, true, true]);
  // photos are on and Sam has none, and nothing is typed under About for Sam: a note says so, and offers to go back or skip
  await page.click('[data-act=start]'); await page.waitForSelector('[data-act=miss-fix]'); await shot('1b-quick-note');
  const note = await page.textContent('.modal'); assert.match(note, /Player Photos|Player photos/); assert.match(note, /Sam Lee/); assert.doesNotMatch(note.split('Player intro cards')[0], /John Doe/, 'John has a photo');
  await page.click('[data-act=miss-fix]'); await page.waitForSelector('[data-player-name="1"]'); assert.equal(await page.locator('[data-pnick="1"]').count(), 1, 'Sam\u2019s About is open, ready to fill in');
  await page.click('[data-go=look]'); await page.waitForSelector('[data-act=start]'); await page.click('[data-act=start]'); await page.waitForSelector('[data-act=miss-skip]'); await page.click('[data-act=miss-skip]');
  await page.waitForSelector('[data-act=pintro]');
  // three choices open the round
  assert.deepEqual((await page.$$eval('.deck .btn', (els) => els.map((e) => e.textContent.trim()))), ['Film Round Intro', 'Film Player Intro', 'Start Hole 1', 'Add a Camera', 'Edit Players']); await shot('2-opening');
  // a clip for each player, with the card on the picture; a second take replaces the first
  await page.click('[data-act=pintro]'); await page.waitForSelector('[data-pwho]'); assert.equal(await page.locator('[data-pwho][aria-pressed=true]').count(), 1);
  assert.match(await page.textContent('.recrow'), /Film John.s Intro/i); await rec(2500); await shot('3-john');
  assert.match(await page.textContent('.deck'), /John.s Intro/i); assert.match(await page.textContent('[data-pwho][aria-pressed=true]'), /Intro filmed/i);
  await rec(2200); ({ r } = await state()); assert.equal(r.clips.filter((c) => c.pid === p1.id).length, 1, 'one intro for a player, the newest');
  await page.locator('[data-pwho]').nth(1).click(); await wait(300); assert.match(await page.textContent('.recrow'), /Film Sam.s Intro/i); await rec(2500);
  await page.click('[data-act=pintro]'); await page.waitForSelector('[data-act=side]'); assert.match(await page.textContent('[data-act=pintro]'), /2 of 2/);
  await page.click('[data-act=side]'); await rec(2000); await page.click('[data-act=tee]'); await page.waitForFunction(() => /Hole 1/.test(document.querySelector('.holehead').textContent));
  ({ r } = await state()); assert.deepEqual(r.clips.map((c) => (c.pid ? 'p' : 'r')), ['p', 'p', 'r']);
  // the Studio plays the round intro, then each player's, with no player picker on a player's intro; and the video builds
  await page.click('[data-go=studio]'); await page.waitForSelector('[data-sel]');
  const labels = await page.$$eval('[data-sel]', (els) => els.map((e) => e.textContent.trim())); assert.deepEqual(labels.slice(0, 4), ['Intro', 'Intro clip', 'John', 'Sam'], labels.join(', '));
  await page.click('[data-sel="2"]'); await wait(800); assert.doesNotMatch(await page.textContent('.insp'), /Who Hit This Shot/i); await shot('4-studio');
  await page.evaluate(() => { window.RR_SIZE = 720; }); await page.click('[data-act=export]'); await page.waitForSelector('#result, .insp .warn', { timeout: 180000 });
  assert.ok(await page.$('#result'), 'the video was built: ' + (await page.textContent('.insp')).slice(-300));
  const secs = await page.$eval('#result', (v) => new Promise((ok) => { if (v.duration) ok(v.duration); else v.onloadedmetadata = () => ok(v.duration); }));
  assert.ok(secs > 4 + 6 && secs < 4 + 12 + 4.5 + 1, 'opening card, round intro, two player intros and the head to head card: ' + secs);
  // on a computer the Studio is two columns
  await page.setViewportSize({ width: 1440, height: 900 }); await wait(500);
  const pv = await page.locator('.studio > .pv').boundingBox(), ins = await page.locator('.studio > .insp').boundingBox();
  assert.ok(ins.x > pv.x + pv.width - 2 && Math.abs(ins.y - pv.y) < 40, 'the tools sit to the right of the picture'); await shot('5-desktop');
  assert.deepEqual(errors, []);
  console.log('pintro: all checks passed, video ' + secs.toFixed(1) + ' seconds');
} finally { if (browser) await browser.close(); server.kill(); }
