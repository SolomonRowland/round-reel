// Player intro cards, end to end: fill in a player, switch the cards on, film a shot, and build a video that has them in it.
// Run with: npm run test:meet
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), out = path.join(root, 'tests/e2e/out'); mkdirSync(out, { recursive: true });
const PORT = 8792;
const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let browser;
try {
  await wait(800);
  browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, permissions: ['camera', 'microphone'], serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; window.RR_FOLDS_OPEN = true; window.RR_NO_NOTES = true; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* no storage on a blank page */ } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const shot = (n) => page.screenshot({ path: path.join(out, `meet-${n}.png`) });
  const state = () => page.evaluate(() => { const s = JSON.parse(localStorage.getItem('round-reel-v1')); return s.draft || s.rounds.find((x) => x.id === s.current) || s.rounds[0]; });

  await page.goto(`http://localhost:${PORT}/`); await page.click('[data-act=create]'); await page.click('[data-act=create-round]'); await page.click('[data-act=add-player]'); await page.click('[data-act=add-blank]'); await page.click('[data-holes="9"]');
  // each player has an About panel for the card
  await page.fill('[data-player-name="0"]', 'Dod King'); await page.click('[data-act=pabout][data-i="0"]');
  await page.fill('[data-pknown="0"]', 'Charity scrambles'); await page.fill('[data-pfun="0"]', 'Allergic to golf tees'); await page.fill('[data-pnick="0"]', 'The California King'); await page.fill('[data-pfrom="0"]', 'San Diego, California'); await page.fill('[data-hcpx="0"]', '10.5'); await page.locator('[data-hcpx="0"]').blur(); await wait(200); await shot('1-about');
  let r = await state(); assert.equal(r.players[0].known, 'Charity scrambles'); assert.equal(r.players[0].fun, 'Allergic to golf tees'); assert.equal(r.players[0].nick, 'The California King'); assert.equal(r.players[0].from, 'San Diego, California'); assert.equal(r.players[0].hcpx, 10.5); assert.equal(r.players[0].hcp, 11, 'strokes are given on the whole number');
  assert.match(await page.textContent('[data-act=pabout][data-i="0"]'), /✓/, 'the button shows the card has been filled in');
  // the layout switches them on, shows one in the preview, and picks a side
  await page.click('[data-go=look]'); await page.waitForSelector('[data-look-toggle=meet]');
  assert.equal(await page.locator('[data-preview=meet]').count(), 0, 'no Players preview until the cards are on');
  await page.click('[data-look-toggle=meet]'); await wait(300);
  assert.equal(await page.getAttribute('[data-preview=meet]', 'aria-pressed'), 'true', 'switching them on shows one'); assert.ok(await page.isVisible('[data-look-toggle=meetPhoto]')); await page.evaluate(() => window.scrollTo(0, 0)); await shot('2-preview-left');
  await page.click('[data-meetside=right]'); await wait(300); await page.evaluate(() => window.scrollTo(0, 0)); await shot('3-preview-right');
  r = await state(); assert.equal(r.look.meet, true); assert.equal(r.look.meetSide, 'right');
  await page.click('[data-look-toggle=meetPhoto]'); await wait(200); assert.equal((await state()).look.meetPhoto, false); await page.click('[data-look-toggle=meetPhoto]'); await wait(200); assert.equal((await state()).look.meetPhoto, true);
  // film one shot and open the Studio: each player has a card in the opening
  await page.click('[data-act=start]'); await page.waitForSelector('[data-act=tee]'); await page.click('[data-act=tee]'); await page.waitForSelector('[data-act=camera]'); await page.click('[data-act=camera]'); await page.waitForSelector('#rec');
  await page.click('#rec'); await wait(1500); if (await page.$('#count')) { await page.click('#rec'); await page.click('[data-delay="0"]'); await page.click('#rec'); await wait(1500); } await page.click('#rec');
  await page.waitForFunction(() => /1 clip on this hole/.test(document.body.textContent), null, { timeout: 20000 });
  await page.click('[data-go=studio]'); await page.waitForSelector('[data-sel]');
  const labels = await page.$$eval('[data-sel]', (els) => els.map((e) => e.textContent.trim()));
  assert.deepEqual(labels.slice(0, 3), ['Intro', 'Dod', 'Player'], 'the opening card, then a card for each player: ' + labels.join(', '));
  await page.click('[data-sel="1"]'); await wait(400); await shot('4-studio-card');
  // and the built video is longer by the two cards
  await page.evaluate(() => { window.RR_SIZE = 720; }); await page.click('[data-act=export]'); await page.waitForSelector('#result, .insp .warn', { timeout: 180000 });
  assert.ok(await page.$('#result'), 'the video was built: ' + (await page.textContent('.insp')).slice(-300));
  const secs = await page.$eval('#result', (v) => new Promise((ok) => { if (v.duration) ok(v.duration); else v.onloadedmetadata = () => ok(v.duration); }));
  assert.ok(secs > 4 + 8 + 0.5 && secs < 4 + 8 + 12, 'opening card, two player cards and the shot: ' + secs);
  assert.deepEqual(errors, []);
  console.log('meet: all checks passed, video ' + secs.toFixed(1) + ' seconds');
} finally { if (browser) await browser.close(); server.kill(); }
