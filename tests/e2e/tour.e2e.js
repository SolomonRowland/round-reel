// The first-time tour: shown once to a new user, a card at a time, and never again unless asked for.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), out = path.join(root, 'tests/e2e/out'); mkdirSync(out, { recursive: true });
const PORT = 8791, URL = `http://localhost:${PORT}/`;
const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
let browser;
try {
  await wait(900);
  browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: 'block' });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; window.RR_FOLDS_OPEN = true; window.RR_NO_NOTES = true; });
  await page.goto(URL); await page.waitForSelector('.tour');
  const title = () => page.textContent('.toursheet h2'), tab = () => page.getAttribute('.tabs [aria-current=page]', 'data-go');
  assert.equal(await title(), 'Welcome to Round Reel'); assert.match(await page.textContent('.tourn'), /1 of 7/);
  await page.screenshot({ path: path.join(out, 'tour-1.png') });
  const seen = [];
  for (let i = 0; i < 6; i++) { await page.click('[data-act=tour-next]'); await wait(150); seen.push([await title(), await tab()]); }
  assert.deepEqual(seen, [['Rounds', 'home'], ['Filming', 'home'], ['Layouts', 'layouts'], ['Studio', 'studios'], ['Shot Tracer', 'studios'], ['Settings and Help', 'home']], 'each card brings its own tab up behind it');
  await page.click('[data-act=tour-back]'); await wait(150); assert.equal(await title(), 'Shot Tracer'); await page.screenshot({ path: path.join(out, 'tour-6.png') });
  // the first time, the tour cannot be skipped, and it leads to the profile
  for (let i = 0; i < 5; i++) { await page.click('[data-act=tour-back]'); await wait(100); }
  assert.equal(await title(), 'Welcome to Round Reel'); assert.equal(await page.locator('.toursheet [data-act=tour-done]').count(), 0, 'no Skip the first time');
  for (let i = 0; i < 6; i++) { await page.click('[data-act=tour-next]'); await wait(100); }
  assert.match(await page.textContent('[data-act=tour-done]'), /Your Profile/); await page.click('[data-act=tour-done]'); await wait(200);
  assert.equal(await page.locator('.tour').count(), 0, 'the tour closes'); assert.equal(await page.textContent('#app h1'), 'Create Your Profile');
  await page.screenshot({ path: path.join(out, 'welcome.png'), fullPage: true });
  await page.click('[data-act=welcome-done]'); await wait(150); assert.match(await page.textContent('#app'), /Add your name to continue/, 'a name is needed');
  await page.reload(); await wait(400); assert.equal(await page.textContent('#app h1'), 'Create Your Profile', 'closing the app does not get around it');
  await page.fill('[data-prof=name]', 'Sam Snead'); await page.locator('[data-prof=name]').blur(); await page.fill('[data-prof=from]', 'Hot Springs, Virginia'); await page.locator('[data-prof=from]').blur();
  await page.click('[data-act=welcome-done]'); await page.waitForSelector('[data-act=create]'); assert.equal(await tab(), 'home');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('round-reel-v1')).profile.name), 'Sam Snead', 'the profile is saved');
  await page.reload(); await page.waitForSelector('[data-act=create]'); await wait(200); assert.equal(await page.locator('.tour').count(), 0, 'and does not come back');
  // it can be taken again from Settings, and skipped
  await page.click('[data-go=settings]'); await page.click('[data-act=tour-start]'); await page.waitForSelector('.tour'); assert.equal(await title(), 'Welcome to Round Reel');
  await page.click('[data-act=tour-done]'); await wait(150); assert.equal(await page.locator('.tour').count(), 0, 'Skip closes it');
  // the three tabs are plain: one heading, no paragraph of description
  for (const t of ['home', 'layouts', 'studios']) { await page.click(`.tabs [data-go=${t}]`); await wait(150); assert.equal(await page.locator('#app h1:not(.sr)').count(), 0, t + ' has no page title'); assert.equal(await page.locator('#app > .col > p.muted, #app > p.muted:not([style])').count(), 0, t + ' has no description'); await page.screenshot({ path: path.join(out, `tab-${t}.png`) }); }
  assert.deepEqual(errors, []);
  console.log('tour: all checks passed');
} finally { if (browser) await browser.close(); server.kill(); }
