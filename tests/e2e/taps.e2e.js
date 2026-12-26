// A touch screen sweep: on every screen, every choice is tapped once and must become selected
// and light up. Run with: npm run test:taps
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = 8769;
const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let browser, taps = 0;
try {
  await wait(800);
  browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, permissions: ['camera', 'microphone'], serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; window.RR_FOLDS_OPEN = true; window.RR_NO_NOTES = true; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* no storage on a blank page */ } }); // these runs cover the app itself, with sign in off
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  /** Tap every unselected choice once. Each must end up selected, and must have lit up. */
  async function sweep(name) {
    await page.evaluate(() => document.querySelectorAll('#app details').forEach((d) => { d.open = true; })); await wait(80); // folded sections are swept too
    const keys = await page.$$eval('#app button[aria-pressed="false"]:not(#rec)', (els) => els.filter((b) => b.getClientRects().length).map((b) => JSON.stringify(b.dataset)));
    for (const key of [...new Set(keys)]) {
      const find = (k) => [...document.querySelectorAll('#app button')].find((b) => JSON.stringify(b.dataset) === k);
      await page.waitForFunction(() => !document.getElementById('capmsg'), null, { timeout: 180000 }); // captions being written in the background redraw the page when they finish
      await page.evaluate(() => document.querySelectorAll('#app details').forEach((d) => { d.open = true; })); // a dropdown shuts after each pick
      const before = await page.evaluateHandle(find, key);
      if (!(await before.evaluate((b) => !!b && b.getAttribute('aria-pressed') === 'false'))) continue; // an earlier tap changed the screen
      try { await before.asElement().scrollIntoViewIfNeeded(); } catch (e) { continue; } // the page was redrawn between finding the button and tapping it
      await before.asElement().tap(); taps++;
      const after = await page.evaluate((k) => { const b = [...document.querySelectorAll('#app button')].find((x) => JSON.stringify(x.dataset) === k); return b ? { pressed: b.getAttribute('aria-pressed'), lit: b.classList.contains('lit') } : null; }, key);
      if (await page.locator('[data-act=note-ok]').count()) { await page.tap('[data-act=note-ok]'); taps++; } // a notice, such as the tracer one
      if (!after) continue; // the tap removed the button, for example by leaving the screen
      assert.equal(after.pressed, 'true', `${name}: one tap did not select ${key}`);
      assert.ok(after.lit, `${name}: ${key} did not light up`);
    }
  }
  // a page can be redrawn under a tap by work that finishes in the background, such as captions: the tap is then made on the new page
  const tap = async (sel) => { try { await page.locator(sel).first().scrollIntoViewIfNeeded(); } catch (e) { await wait(300); await page.locator(sel).first().scrollIntoViewIfNeeded(); } await page.tap(sel); taps++; await wait(60); };
  const openFormat = async () => { if (!(await page.$eval('[data-dd=format]', (d) => d.open))) await tap('[data-dd=format] summary'); }; // the format list is a dropdown

  await page.goto(`http://localhost:${PORT}/`);
  await tap('[data-act=create]'); assert.ok(await page.isVisible('[data-act=create-reel]'), 'Create a video asks Full Round or Reel in one tap'); await tap('[data-act=create-round]'); assert.ok(await page.isVisible('[data-dd=format]'), 'Full Round opens setup in one tap');
  assert.equal(await page.locator('[data-player-name]').count(), 1, 'a new round starts with one player'); await tap('[data-act=add-player]'); await tap('[data-act=add-blank]');
  await tap('[data-teams="1"]'); await sweep('setup');
  await openFormat(); await tap('[data-format=custom]'); await tap('[data-cscore=points]'); await sweep('custom');
  if (!(await page.$('[data-cscore]'))) { await openFormat(); await tap('[data-format=custom]'); }
  await tap('[data-cscore=par]'); await tap('[data-cscore=points]');
  const pts = await page.textContent('.num'); await tap('[data-cpoint][data-d="1"]');
  assert.notEqual(await page.textContent('.num'), pts, 'a points stepper works in one tap');
  await tap('[data-act=add-player]'); await tap('[data-act=add-blank]'); assert.equal(await page.locator('[data-player-name]').count(), 3, 'Add a player works in two taps');
  await openFormat(); await tap('[data-format=stroke]'); await tap('[data-teams="0"]');
  await tap('[data-go=look]'); assert.ok(await page.isVisible('[data-look-style]'), 'Next opens the design screen in one tap');
  await sweep('design'); await sweep('design, second pass');
  await tap('[data-look-toggle=recap]'); if ((await page.getAttribute('[data-look-toggle=recap]', 'aria-pressed')) === 'false') await tap('[data-look-toggle=recap]');
  await tap('[data-act=start]'); await page.waitForSelector('[data-act=tee]');
  await tap('[data-act=tee]'); await page.waitForSelector('[data-act=camera]');
  await tap('[data-act=camera]'); await page.waitForSelector('#rec');
  await sweep('filming');
  const score = await page.textContent('.prow .num'); await tap('[data-score][data-d="1"]');
  assert.equal(+(await page.textContent('.prow .num')), +score + 1, 'a score stepper works in one tap');
  await tap('#rec'); await page.waitForSelector('#badge:not([hidden])', { timeout: 8000 }).catch(async () => { await page.waitForSelector('#count'); });
  assert.equal(await page.getAttribute('#rec', 'aria-pressed'), 'true', 'record starts in one tap');
  if (await page.$('#count')) { await tap('#rec'); await tap('[data-delay="0"]'); await tap('#rec'); }
  await wait(1200); await tap('#rec');
  await page.waitForFunction(() => /1 clip on this hole/.test(document.body.textContent), null, { timeout: 20000 });
  await tap('[data-act=hole-done]'); await page.waitForSelector('[data-act=next]');
  await tap('[data-act=next]'); await page.waitForSelector('[data-act=hole-done]');
  await tap('[data-go=studio]'); await page.waitForSelector('[data-sel]');
  await sweep('studio');
  await page.waitForFunction(() => !document.getElementById('capmsg'), null, { timeout: 180000 }); await wait(500); // captions switched on by the sweep finish before the Studio is left
  // settings: every row opens its page in one tap, and the choices on each page take one tap
  await page.goto(`http://localhost:${PORT}/#settings`); await page.waitForSelector('.srow');
  for (const pg of ['profile', 'rounds', 'mic', 'look', 'help', 'version', 'storage']) {
    await tap(`[data-go="settings/${pg}"]`); await page.waitForFunction((x) => location.hash === '#settings/' + x && !document.querySelector('[data-go="settings/profile"]'), pg);
    await sweep('settings ' + pg);
    await tap('[data-go=settings]'); await page.waitForSelector('[data-go="settings/profile"]');
  }
  assert.deepEqual(errors, [], 'page errors');
  console.log(`tap sweep passed: ${taps} taps, each worked the first time`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
