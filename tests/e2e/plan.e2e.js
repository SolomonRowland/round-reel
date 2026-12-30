// Viewing the app as the Free plan: what Free leaves out is tagged and says so, and switching back to Pro unlocks it.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), PORT = 8796, URL = `http://localhost:${PORT}/`;
const out = path.join(root, 'tests/e2e/out');
const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await wait(900);
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', permissions: ['camera', 'microphone'] });
  await ctx.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; window.RR_NO_NOTES = true; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* a blank page */ } });
  const page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const hash = async (h) => { await page.evaluate((x) => { location.hash = x; }, h); await wait(300); };
  const blocked = async (sel, what) => { await page.locator(sel).first().click(); await page.waitForSelector('[data-act=note-ok]'); assert.match(await page.textContent('[role=alertdialog]'), what); await page.click('[data-act=note-ok]'); await wait(150); };
  await page.goto(URL); await page.waitForSelector('[data-act=create]');
  assert.equal(await page.locator('.protag').count(), 0, 'Pro is the starting view: nothing is tagged');
  await page.click('.gear'); await page.click('[data-go="settings/plan"]'); await page.click('[data-plan=free]');
  assert.equal(await page.getAttribute('[data-plan=free]', 'aria-pressed'), 'true');
  await hash('home'); assert.match(await page.textContent('.proline'), /viewing the Free plan/i);
  // players stop at four
  await page.click('[data-act=create]'); await page.click('[data-act=create-round]');
  for (let i = 0; i < 3; i++) { await page.click('[data-act=add-player]'); await page.click('[data-act=add-blank]'); }
  assert.equal(await page.locator('[data-player-name]').count(), 4); await blocked('[data-act=add-player]', /More than 4 players/);
  assert.equal(await page.locator('[data-player-name]').count(), 4);
  // the layout: Advanced is Pro
  await page.click('[data-go=look]'); await page.waitForSelector('[data-ltab=adv]'); assert.ok(await page.locator('[data-ltab=adv] .protag').count(), 'Advanced carries the Pro tag');
  await blocked('[data-ltab=adv]', /Advanced layout settings/); assert.equal(await page.getAttribute('[data-ltab=ess]', 'aria-pressed'), 'true');
  await page.screenshot({ path: path.join(out, 'plan-free-layout.png') });
  // layouts: the Pro templates and saving your own
  await hash('layouts'); await blocked('[data-act=tpl-new]', /Saving your own layouts/); await blocked('[data-act=tpl-use][data-id=pro]', /Pro Solo and Pro Match/);
  assert.equal(await page.locator('[data-act=tpl-use][data-id=quick] .protag').count(), 0, 'Quick Start stays open');
  await page.screenshot({ path: path.join(out, 'plan-free-layouts.png') });
  // back to Pro: everything opens again
  await hash('settings/plan'); await page.click('[data-plan=pro]'); await hash('layouts'); assert.equal(await page.locator('.protag').count(), 0);
  await page.click('[data-act=tpl-new]'); await page.waitForFunction(() => location.hash === '#layout');
  assert.deepEqual(errors, []);
  console.log('plan: all checks passed');
} finally { await browser.close(); server.kill(); }
