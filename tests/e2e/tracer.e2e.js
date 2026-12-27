// The Shot Tracer, start to finish, on a phone: the app jumps to the sound of the hit, three taps
// make the line, the top is dragged into place, the line is matched to the ball by hand, its color
// and style are chosen, and the tracer is saved, changed, cancelled and removed. Then a tracer made
// by an older version is opened, the video is built and its frames are searched for the line, and
// the editor is checked on a desktop and in an upright video.
// Run with: npm run test:tracer
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'tests/e2e/out'); mkdirSync(out, { recursive: true });
const PORT = 8776, URL = `http://localhost:${PORT}/`;
const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} is not within ${tol} of ${b}`);
let browser;
try {
  await wait(800);
  browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: +process.env.SHOT_SCALE || 1, hasTouch: true, permissions: ['camera', 'microphone'], serviceWorkers: 'block' }); // SHOT_SCALE=2 for sharper pictures in tests/e2e/out
  const page = await ctx.newPage();
  await page.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; window.RR_FOLDS_OPEN = true; window.RR_NO_NOTES = true; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* no storage on a blank page */ } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const shot = (name) => page.screenshot({ path: path.join(out, `tracer-${name}.png`) });
  const saved = () => page.evaluate(() => { const s = JSON.parse(localStorage.getItem('round-reel-v1')), r = s.rounds[0]; return { clip: r.clips.find((c) => !c.x) || r.clips[0], look: r.look }; });
  const panel = () => page.textContent('#trxpanel');
  const time = async () => parseFloat(await page.textContent('#trxtime'));
  const cv = async () => { const b = await page.locator('#trxcv').boundingBox(); return (fx, fy) => [b.x + b.width * fx, b.y + b.height * fy]; };
  const tap = async (fx, fy) => { const at = await cv(); await page.touchscreen.tap(...at(fx, fy)); await wait(400); }; // a finger
  const drag = async (from, to) => { const at = await cv(); await page.mouse.move(...at(...from)); await page.mouse.down(); await page.mouse.move(...at(...to), { steps: 6 }); await wait(80); };
  const scrubTo = async (t) => { await page.evaluate((v) => { const s = document.getElementById('trxscrub'); s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); }, t); await wait(450); };
  const openStudioClip = async () => { if (await page.locator('[data-go=studio]').count()) await page.click('[data-go=studio]'); await page.waitForSelector('[data-sel]'); await wait(300); await page.locator('[data-sel]', { hasText: 'Player 1' }).first().click(); await wait(500); };
  const openEditor = async () => { await page.click('[data-act=trace-edit]'); await page.waitForSelector('#trxcv'); await page.waitForFunction(() => document.getElementById('trxv').readyState >= 2, null, { timeout: 15000 }); await wait(400); };
  // where a place on a saved tracer's line is in the editor's picture, as shares of its width and height
  const onLine = (tr, clip, sec) => page.evaluate(async ([tr, clip, sec]) => {
    const T = await import('/js/tracer.js'), G = await import('/js/graphics.js'), c = document.getElementById('trxcv');
    const map = G.traceMap(clip.w, clip.vh, c.width, c.height, false), sh = T.shapeOf(tr, map.upright), t = sec == null ? null : T.traceAt(tr, sh, tr.t0 + sec).t;
    const px = (q) => { const p = map.to(q[0], q[1]); return [p[0] / c.width, p[1] / c.height]; };
    return { a: px(sh.a), m: px(sh.m), b: px(sh.b), head: t == null ? null : px(T.bez(sh.a, sh.c, sh.b, t)), t, ahead: t == null ? null : px(T.bez(sh.a, sh.c, sh.b, Math.max(0.02, t - 0.12))), tAhead: t == null ? null : Math.max(0.02, t - 0.12) };
  }, [tr, clip, sec]);

  // film one shot of about seven seconds
  await page.goto(URL); await page.click('[data-act=create]'); await page.click('[data-act=create-round]'); await page.click('[data-act=add-player]'); await page.click('[data-act=add-blank]'); await page.click('[data-holes="9"]'); await page.click('[data-go=look]'); await page.click('[data-act=start]');
  await page.click('[data-act=tee]'); await page.click('[data-act=camera]'); await page.waitForSelector('#rec');
  await page.click('#rec'); await page.waitForFunction(() => document.getElementById('rec').getAttribute('aria-label') === 'Stop recording'); await wait(7000);
  await page.click('#rec'); await page.waitForFunction(() => document.body.textContent.includes('1 clip on this hole'), null, { timeout: 20000 });
  // and a short second one
  await page.click('#rec'); await page.waitForFunction(() => document.getElementById('rec').getAttribute('aria-label') === 'Stop recording'); await wait(2500);
  await page.click('#rec'); await page.waitForFunction(() => document.body.textContent.includes('2 clips on this hole'), null, { timeout: 20000 });
  await page.click('[data-act=hole-done]'); await wait(600); await page.click('[data-act=finish]'); await page.waitForSelector('[data-go=studio]');
  await openStudioClip();
  assert.match(await page.textContent('[data-act=trace-edit]'), /Add a Tracer/, 'a shot with no tracer offers to add one');
  assert.equal(await page.locator('.tl button.tr').count(), 0, 'and nothing on the timeline is marked as traced');

  // step 1: the app listens for the hit and jumps to it
  await openEditor();
  assert.match(await panel(), /Set Impact/); assert.ok(await page.isDisabled('[data-tx=done]'), 'nothing to save yet'); assert.ok(await page.isDisabled('[data-tx=setA]'), 'and no impact to set until the ball is tapped');
  await page.waitForSelector('[data-tx=hear]', { timeout: 20000 }); await page.click('[data-tx=hear]'); await wait(500); // the hit was heard: the clip only goes there when asked
  let heard = await time(); assert.ok(heard >= 0 && heard < 7.5, 'the clip went to the sound of the hit, at ' + heard); // the stand-in camera beeps on its own clock, so the hit can be anywhere
  if (heard > 2.5) { await scrubTo(0.5); heard = await time(); } // the rest needs room for a four second flight
  // one frame on, one frame back
  await page.click('[data-tx=fwd]'); await wait(400); const on1 = await time(); assert.ok(on1 > heard + 0.01 && on1 < heard + 0.5, `one frame on: ${heard} to ${on1}`); // one picture on, however long the stand-in camera held that picture
  await page.click('[data-tx=back]'); await wait(400); near(await time(), heard, 0.012, 'and one frame back');
  await shot('1-hit');
  // pressing on the ball shows the magnifier; letting go leaves the dot there, and nothing moves on until Set Impact
  await drag([0.4, 0.8], [0.47, 0.86]); await shot('2-magnifier'); await page.mouse.up(); await wait(400);
  assert.match(await panel(), /Set Impact/); await page.click('[data-tx=clearA]'); assert.ok(await page.isDisabled('[data-tx=setA]'), 'the dot can be undone'); await tap(0.47, 0.86);
  await page.click('[data-tx=setA]'); await wait(300);
  assert.match(await panel(), /Set Landing/); const landAt = await time(); near(landAt, heard, 0.05, 'the clip stays where it is after Set Impact'); assert.ok(await page.isDisabled('[data-tx=setB]'), 'no landing to set yet');
  assert.ok(await page.isDisabled('[data-tx=done]'), 'still nothing to save');
  // back to the hit and forward again keeps the mark usable
  await page.click('[data-tx=tohit]'); await wait(400); assert.match(await panel(), /Set Impact/); near(await time(), heard, 0.05, 'back at the hit');
  await tap(0.47, 0.86); await page.click('[data-tx=setA]'); assert.match(await panel(), /Set Landing/);
  // step 2: the landing, a little earlier than the app's guess
  await scrubTo(heard + 4.2); await shot('3-landing'); await tap(0.58, 0.48);
  await page.click('[data-tx=setB]'); await page.waitForFunction(() => /Set Apex/.test(document.getElementById('trxpanel').textContent), null, { timeout: 40000 }); assert.ok(await page.isDisabled('[data-tx=done]'), 'not saved until the apex is set');
  await page.click('[data-tx=toland]'); assert.match(await panel(), /Set Landing/); await page.click('[data-tx=setB]'); await page.click('[data-tx=setM]'); // undo the landing, and set it again
  // step 3: the line is there, with its top above the landing
  assert.match(await panel(), /Adjust the Flight/); assert.ok(!(await page.isDisabled('[data-tx=done]')), 'three marks make a tracer');
  await page.click('[data-tx=next]'); assert.match(await panel(), /4\.2 seconds/, 'the time in the air is the time between the two taps'); await shot('4-line');
  // step 5: hold the ring and keep it on the ball. The clip plays in slow motion while the finger is down, and the pace is learned from where the ring was held.
  { const at = await cv(), ballDot = await page.evaluate(() => document.querySelectorAll('#trxcv').length); assert.equal(ballDot, 1);
    await wait(700); // the step opens by moving the clip to just after the hit, where the ring is
    const t1 = await time(); await page.mouse.move(...at(0.49, 0.45)); await page.mouse.down(); for (let i = 1; i <= 12; i++) { await page.mouse.move(...at(0.49 + 0.002 * i, 0.45 - 0.012 * i)); await wait(220); }
    const t2 = await time(); await shot('4b-following'); await page.mouse.up(); await wait(400); const t3 = await time();
    assert.ok(t2 > t1 + 0.3 && t2 < t1 + 1.5, `the clip played in slow motion while the ring was held: ${t1} to ${t2}`); near(t3, t2, 0.15, 'and stopped when the finger lifted');
    assert.match(await panel(), /Speed matched to the ball at \d+ moments/, 'holding the ring matched the speed at several moments');
    await page.click('[data-tx=unsync]'); assert.doesNotMatch(await panel(), /Speed matched/); }
  await page.click('[data-tx=done]'); await page.waitForSelector('[data-act=trace-edit]'); await wait(500);
  let s = await saved(); const first = s.clip.tr;
  assert.ok(first && first.a && first.m && first.b && !first.q, 'saved as three marks'); assert.ok(!first.cam, 'a camera that did not move leaves nothing extra on the tracer'); near(first.t0, heard, 0.05, 'the hit'); near(first.dur, 4.2, 0.06, 'the time in the air');
  assert.ok(first.m[1] < first.b[1] - 0.1 && first.m[1] < first.a[1] - 0.3, 'the top starts above the landing'); assert.ok(s.look.tracer, 'tracers are turned on for the video');
  assert.match(await page.textContent('[data-act=trace-edit]'), /Change the Tracer/); assert.equal(await page.locator('.tl button.tr').count(), 1, 'the shot is marked on the timeline');
  await shot('5-studio');
  // the next shot without a tracer is one tap away
  await page.click('[data-act=trace-next]'); await page.waitForSelector('#trxcv'); await wait(600); assert.match(await panel(), /Set Impact/, 'the next shot opens at step 1');
  await page.click('[data-tx=cancel]'); await page.waitForSelector('[data-act=trace-edit]'); assert.match(await page.textContent('[data-act=trace-edit]'), /Add a Tracer/, 'and it is the second shot that is selected');
  assert.equal(await page.locator('[data-act=trace-next]').count(), 0); await page.locator('[data-sel]', { hasText: 'Player 1' }).first().click(); await wait(500);

  // change it: drag the top, nudge the timing, match the ball, choose a look, add the distance
  await openEditor(); assert.match(await panel(), /Adjust the Flight/, 'a shot that has a tracer opens ready to adjust');
  let at = await onLine(first, s.clip, null);
  await drag(at.m, [at.m[0] - 0.06, at.m[1] + 0.07]); await shot('6-top-drag'); await page.mouse.up(); await wait(300);
  await page.click('[data-tx=next]'); await page.click('[data-tx="t0+"]'); await wait(300); await page.click('[data-tx="dur+"]'); await wait(300);
  await page.click('[data-tx=watch]'); await page.waitForFunction(() => document.querySelector('[data-tx=play]').getAttribute('aria-label') === 'Pause', null, { timeout: 5000 });
  await wait(1500); await shot('7-watching');
  await page.waitForFunction(() => document.querySelector('[data-tx=play]').getAttribute('aria-label') === 'Play', null, { timeout: 15000 });
  await page.click('[data-tx=done]'); await page.waitForSelector('[data-act=trace-edit]'); await wait(400);
  s = await saved(); const second = s.clip.tr;
  near(second.m[1] - first.m[1], 0.07, 0.05, 'the top moved down by about what it was dragged'); assert.ok(second.m[0] < first.m[0] - 0.02, 'and to the left');
  assert.ok(second.t0 > first.t0 + 0.01 && second.t0 < first.t0 + 0.08, `the hit moved one frame later: ${first.t0} to ${second.t0}`);
  near(second.t0 + second.dur, first.t0 + first.dur + 0.1, 0.03, 'the landing stayed where it was when the hit moved, then a tenth of a second was added');

  await openEditor();
  // pause a second into the flight: the ball's dot is ringed, and dragging it back along the line matches it to the real ball
  await scrubTo(second.t0 + 1); const sec = (await time()) - second.t0; at = await onLine(second, s.clip, sec);
  await shot('8-mid-flight'); await drag(at.head, at.ahead); await shot('9-matching'); await page.mouse.up(); await wait(300);
  await page.click('[data-tx=next]'); assert.match(await panel(), /Speed matched to the ball at one moment/);
  // color, style and width
  await page.click('summary >> text=Line Color and Style'); await page.click('[data-txcolor=Yellow]'); await page.click('[data-txstyle=comet]'); await page.click('[data-txwidth="1.5"]');
  assert.equal(await page.getAttribute('[data-txcolor=Yellow]', 'aria-pressed'), 'true'); assert.equal(await page.getAttribute('[data-txstyle=comet]', 'aria-pressed'), 'true'); await shot('10-look');
  // distance on the line
  await page.click('summary >> text=Apex Height'); assert.equal(await page.$('[data-txyd]'), null, 'no distance field: the distance lives on the scoreboard'); await wait(200); await shot('11-distance');
  await page.click('[data-tx=done]'); await page.waitForSelector('[data-act=trace-edit]'); await wait(400);
  s = await saved(); const third = s.clip.tr;
  assert.equal(third.sync.length, 1, 'the match is saved'); near(third.sync[0][0], sec, 0.03, 'at the moment it was made'); near(third.sync[0][1], at.tAhead, 0.03, 'at the place the dot was dragged to');
  assert.ok(third.sync[0][1] < at.t - 0.05, 'which is behind where the line was');
  assert.deepEqual([s.look.traceColor, s.look.traceStyle, s.look.traceWidth], ['Yellow', 'comet', 1.5], 'the look of the line belongs to the video');
  await shot('12-studio-comet');

  // undo the matching, switch to feet, and cancel: nothing is saved without Done
  await openEditor(); await page.click('[data-tx=next]'); assert.match(await panel(), /Speed matched to the ball at one moment/);
  await page.click('[data-tx=unsync]'); assert.doesNotMatch(await panel(), /Speed matched/); assert.equal(await page.locator('[data-txunit]').count(), 0, 'yards only: there is no feet choice');
  await page.click('[data-tx=cancel]'); await page.waitForSelector('.modal'); assert.match(await page.textContent('.modal'), /Leave without saving\?/);
  await page.click('[data-act=ask-no]'); await wait(200); assert.equal(await page.locator('#trxcv').count(), 1, 'staying keeps the editor open, as it was'); assert.doesNotMatch(await panel(), /Speed matched/);
  await page.click('[data-tx=cancel]'); await page.waitForSelector('.modal'); await page.click('[data-act=ask-yes]'); await page.waitForSelector('[data-act=trace-edit]'); await wait(300);
  s = await saved(); assert.deepEqual(s.clip.tr, third, 'leaving changed nothing');
  // opening and cancelling without touching anything asks nothing
  await openEditor(); await page.click('[data-tx=cancel]'); await page.waitForSelector('[data-act=trace-edit]'); assert.equal(await page.locator('.modal').count(), 0);
  // start over goes back to step 1 and keeps the distance
  await openEditor(); await page.click('[data-tx=again]'); assert.match(await panel(), /Set Impact/); assert.ok(await page.isDisabled('[data-tx=done]'));
  await page.click('[data-tx=cancel]'); await page.waitForSelector('[data-act=trace-edit]'); await wait(300); // nothing new was marked, so there is nothing to lose
  s = await saved(); assert.deepEqual(s.clip.tr, third, 'and the saved tracer is untouched');

  // take this one off
  await page.click('[data-act=trace-del]'); await page.waitForSelector('.modal'); await shot('13-remove'); await page.click('[data-act=ask-no]'); await wait(200); s = await saved(); assert.ok(s.clip.tr, 'cancel keeps it');
  await page.click('[data-act=trace-del]'); await page.waitForSelector('.modal'); await page.click('[data-act=ask-yes]'); await wait(300); s = await saved(); assert.ok(!s.clip.tr, 'removed');
  assert.match(await page.textContent('[data-act=trace-edit]'), /Add a Tracer/);

  // a tracer drawn with an older version still shows, opens for adjusting, and is saved in the new form with the same line
  await page.evaluate(() => { const st = JSON.parse(localStorage.getItem('round-reel-v1')), c = st.rounds[0].clips.find((x) => !x.x) || st.rounds[0].clips[0]; c.tr = { q: [0.3, 0.8, 0.5, -0.1, 0.7, 0.5], t0: 1, dur: 4 }; st.rounds[0].look.tracer = false; localStorage.setItem('round-reel-v1', JSON.stringify(st)); });
  await page.reload(); await openStudioClip(); await wait(600);
  assert.match(await page.textContent('[data-act=trace-edit]'), /Change the Tracer/); await shot('14-old-tracer');
  // with tracers switched off for the video, the shot says so and offers to turn them back on
  assert.match(await page.textContent('#app'), /Tracers are turned off for this video/); await page.click('[data-act=trace-on]'); await wait(200); assert.equal((await saved()).look.tracer, true);
  await openEditor(); assert.match(await panel(), /Adjust the Flight/); await page.click('[data-tx=next]'); assert.match(await panel(), /4\.0 seconds/);
  at = await onLine({ q: [0.3, 0.8, 0.5, -0.1, 0.7, 0.5], t0: 1, dur: 4 }, s.clip, null); await drag(at.m, [at.m[0], at.m[1] + 0.02]); await page.mouse.up(); await wait(200);
  await page.click('[data-tx=done]'); await page.waitForSelector('[data-act=trace-edit]'); await wait(300);
  s = await saved(); assert.ok(s.clip.tr.a && s.clip.tr.m && s.clip.tr.b && !s.clip.tr.q, 'saved as three marks'); assert.deepEqual([s.clip.tr.a, s.clip.tr.b], [[0.3, 0.8], [0.7, 0.5]], 'with the same ends');

  // the finished video: the line is drawn over the shot, growing from the hit, and is not there when tracers are switched off
  await openEditor(); await page.click('[data-tx=next]'); await page.click('summary >> text=Line Color and Style'); await page.click('[data-txcolor=Pink]'); await page.click('[data-txstyle=line]'); await page.click('[data-tx=done]'); await page.waitForSelector('[data-act=trace-edit]');
  const build = async (name) => {
    await page.evaluate(() => { window.RR_SIZE = 720; }); await page.click('[data-act=export]'); await page.waitForSelector('#result', { timeout: 180000 });
    const b64 = await page.evaluate(async () => { const v = document.getElementById('result'); if (!v) return null; const buf = new Uint8Array(await (await fetch(v.src)).arrayBuffer()); let str = ''; for (let i = 0; i < buf.length; i += 8192) str += String.fromCharCode(...buf.subarray(i, i + 8192)); return btoa(str); });
    assert.ok(b64, 'the video was built'); const file = path.join(out, name); writeFileSync(file, Buffer.from(b64, 'base64')); return file;
  };
  // how much of a frame of the video is the tracer's pink, at `sec` seconds in
  const pink = (file, sec) => { const px = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(sec), '-i', file, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 26 }); let n = 0; for (let i = 0; i < px.length; i += 3) if (px[i] > 200 && px[i + 1] < 110 && px[i + 2] > 90 && px[i + 2] < 200) n++; return n; };
  const film = await build('tracer.mp4'), opening = 4; // the opening card, then the shot: hit one second in, four seconds in the air
  const seen = [0.5, 1.6, 2.5, 4.5, 6].map((t) => pink(film, opening + t));
  assert.equal(seen[0], 0, 'no line before the hit'); assert.ok(seen[1] > 150, 'the line has started half a second after the hit: ' + seen); assert.ok(seen[2] > seen[1] && seen[3] > seen[2] * 0.95, 'and it grows as the ball flies: ' + seen); assert.ok(seen[4] >= seen[3] * 0.8, 'and stays once the ball is down: ' + seen);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(opening + 2.5), '-i', film, '-frames:v', '1', path.join(out, 'tracer-17-video.png')]); execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(opening + 7 + 3 + 2.5), '-i', film, '-frames:v', '1', path.join(out, 'tracer-18-video-card.png')]);
  await page.evaluate(() => { const st = JSON.parse(localStorage.getItem('round-reel-v1')); st.rounds[0].look.tracer = false; localStorage.setItem('round-reel-v1', JSON.stringify(st)); });
  await page.reload(); await openStudioClip(); const plain = await build('tracer-off.mp4');
  assert.equal(pink(plain, opening + 4.5), 0, 'with tracers off the same moment has no line'); await page.click('[data-act=trace-on]'); await wait(200);

  // on a desktop the picture and the controls sit side by side, and nothing scrolls sideways
  await page.setViewportSize({ width: 1280, height: 800 }); await wait(300); await openEditor();
  let pic = await page.locator('#trxcv').boundingBox(), pan = await page.locator('#trxpanel').boundingBox();
  assert.ok(pan.x >= pic.x + pic.width - 2, 'the controls are beside the picture'); assert.ok(pic.width > 600, 'and the picture is large: ' + pic.width);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no sideways scroll'); await shot('15-desktop');
  // the same phone turned on its side: the picture takes the full height, with Cancel and Done above the steps beside it
  await page.setViewportSize({ width: 844, height: 390 }); await wait(400);
  pic = await page.locator('#trxcv').boundingBox(); pan = await page.locator('#trxpanel').boundingBox(); const done = await page.locator('[data-tx=done]').boundingBox(), slider = await page.locator('#trxscrub').boundingBox();
  assert.ok(pic.height > 270 && pic.y >= 0 && pic.width > 480, 'the picture is nearly as tall as the screen: ' + pic.width + ' by ' + pic.height); assert.ok(slider.y + slider.height <= 390, 'with the slider still on the screen'); assert.ok(pan.x > pic.x + pic.width - 2 && done.x > pic.x + pic.width - 2, 'and the buttons beside it');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.documentElement.scrollHeight <= innerHeight + 1), 'nothing scrolls'); await shot('17-phone-sideways');
  await page.setViewportSize({ width: 1280, height: 800 }); await wait(300);
  // the keyboard steps through frames
  const k0 = await time(); await page.keyboard.press('ArrowRight'); await wait(400); assert.ok(await time() > k0 + 0.01, 'right arrow moves one frame on');
  await page.click('[data-tx=cancel]'); await page.waitForSelector('[data-act=trace-edit]');

  // an upright video on a phone: the picture is tall, and everything still fits the screen
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { const st = JSON.parse(localStorage.getItem('round-reel-v1')); st.rounds[0].look.shape = 'tall'; localStorage.setItem('round-reel-v1', JSON.stringify(st)); });
  await page.reload(); await openStudioClip(); await openEditor();
  pic = await page.locator('#trxcv').boundingBox(); assert.ok(pic.height > pic.width, 'the picture is upright'); assert.ok(pic.y >= 0 && pic.y + pic.height <= 844 && pic.x >= 0 && pic.x + pic.width <= 391, 'and all of it is on the screen');
  const bar = await page.locator('.trx-bar').boundingBox(); assert.ok(bar.y + bar.height <= 844, 'with the play buttons in reach');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no sideways scroll'); await shot('16-upright');
  await page.click('[data-tx=cancel]'); await page.waitForSelector('[data-act=trace-edit]');

  assert.deepEqual(errors, [], 'no errors on the page');
  console.log('tracer: all checks passed');
} finally { if (browser) await browser.close(); server.kill(); }
