// Takes the Help Center's pictures from the real app, with example data, at iPhone size.
// Run with: npm run help:shots   (writes assets/help/*.jpg; run it again whenever a page changes)
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { mkdirSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), out = path.join(root, 'assets/help'), tmp = path.join(root, 'tests/e2e/out');
mkdirSync(out, { recursive: true }); mkdirSync(tmp, { recursive: true });
// the camera sees the sample golf hole instead of the browser's test pattern
const cam = path.join(tmp, 'helpcam.mjpeg');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-loop', '1', '-i', path.join(root, 'assets/hole.jpg'), '-t', '1', '-r', '10', '-vf', 'scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720', '-f', 'mjpeg', cam]);
const PORT = 8796, server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let browser;
try {
  await wait(800);
  browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-file-for-fake-video-capture=' + cam] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, hasTouch: true, permissions: ['camera', 'microphone'], serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* blank page */ } });
  page.on('pageerror', (e) => { throw e; });
  // pictures of one part of a page are taken with the pinned preview let go, so it does not sit over them
  const unpin = (on) => page.evaluate((x) => { let el = document.getElementById('unpin'); if (!el) { el = document.createElement('style'); el.id = 'unpin'; document.head.appendChild(el); } el.textContent = x ? '.sticky,.pv{position:static!important}' : ''; }, on);
  const top = () => page.evaluate(() => window.scrollTo(0, 0));
  /** The screen as it stands, or from one element down to another. */
  const shot = async (name, from, to) => {
    let clip;
    if (from) {
      await unpin(true);
      const a = await page.locator(from).first().boundingBox(), b = to ? await page.locator(to).first().boundingBox() : a;
      await page.evaluate((y) => window.scrollTo(0, y), Math.max(0, a.y + (await page.evaluate(() => scrollY)) - 90)); await wait(250);
      const a2 = await page.locator(from).first().boundingBox(), b2 = to ? await page.locator(to).first().boundingBox() : a2;
      clip = { x: 0, y: Math.max(0, a2.y - 12), width: 390, height: Math.min(760 - Math.max(0, a2.y - 12), b2.y + b2.height - a2.y + 24) };
    }
    await page.screenshot({ path: path.join(out, name + '.jpg'), type: 'jpeg', quality: 62, ...(clip ? { clip } : {}) });
    if (from) await unpin(false);
  };
  const record = async (secs) => { await page.click('#rec'); await wait(1200); if (await page.$('#count')) { await page.click('#rec'); await page.click('[data-delay="0"]'); await page.click('#rec'); } await wait(secs * 1000); await page.click('#rec'); };

  await page.goto(`http://localhost:${PORT}/`); await wait(500);
  await page.click('[data-act=create]'); await wait(300); await shot('new');
  await page.click('[data-act=create-round]'); await page.click('[data-holes="9"]');
  await page.fill('[data-player-name="0"]', 'John Doe'); await page.fill('[data-player-name="1"]', 'Sam Lee'); await page.locator('[data-player-name="1"]').blur(); await wait(200);
  await top(); await shot('players');
  await page.click('[data-go=look]'); await page.waitForSelector('[data-look-toggle=holeCards]');
  await page.fill('[data-look-label]', 'Pebble Creek'); await page.locator('[data-look-label]').blur(); await wait(300); await top(); await shot('look');
  await page.click('[data-look-toggle=holeCards]'); await page.click('[data-look-toggle=stats]'); await page.click('[data-look-toggle=fade]'); await wait(300);
  await shot('switches', 'h2:has-text("Cards and Moments")', '[data-look-toggle=meet]');
  await page.fill('[data-look-mark]', '@johndoegolf'); await page.locator('[data-look-mark]').blur(); await wait(300); await shot('channel', 'h2:has-text("Your Channel")', '[data-look-mark]');
  await page.click('[data-preview=hole]'); await wait(300); await top(); await shot('look-hole-card', '.bar', '[data-preview=winner]');
  await page.click('[data-act=start]'); await page.waitForSelector('[data-act=tee]'); await wait(400);
  await page.click('[data-act=tee]'); await page.waitForSelector('[data-act=camera]'); await page.click('[data-par="5"]'); await page.fill('[data-yards]', '512'); await page.locator('[data-yards]').blur();
  await page.click('[data-act=camera]'); await page.waitForSelector('#rec'); await wait(800);
  await record(2); await page.waitForFunction(() => /1 clip on this hole/.test(document.body.textContent), null, { timeout: 20000 });
  await page.click('[data-who]:nth-child(2)'); await record(7); await page.waitForFunction(() => /2 clips on this hole/.test(document.body.textContent), null, { timeout: 30000 });
  await page.click('[data-who]:nth-child(1)'); await page.fill('[data-nextyd]', '152'); await page.locator('[data-nextyd]').blur(); await record(2); await page.waitForFunction(() => /3 clips on this hole/.test(document.body.textContent), null, { timeout: 30000 }); await page.click('[data-act=lc-star]'); await wait(500);
  await top(); await shot('film'); await shot('saved', '#saved');
  await page.click('[data-score][data-d="-1"]'); await wait(300); await shot('scores', 'h2:has-text("Scores for")', '[data-act=hole-done]');
  await page.click('[data-act=hole-done]'); await wait(1800); await top(); await shot('recap');
  await page.click('[data-act=finish]'); await wait(700); if (await page.$('[data-act=ask-yes]')) { await page.click('[data-act=ask-yes]'); await wait(800); }
  await page.click('[data-go=studio]'); await page.waitForSelector('[data-sel]'); await wait(800);
  const sels = await page.$$eval('[data-sel]', (els) => els.map((e) => e.textContent.trim()));
  const clipAt = sels.findIndex((x) => /Sam/.test(x)); await page.click(`[data-sel="${clipAt}"]`); await wait(1500); await top(); await shot('studio');
  await page.fill('[data-thumb]', 'Birdie at Pebble Creek'); await page.locator('[data-thumb]').blur(); await page.click('[data-act=thumb]'); await page.waitForSelector('#thumb'); await wait(400);
  await shot('thumbnail', 'h2:has-text("Thumbnail")', '#thumb');
  await shot('export', 'h2:has-text("Export")', '[data-act=export-hl]');
  await page.click('[data-act=trace-edit]'); await wait(2500); await shot('tracer');
  await page.goto(`http://localhost:${PORT}/`); await wait(400);
  await page.click('[data-go=settings]'); await wait(400); await shot('settings');
  console.log('help pictures written to assets/help');
} finally { if (browser) await browser.close(); server.kill(); }
