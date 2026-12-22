// Walks the whole app in a real browser with a fake camera: set up a round, film two holes,
// score them, and build the video. Run with: npm run test:app
import { createRequire } from 'node:module';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

// require() finds a globally installed Playwright as well as a local one
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'tests/e2e/out');
mkdirSync(out, { recursive: true });
// a wide test picture for the photo cropper
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=640x360', '-frames:v', '1', path.join(out, 'face.png')]);
const PORT = 8767, URL = `http://localhost:${PORT}/`;
const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let browser;
try {
  await wait(800);
  browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera', 'microphone'], serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; }); // these runs cover the app itself, with sign in off
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const shot = (n) => page.screenshot({ path: path.join(out, n + '.png') });
  const noSideScroll = async (n) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sideways scroll on ' + n);

  await page.goto(URL); await shot('01-home'); await noSideScroll('home');
  await page.click('[data-act=create]');
  assert.equal(await page.inputValue('[data-player-name="0"]'), '', 'name fields start empty');
  await page.fill('[data-player-name="0"]', 'Solo'); // player 2 is left empty and should become Player 2
  // photo: choose a wide picture, zoom and drag in the cropper, save a square
  await page.setInputFiles('[data-photo]', path.join(out, 'face.png'));
  await page.waitForSelector('#cropcv');
  await page.fill('[data-zoom]', '2'); await page.dispatchEvent('[data-zoom]', 'input');
  const box = await page.locator('#cropcv').boundingBox();
  await page.mouse.move(box.x + 150, box.y + 150); await page.mouse.down(); await page.mouse.move(box.x + 90, box.y + 150, { steps: 4 }); await page.mouse.up();
  await shot('02a-crop'); await page.click('[data-act=crop-save]');
  const dims = await page.evaluate(async () => { const s = JSON.parse(localStorage.getItem('round-reel-v1')); const im = new Image(); im.src = Object.values(s.draft.photos)[0]; await im.decode(); return [im.naturalWidth, im.naturalHeight]; });
  assert.deepEqual(dims, [256, 256], 'photo is saved as a square');
  await page.click('[data-act=add-player]'); await page.click('[data-teams="1"]');
  await shot('02-players'); await noSideScroll('players');
  await page.click('[data-format=custom]'); await page.fill('[data-custom-name]', 'Birdie hunt');
  await page.click('[data-cscore=points]'); await page.click('[data-cpoint=birdie][data-d="1"]'); await page.click('[data-ccount=total]');
  await shot('02b-custom'); await noSideScroll('custom');
  await page.click('[data-teams="0"]'); await page.click('[data-holes="9"]');
  await page.click('[data-go=look]');
  for (const s of ['Ticker', 'Classic', 'Minimal', 'Broadcast']) { await page.click(`[data-look-style=${s}]`); await wait(150); await shot('03-look-' + s); }
  await page.click('[data-preview=recap]'); await wait(1300); await shot('04-look-recap');
  await page.click('[data-preview=intro]'); await shot('05-look-intro');
  await page.click('[data-preview=final]'); await shot('06-look-final');
  await page.click('[data-preview=play]'); await page.click('[data-glass="1"]'); await page.click('[data-look-toggle=photoBoard]'); await wait(150); await shot('06b-look-glass');
  // between holes: add a transition photo, then go back to the replay for the export below
  await page.click('[data-between=photo]'); await page.setInputFiles('[data-bgs]', path.join(out, 'face.png'));
  await page.waitForSelector('.thumb'); await wait(400); await shot('06c-look-between-photo');
  if (process.env.BETWEEN !== 'photo') await page.click('[data-between=replay]');
  // the opening card can play over the filmed intro, and the final scorecard over a closing video
  await page.click('[data-intro-bg=clip]'); await shot('06g-look-intro-over'); await page.click('[data-final-bg=clip]'); await shot('06h-look-final-over');
  await page.click('[data-final-bg=color]'); await shot('06i-look-final-plain'); await page.click('[data-preview=play]');
  // turning the tracer on explains that it needs a steady camera
  await page.click('[data-look-toggle=tracer]'); assert.match(await page.textContent('.modal'), /tripod/, 'the tracer notice explains the steady camera');
  await shot('06f-tracer-notice'); await page.click('[data-act=note-ok]'); await page.click('[data-look-toggle=tracer]'); assert.equal(await page.locator('.modal').count(), 0, 'turning it off shows nothing');
  // music: off by default, turn it on, play a sample, choose a track
  assert.equal(await page.getAttribute('[data-act=music-on]', 'aria-pressed'), 'false', 'music is off by default');
  await page.click('[data-act=music-on]'); await page.click('[data-act=sample][data-id=bounce]'); await wait(900);
  assert.match(await page.textContent('.prow.playing'), /Playing now/, 'the song being sampled is marked as playing'); await shot('06e-look-music-playing');
  await page.click('[data-act=sample][data-id=bounce]'); assert.equal(await page.locator('.prow.playing').count(), 0, 'tapping again stops it'); await page.click('[data-track=bounce]'); await shot('06d-look-music');
  await page.fill('[data-look-label]', 'Sunday skins'); await noSideScroll('look');
  await page.click('[data-act=start]');
  await shot('07-film-intro');
  // film an intro clip, which has no scoreboard, then go to the first tee
  await page.click('[data-act=side]'); await page.click('[data-act=camera]'); await page.waitForSelector('#rec');
  await page.click('#rec'); await wait(1200); await page.click('#rec');
  await page.waitForFunction(() => document.body.textContent.includes('1 intro clip'), null, { timeout: 20000 });
  await shot('07b-film-intro-clip');
  await page.click('[data-act=tee]'); await page.waitForSelector('#rec');
  for (let hole = 0; hole < 2; hole++) {
    if (hole === 1) await page.click('[data-who]:nth-child(2)');
    await page.click('#rec'); await wait(2200);
    if (hole === 0) await shot('08-film-recording');
    if (hole === 0) { // changing par mid clip must not reset the record button
      await page.click('[data-par="3"]');
      assert.equal(await page.getAttribute('#rec', 'aria-pressed'), 'true', 'record button stays on');
      assert.ok(await page.isVisible('#badge'), 'timer stays visible');
    }
    await page.click('#rec'); await page.waitForFunction((n) => document.body.textContent.includes(n + ' clip on this hole'), 1, { timeout: 20000 });
    if (hole === 0) { // Redo deletes the take just filmed, then it is filmed again
      await page.click('[data-act=redo]'); await page.waitForFunction(() => document.body.textContent.includes('0 clips on this hole'), null, { timeout: 10000 });
      assert.equal(await page.locator('[data-act=redo]').count(), 0, 'Redo goes away once used');
      await page.click('#rec'); await wait(2200); await page.click('#rec'); await page.waitForFunction(() => document.body.textContent.includes('1 clip on this hole'), null, { timeout: 20000 });
      await shot('08c-film-redo');
    }
    if (hole === 1) assert.match(await page.textContent('[data-who]:nth-child(2)'), /1 shot filmed/, 'tally shows on the picker');
    if (hole === 0) { // an extra does not count as a shot, and the player's count carries on after it
      // the zoom slider: left is normal, right zooms in
      await page.locator('[data-camzoom]').evaluate((el) => { el.value = '2'; el.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(300);
      assert.equal(await page.textContent('#zoomval'), '2.0×', 'the zoom readout follows the slider'); await shot('08d-film-zoom');
      await page.click('[data-who=extra]'); await page.click('#rec'); await wait(1200); await page.click('#rec');
      await page.waitForFunction(() => document.body.textContent.includes('2 clips on this hole'), null, { timeout: 20000 });
      assert.match(await page.textContent('[data-who]:nth-child(1)'), /1 shot filmed/, 'extra is not counted as a shot');
      await shot('08b-film-extra');
      await page.click('[data-who]:nth-child(1)');
      assert.match(await page.textContent('body'), /shot 2 for Solo/, 'shot count resumes after an extra');
    }
    await page.click('[data-par="5"]'); await page.fill('[data-yards]', '512');
    await page.click('[data-score][data-d="-1"]');
    await noSideScroll('film');
    await page.click('[data-act=hole-done]'); await wait(1300); await shot('09-film-recap-' + (hole + 1));
    if (hole === 0) { await page.click('[data-act=next]'); await page.waitForSelector('#rec'); }
  }
  assert.ok((await page.evaluate(() => localStorage.getItem('round-reel-v1'))).includes('"Player 2"'), 'empty name falls back to its hint');
  // start timer: tap record, count down 5 seconds, then it records by itself
  await page.click('[data-act=next]'); await page.waitForSelector('#rec');
  await page.click('[data-delay="5"]'); await page.click('#rec');
  await page.waitForSelector('#count'); await shot('09b-countdown');
  assert.ok(!(await page.isVisible('#badge')), 'not recording during the countdown');
  await page.click('#rec'); assert.equal(await page.$('#count'), null, 'second tap cancels');
  await page.click('#rec'); await page.waitForSelector('#badge:not([hidden])', { timeout: 8000 });
  assert.equal(await page.$('#count'), null, 'countdown is gone once recording');
  await wait(1200); await page.click('#rec');
  await page.waitForFunction(() => document.body.textContent.includes('1 clip on this hole'), null, { timeout: 20000 });
  // finish the round and film a closing video for the final scorecard to play over
  await page.click('[data-act=finish]'); await page.waitForSelector('[data-act=outro]'); await shot('09c-final-screen');
  await page.click('[data-act=outro]'); await page.click('[data-act=camera]'); await page.waitForSelector('#rec'); await page.click('[data-delay="0"]');
  await page.click('#rec'); await wait(2200); await page.click('#rec'); await page.waitForFunction(() => document.body.textContent.includes('Closing video filmed'), null, { timeout: 20000 });
  await shot('09d-closing-video'); await page.click('[data-act=outro-done] >> nth=1'); await page.waitForSelector('[data-go=studio]');
  await page.click('[data-go=studio]'); await wait(300);
  await page.setViewportSize({ width: 1280, height: 800 }); await wait(200); await shot('10-studio'); await noSideScroll('studio');
  await page.click('[data-sel="2"]'); await wait(500); await shot('11-studio-clip');
  // music can be set part by part, and the song can be switched in the studio
  await page.click('[data-mlev="2"]'); assert.equal(await page.getAttribute('[data-mlev="2"]', 'aria-pressed'), 'true', 'this part is set to loud');
  await page.click('[data-track=turn]'); assert.equal(await page.getAttribute('[data-track=turn]', 'aria-pressed'), 'true', 'song switched in the studio');
  await page.click('[data-size="720"]');
  await page.click('[data-act=export]');
  await page.waitForSelector('.modal.dark', { timeout: 5000 }); await shot('11b-building');
  await page.waitForSelector('#result, .insp .warn', { timeout: 120000 });
  await shot('12-exported');
  const b64 = await page.evaluate(async () => {
    const v = document.getElementById('result'); if (!v) return null;
    const buf = new Uint8Array(await (await fetch(v.src)).arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode(...buf.subarray(i, i + 8192)); return btoa(s);
  });
  assert.ok(b64, 'export failed: ' + (await page.textContent('.insp')));
  const disk = await page.evaluate(async () => { try { const d = await navigator.storage.getDirectory(); let n = 0; for await (const [name, h] of d.entries()) if (name.startsWith('round-reel-export')) n = (await h.getFile()).size; return n; } catch (e) { return -1; } });
  assert.ok(disk > 100000, 'the video should be built to a file on disk, not in memory (got ' + disk + ')');
  const file = path.join(out, 'export.mp4'); writeFileSync(file, Buffer.from(b64, 'base64'));
  const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]).toString());
  const v = probe.streams.find((s) => s.codec_type === 'video'), a = probe.streams.find((s) => s.codec_type === 'audio');
  assert.ok(v, 'no video stream'); assert.equal(v.width, 1280); assert.equal(v.height, 720);
  const dur = +probe.format.duration;
  // intro 4 + two clips of about 2 + two recaps of 4.5 = about 17 seconds (round not finished, so no final card)
  assert.ok(a, 'no audio stream');
  assert.ok(dur > 26 && dur < 36, 'unexpected length ' + dur);
  console.log('video', v.codec_name, v.width + 'x' + v.height, '| audio', a ? a.codec_name + ' ' + a.sample_rate : 'none', '| seconds', dur.toFixed(1));
  // the opening card has no clip sound, so anything heard there is the music
  const heard = spawnSync('ffmpeg', ['-hide_banner', '-t', '3', '-i', file, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr.match(/mean_volume: (-?[\d.]+) dB/);
  assert.ok(heard && +heard[1] > -45, 'music should be heard under the opening card, got ' + (heard && heard[1]) + ' dB');
  console.log('music under the opening card:', heard[1], 'dB mean');
  // deleting asks first: Cancel keeps the round, Delete removes it
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(URL + '#home'); await page.click('[data-act=del-round]');
  assert.match(await page.textContent('.modal'), /permanently/, 'the confirm screen explains the delete is permanent');
  await shot('13-delete-confirm');
  await page.click('[data-act=ask-no]'); assert.equal(await page.locator('[data-act=del-round]').count(), 1, 'Cancel keeps the round');
  await page.click('[data-act=del-round]'); await page.click('[data-act=ask-yes]'); await wait(300);
  assert.equal(await page.locator('[data-act=del-round]').count(), 0, 'Delete removes the round');
  assert.deepEqual(errors, [], 'page errors');
  console.log('app e2e passed');
} finally {
  if (browser) await browser.close();
  server.kill();
}
