// The computer way: nothing is filmed. Videos are uploaded in the Studio all at once, sorted one by one, and built. Run with: npm run test:desk
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, existsSync, utimesSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'); const { chromium } = createRequire(import.meta.url)('playwright');
const out = path.join(root, 'tests/e2e/out'); mkdirSync(out, { recursive: true });
const vid = (i) => path.join(out, `desk${i}.mp4`);
for (let i = 1; i <= 5; i++) { if (!existsSync(vid(i))) execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30:duration=4', '-f', 'lavfi', '-i', `sine=frequency=${300 + i * 100}:duration=4`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', vid(i)]); utimesSync(vid(i), new Date(2026, 0, 1, 10, i), new Date(2026, 0, 1, 10, i)); }
const server = spawn('python3', ['-m', 'http.server', '8797'], { cwd: root, stdio: 'ignore' }); const wait = (ms) => new Promise((r) => setTimeout(r, ms)); await wait(800);
const b = await chromium.launch();
try { const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' }); const page = await ctx.newPage(); page.on('pageerror', (e) => console.log('ERR', String(e)));
  await page.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; window.RR_DESK = true; window.RR_NO_NOTES = true; localStorage.setItem('round-reel-tour', '1'); });
  const st = () => page.evaluate(() => JSON.parse(localStorage.getItem('round-reel-v1')).rounds[0]);
  const tl = async () => (await page.$$eval('.tl .grp', (g) => g.map((x) => x.querySelector('span').textContent + ': ' + [...x.querySelectorAll('button')].map((q) => q.textContent.trim() + (q.classList.contains('un') ? '*' : '')).join(', ')))).join(' | ');
  await page.goto('http://localhost:8797/'); await page.screenshot({ path: path.join(out, 'dk-home.png') }); await page.click('[data-act=create]'); await page.click('[data-act=create-round]'); await page.fill('[data-player-name="0"]', 'Solomon Rowland'); await page.click('[data-act=add-player]'); await page.click('[data-act=add-blank]'); await page.fill('[data-player-name="1"]', 'Jake Miller'); await page.click('[data-holes="9"]'); await page.click('[data-go=look]'); await wait(300);
  await page.screenshot({ path: path.join(out, 'dk-look.png') }); assert.equal((await page.textContent('[data-act=start]')).trim(), 'Open the Studio'); await page.click('[data-act=start]'); await page.waitForSelector('[data-import-studio]'); console.log('after start:', await page.evaluate(() => location.hash)); await wait(500); await page.screenshot({ path: path.join(out, 'dk-empty.png') }); console.log('empty timeline:', await tl());
  await page.setInputFiles('[data-import-studio]', [5, 2, 4, 1, 3].map((i) => vid(i))); await page.waitForFunction(() => { const r = JSON.parse(localStorage.getItem('round-reel-v1')).rounds[0]; return r.clips.length === 5 && !document.querySelector('.uprow .muted').textContent.includes('Adding'); }, null, { timeout: 60000 }); await wait(800);
  assert.equal(await tl(), 'Open: Intro | Hole 1: Solomon 1*, Solomon 2*, Solomon 3*, Solomon 4*, Solomon 5* | Close: Final, Winner', 'five videos, oldest first, waiting to be sorted'); await page.screenshot({ path: path.join(out, 'dk-uploaded.png') });
  const place = async (v) => { await page.selectOption('[data-place]', v); await wait(400); };
  const r0 = await st(); const [p1, p2] = r0.players.map((p) => p.id);
  await place('intro'); await page.click('[data-act=next-un]'); await wait(300); await place('p:' + p1); await page.click('[data-act=next-un]'); await wait(300); await place('h:0'); console.log('three sorted:', await tl());
  await page.click('[data-act=next-un]'); await wait(300); await page.click(`[data-clipwho="${p2}"]`); await wait(300); await page.click('[data-act=next-un]'); await wait(300); await place('h:1'); await wait(300);
  const sorted = await tl(); console.log('all sorted:', sorted); assert.equal(sorted, 'Open: Intro, Intro clip, Solomon | Hole 1: Solomon 1, Jake 1 | Hole 2: Solomon 1 | Close: Final, Winner', 'each clip is where it was put'); const r1 = await st(); console.log('clips:', r1.clips.map((c) => `h${c.h}${c.x ? 'x' : ''}${c.pid ? 'p' : ''}${c.un ? '*' : ''}${c.who === p2 ? ' P2' : ''}`).join(', '), '| hole', r1.hole, 'done', r1.done);
  await page.fill('[data-clip-yd], [data-cyd], input[placeholder=Yards]', '150').catch((e) => console.log('yards field:', String(e).slice(0, 80)));
  await page.screenshot({ path: path.join(out, 'dk-edit.png') });
  for (const t of ['tracer', 'sound', 'share', 'build']) { await page.click(`[data-stab=${t}]`); await wait(300); } await page.screenshot({ path: path.join(out, 'dk-build.png') });
  await page.evaluate(() => { window.RR_SIZE = 720; }); await page.click('[data-act=export]'); await page.waitForSelector('#result, .insp .warn', { timeout: 240000 }); assert.ok(await page.$('#result'), 'the video builds'); console.log('build:', (await page.$('#result')) ? 'finished, ' + await page.$eval('#result', (v) => new Promise((res) => { const f = () => res(v.videoWidth + 'x' + v.videoHeight + ' ' + v.duration.toFixed(1) + 's'); if (v.readyState >= 1) f(); else v.onloadedmetadata = f; })) : 'FAILED ' + await page.textContent('.insp .warn'));
  await page.evaluate(() => { location.hash = 'film'; }); await wait(500); assert.equal(await page.evaluate(() => location.hash), '#studio', 'there is no filming page on a computer'); console.log('desk: all checks passed');
} finally { await b.close(); server.kill(); }
