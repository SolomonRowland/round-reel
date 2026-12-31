// Group Round: one phone owns the round, a second joins as a camera, films, and hands its clips over.
// The two phones are two separate browsers here, so nothing is shared between them but the invite and the files.
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), out = path.join(root, 'tests/e2e/out'), sent = path.join(out, 'group-sent');
rmSync(sent, { recursive: true, force: true }); mkdirSync(sent, { recursive: true });
const PORT = 8793, URL = `http://localhost:${PORT}/`;
const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let browser;
try {
  await wait(800);
  browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const errors = [];
  const phone = async (name, cloud = false) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', permissions: ['camera', 'microphone'], acceptDownloads: true, deviceScaleFactor: process.env.RR_SHOTS ? 2 : 1 }), page = await ctx.newPage();
    await page.addInitScript(([n, on]) => {
      window.RR_CLOUD = on ? { url: 'https://fake.supabase.co', key: 'public-key' } : { url: '', key: '' }; window.RR_FOLDS_OPEN = true; window.RR_NO_NOTES = true;
      try { localStorage.setItem('round-reel-tour', '1'); if (n && !localStorage.getItem('round-reel-v1')) localStorage.setItem('round-reel-v1', JSON.stringify({ rounds: [], templates: [], draft: null, current: null, profile: { name: n, named: true } })); } catch (e) { /* no storage on a blank page */ }
    }, [name, cloud]);
    page.on('pageerror', (e) => errors.push(name + ': ' + String(e)));
    const state = () => page.evaluate(() => { const s = JSON.parse(localStorage.getItem('round-reel-v1')); return { s, r: s.rounds.find((x) => x.id === s.current) || s.rounds[0] }; });
    const rec = async (ms) => { await page.waitForSelector('#rec'); await page.click('#rec'); await wait(ms); await page.click('#rec'); await page.waitForSelector('#saved', { timeout: 20000 }); await wait(300); };
    const head = () => page.textContent('.holehead');
    return { ctx, page, state, rec, head, shot: (n) => page.screenshot({ path: path.join(out, `group-${n}.png`) }) };
  };

  // ---- the owner sets up a round and opens Add a Camera
  const A = await phone('Solomon Rowland');
  await A.page.goto(URL); await A.page.click('[data-act=create]');
  assert.match(await A.page.textContent('[role=dialog]'), /Round.*Reel.*Join as a Camera/s, 'starting a video offers joining someone else\u2019s');
  await A.page.click('[data-act=create-round]'); await A.page.click('[data-act=add-player]'); await A.page.click('[data-act=add-blank]'); await A.page.waitForSelector('[data-player-name="1"]');
  await A.page.click('[data-holes="9"]'); await A.page.fill('[data-player-name="1"]', 'Nathaniel'); await A.page.click('[data-go=look]'); await A.page.waitForSelector('[data-act=start]'); await A.page.click('[data-act=start]');
  await A.page.waitForSelector('[data-act=cams]'); await A.page.click('[data-act=cams]'); await A.page.waitForSelector('#camqr svg');
  const link = await A.page.getAttribute('#camqr', 'data-link'); assert.match(link, /#join\/[A-Za-z0-9_-]{40,}$/);
  await A.shot('1-invite');
  // the code on the screen really says the link: draw it and read it back with the reader the camera phone uses
  const read = await A.page.evaluate(async () => {
    await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/qr/jsQR.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
    const svg = document.querySelector('#camqr svg').outerHTML, img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode();
    const cv = document.createElement('canvas'); cv.width = cv.height = 480; const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, 480, 480); cx.drawImage(img, 0, 0, 480, 480);
    const hit = window.jsQR(cx.getImageData(0, 0, 480, 480).data, 480, 480); return hit && hit.data;
  });
  assert.equal(read, link, 'the code reads back as the invite link');
  assert.equal(await A.page.locator('[data-camimport]').count(), 1); await A.page.click('[data-act=cams-close]'); assert.equal(await A.page.locator('#camqr').count(), 0);
  const ownerId = (await A.state()).r.id;

  // ---- the second phone opens the link and joins as a camera
  const B = await phone('Nathaniel Stone');
  await B.page.goto(link); await B.page.waitForSelector('#invite');
  assert.match(await B.page.textContent('#invite'), /Solomon\u2019s Round.*Solomon.*Nathaniel.*Join as a Camera/s); await B.shot('2-invited');
  await B.page.click('[data-act=join-go]'); await B.page.waitForSelector('[data-act=camera], #rec');
  assert.match(await B.head(), /Hole 1.*Camera for Solomon Rowland/s);
  assert.equal(await B.page.locator('[data-go=studio]').count(), 0, 'a camera has no Studio'); assert.equal(await B.page.locator('[data-act=hole-done]').count(), 0, 'and keeps no score');
  assert.equal(await B.page.locator('[data-who]').count(), 3, 'both players and Extra can be picked');
  let b = await B.state(); assert.equal(b.r.cam.rid, ownerId); assert.deepEqual(b.r.players.map((p) => p.name), ['Solomon Rowland', 'Nathaniel']);
  await B.page.evaluate(() => { location.hash = 'studio'; }); await wait(300); assert.match(B.page.url(), /#film$/, 'the Studio sends a camera back to filming');
  if (await B.page.locator('[data-act=camera]').count()) await B.page.click('[data-act=camera]');

  // ---- hole 1: the owner films a shot, then the camera films one
  await A.page.click('[data-act=tee]'); await A.page.waitForFunction(() => /Hole 1/.test(document.querySelector('.holehead').textContent));
  if (await A.page.locator('[data-act=camera]').count()) await A.page.click('[data-act=camera]');
  await A.rec(1500);
  await B.rec(1500); await B.shot('3-camera');
  // the owner finishes hole 1 and films on hole 2. The camera forgets to move its hole counter, and films the same shot.
  await A.page.click('[data-act=hole-done]'); await A.page.waitForSelector('[data-act=next]'); await A.page.click('[data-act=next]'); await A.page.waitForFunction(() => /Hole 2/.test(document.querySelector('.holehead').textContent));
  await A.rec(1500);
  const p2 = b.r.players[1].id; await B.page.click(`[data-who="${p2}"]`); await B.rec(1500);
  assert.match(await B.head(), /Hole 1/, 'the camera is still counting hole 1');
  // then it catches up, and films an extra
  await B.page.click('[data-act=cam-hole][data-d="1"]'); await B.page.waitForFunction(() => /Hole 2/.test(document.querySelector('.holehead').textContent));
  await B.page.click('[data-who=extra]'); await B.rec(1200);
  b = await B.state(); assert.equal(b.r.clips.length, 3); assert.ok(b.r.clips.every((c) => c.t > 1.7e12), 'every clip remembers when it was filmed');

  // ---- the camera sends its clips. There is no share sheet in this browser, so they are saved as files.
  const files = []; B.page.on('download', async (d) => { const to = path.join(sent, d.suggestedFilename()); await d.saveAs(to); files.push(to); });
  assert.match(await B.page.textContent('[data-act=cam-send]'), /Send My Clips \(3\)/);
  await B.page.click('[data-act=cam-send]'); await B.page.waitForFunction(() => /All 3 Clips Sent/.test(document.body.textContent), null, { timeout: 30000 });
  for (let i = 0; i < 40 && files.length < 3; i++) await wait(250);
  assert.equal(files.length, 3); files.sort();
  assert.ok(files.every((f) => new RegExp('RoundReel_' + ownerId + '_c[a-z0-9]+_\\d{13}_[01]_(p[a-z0-9]+|x)_Nathaniel\\.(mp4|webm)$').test(f)), 'each file is named for the round, the moment, the hole and the player: ' + files.map((f) => path.basename(f)).join(', '));
  await B.page.click('[data-go=home]'); await B.page.waitForSelector('.rcard');
  assert.match(await B.page.textContent('.rcard'), /Camera for Solomon Rowland.*All clips sent.*3 clips/s); await B.shot('4-camera-home');
  assert.equal(await B.page.locator('.hero').count(), 0, 'a camera\u2019s round is not a round in progress of its own');

  // ---- the owner adds them: each lands on its hole by the time it was filmed
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=30', '-t', '1', '-pix_fmt', 'yuv420p', path.join(sent, 'plain.mp4')]);
  const stranger = path.join(sent, 'RoundReel_rzzzz9999_cabc123_1800000000000_0_p1_Sam.mp4'); copyFileSync(path.join(sent, 'plain.mp4'), stranger);
  await A.page.click('[data-act=cams]'); await A.page.waitForSelector('[data-camimport]');
  await A.page.setInputFiles('[data-camimport]', [...files, path.join(sent, 'plain.mp4'), stranger]);
  await A.page.waitForFunction(() => /Added 3 clips from Nathaniel\./.test(document.querySelector('[role=dialog]').textContent), null, { timeout: 30000 });
  const said = await A.page.textContent('[role=dialog]');
  assert.match(said, /1 belongs to a different round\./); assert.match(said, /1 file was not sent from a Round Reel camera\./); assert.match(said, /Nathaniel\s*3 clips/); await A.shot('5-added');
  let a = await A.state(); const mine = a.r.clips.filter((c) => !c.cam), theirs = a.r.clips.filter((c) => c.cam);
  assert.equal(a.r.clips.length, 5); assert.equal(theirs.length, 3); assert.ok(theirs.every((c) => c.cam === 'Nathaniel' && c.gid && c.dur > 0.5));
  assert.deepEqual(a.r.clips.map((c) => [c.h, c.cam ? 'cam' : 'own', c.x ? 'extra' : c.who]), [[0, 'own', mine[0].who], [0, 'cam', a.r.players[0].id], [1, 'own', mine[1].who], [1, 'cam', p2], [1, 'cam', 'extra']],
    'hole 1: the owner\u2019s shot then the camera\u2019s. Hole 2: the shot the camera filmed while still counting hole 1 is moved to hole 2 by its time, and the extra follows.');
  assert.ok(a.r.ht && a.r.ht[0] > 1.7e12, 'finishing a hole is timed');
  // handing the same files over again adds nothing
  await A.page.setInputFiles('[data-camimport]', files); await A.page.waitForFunction(() => /3 were already here\./.test(document.querySelector('[role=dialog]').textContent), null, { timeout: 30000 });
  assert.equal((await A.state()).r.clips.length, 5);
  await A.page.click('[data-act=cams-close]'); assert.match(await A.page.textContent('[data-act=cams]'), /Cameras/, 'the button now says there are cameras');
  // the Studio plays them like any other clip
  await A.page.click('[data-go=studio]'); await A.page.waitForSelector('#app.wide', { timeout: 15000 }); await wait(600); await A.shot('6-studio');

  // ---- with accounts on, an invite link waits through sign in
  const C = await phone('', true);
  await C.page.route('https://fake.supabase.co/**', (route) => { const u = { id: 'u3', email: 'cam@example.com', user_metadata: { name: 'Cam Era', full_name: 'Cam Era' } }; return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: route.request().method() === 'OPTIONS' ? '{}' : JSON.stringify({ access_token: 'a.b.c', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r', user: u }) }); });
  await C.page.goto(link); await C.page.waitForSelector('.login-form'); assert.equal(await C.page.locator('#invite').count(), 0, 'sign in comes first');
  await C.page.fill('[name=name]', 'Cam Era'); await C.page.fill('[name=email]', 'cam@example.com'); await C.page.fill('[name=password]', 'longenough1'); await C.page.click('button[type=submit]');
  await C.page.waitForSelector('[data-act=agree-tick]'); await C.page.click('[data-act=agree-tick]'); await C.page.click('[data-act=agree-yes]'); // the Terms and Privacy Policy are agreed to once, then the invite is still waiting
  await C.page.waitForSelector('#invite'); assert.match(await C.page.textContent('#invite'), /Solomon\u2019s Round/);
  await C.page.click('[data-act=join-drop]'); assert.equal(await C.page.locator('#invite').count(), 0, 'Not Now puts it away');
  // joining by pasting the link, from Start a New Video
  await C.page.click('[data-act=create]'); await C.page.click('[data-go=join]'); await C.page.waitForSelector('[data-joincode]'); await C.shot('7-join');
  await C.page.fill('[data-joincode]', 'not an invite'); await C.page.click('[data-act=join-paste]'); assert.match(await C.page.textContent('[role=status]'), /not a Round Reel invite/);
  await C.page.fill('[data-joincode]', link); await C.page.click('[data-act=join-paste]'); await C.page.waitForSelector('#invite'); await C.page.click('[data-act=join-go]');
  await C.page.waitForFunction(() => /Camera for Solomon Rowland/.test((document.querySelector('.holehead') || {}).textContent || ''));

  assert.deepEqual(errors, []);
  console.log('group: all checks passed');
} finally { if (browser) await browser.close(); server.kill(); }
