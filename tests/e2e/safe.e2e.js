// Keeping work safe: a take cut off mid recording, the app open in two tabs, a double tap on record, and pop-ups a keyboard can close.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), PORT = 8795, URL = `http://localhost:${PORT}/`;
const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await wait(900);
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const clips = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('round-reel-v1')).rounds.slice(-1)[0].clips.length);
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', permissions: ['camera', 'microphone'] });
  await ctx.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; window.RR_NO_NOTES = true; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* a blank page */ } });
  const page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(URL); await page.waitForSelector('[data-act=create]');
  assert.equal(await page.locator('main#app h1').count(), 1, 'the home page has a top heading for screen readers');
  // a pop-up takes the focus and Escape closes it
  await page.click('[data-act=create]'); await page.waitForSelector('[data-act=create-round]');
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('role')), 'dialog'); assert.equal(await page.getAttribute('[role=dialog]', 'aria-modal'), 'true');
  await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('[data-act=create-round]'));
  await page.click('[data-act=create]'); await page.click('[data-act=create-round]'); await page.click('[data-act=add-player]'); await page.click('[data-act=add-blank]');
  await page.click('[data-go=look]'); await page.click('[data-act=start]'); await page.click('[data-act=tee]'); await wait(400);
  if (await page.locator('[data-act=camera]').count()) await page.click('[data-act=camera]'); await page.waitForSelector('#rec');
  // two taps with no pause are not a take
  await page.click('#rec'); await page.click('#rec'); await page.waitForFunction(() => /too short/.test(document.querySelector('#say').textContent)); assert.equal(await clips(page), 0);
  assert.match(await page.textContent('#say'), /too short/, 'the message is read out');
  // a real take
  await page.click('#rec'); await wait(1500); await page.click('#rec'); await page.waitForSelector('#saved'); assert.equal(await clips(page), 1);
  // a take cut off by a reload is saved when the app opens again (the test browser hands over a piece about every five seconds; a phone does every second)
  await page.click('#rec'); await wait(13000); await page.reload(); await page.waitForFunction(() => /cut off/.test(document.querySelector('#say').textContent), null, { timeout: 15000 });
  assert.equal(await clips(page), 2, 'the cut off take became a clip'); assert.equal(await page.evaluate(() => localStorage.getItem('round-reel-take')), null);
  await page.reload(); await page.waitForSelector('#app button'); await wait(1200); assert.equal(await clips(page), 2, 'and it is saved once only');
  // two tabs: the second tab picks up what the first one filmed, so it cannot save an older copy over it
  const two = await ctx.newPage(); await two.goto(URL + '#home'); await two.waitForSelector('[data-act=open]'); assert.match(await two.textContent('.hero'), /2 clips/);
  if (await page.locator('[data-act=camera]').count()) await page.click('[data-act=camera]'); await page.waitForSelector('#rec');
  await page.click('#rec'); await wait(1500); await page.click('#rec'); await page.waitForSelector('#saved'); assert.equal(await clips(page), 3);
  await two.waitForFunction(() => /3 clips/.test((document.querySelector('.hero') || {}).textContent || ''), null, { timeout: 10000 });
  await two.click('.gear'); await two.click('[data-go="settings/look"]'); await two.locator('#app button').nth(2).click(); await wait(400);
  assert.equal(await clips(two), 3, 'a save from the second tab keeps all three clips');
  assert.deepEqual(errors, []);
  console.log('safe: all checks passed');
} finally { await browser.close(); server.kill(); }
