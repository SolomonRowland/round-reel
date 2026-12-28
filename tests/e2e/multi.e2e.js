// Multiple Formats: set up a round with a different game on each stretch, play through it, and watch the score entry
// and the scoreboard follow the stretch each hole is in.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), out = path.join(root, 'tests/e2e/out');
mkdirSync(out, { recursive: true });
const PORT = 8794, URL = `http://localhost:${PORT}/`;
const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let browser;
try {
  await wait(800);
  browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', permissions: ['camera', 'microphone'], deviceScaleFactor: process.env.RR_SHOTS ? 2 : 1 }), page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; window.RR_FOLDS_OPEN = true; window.RR_NO_NOTES = true; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* private mode */ } });
  const state = () => page.evaluate(() => { const s = JSON.parse(localStorage.getItem('round-reel-v1')); return { s, d: s.draft, r: s.rounds.find((x) => x.id === s.current) || s.rounds[0] }; });
  const shot = (n) => page.screenshot({ path: path.join(out, `multi-${n}.png`), fullPage: true });
  const pick = async (dd, sel) => { await page.click(`details[data-dd="${dd}"] summary`); await page.click(sel); await wait(150); };
  const rows = () => page.$$eval('#stretches [data-stretch]', (L) => L.map((x) => x.querySelector('b').textContent + ' ' + x.querySelector('.num').textContent + ' ' + x.querySelector('summary').textContent.trim()));

  // ---- setup: Multiple Formats sits in the Format list and opens the stretches
  await page.goto(URL); await page.click('[data-act=create]'); await page.click('[data-act=create-round]'); await page.waitForSelector('details[data-dd=format]');
  await page.click('[data-holes="9"]');
  await pick('format', '[data-format=multi]');
  assert.equal((await page.textContent('details[data-dd=format] summary')).trim(), 'Multiple Formats');
  assert.deepEqual(await rows(), ['Holes 1\u20135 5 Stroke Play', 'Holes 6\u20139 4 Match Play'], 'two halves to start from');
  assert.equal((await state()).d.players.length, 2, 'match play brings a second player');
  await page.click('[data-act=seg-add]'); await wait(150);
  assert.deepEqual(await rows(), ['Holes 1\u20133 3 Stroke Play', 'Holes 4\u20135 2 Match Play', 'Holes 6\u20139 4 Match Play']);
  await page.click('[data-act=seg-step][data-i="1"][data-d="1"]'); await wait(150); // a hole moves from the last stretch to the middle one
  await page.click('[data-act=seg-step][data-i="2"][data-d="-1"]'); await wait(150); // and one from the last to the middle again
  assert.deepEqual((await rows()).map((x) => x.split(' ').slice(0, 2).join(' ')), ['Holes 1\u20133', 'Holes 4\u20137', 'Holes 8\u20139']);
  await page.click('[data-act=seg-step][data-i="1"][data-d="-1"]'); await wait(150);
  await pick('seg2', '[data-segf=skins][data-i="2"]');
  assert.deepEqual(await rows(), ['Holes 1\u20133 3 Stroke Play', 'Holes 4\u20136 3 Match Play', 'Holes 7\u20139 3 Skins']);
  await shot('1-setup');
  // a team game on one stretch turns Teams on, and four players arrive
  await pick('seg0', '[data-segf=scramble][data-i="0"]');
  let st = await state(); assert.equal(st.d.teams, true); assert.equal(st.d.players.length, 4);
  assert.deepEqual(st.d.segs, [{ format: 'scramble', n: 3 }, { format: 'match', n: 3 }, { format: 'skins', n: 3 }]);
  // removing a stretch hands its holes on; four stretches is the most
  await page.click('[data-act=seg-del][data-i="2"]'); await wait(150);
  assert.deepEqual(await rows(), ['Holes 1\u20133 3 Scramble', 'Holes 4\u20139 6 Match Play']);
  await page.click('[data-act=seg-add]'); await wait(150); await page.click('[data-act=seg-add]'); await wait(150);
  assert.equal((await rows()).length, 4); assert.equal(await page.locator('[data-act=seg-add]').count(), 0);
  await page.click('[data-act=seg-del][data-i="3"]'); await wait(150); await page.click('[data-act=seg-del][data-i="2"]'); await wait(150);
  assert.deepEqual(await rows(), ['Holes 1\u20132 2 Scramble', 'Holes 3\u20139 7 Match Play']);
  // 18 holes keeps each stretch's share
  await page.click('[data-holes="18"]'); await wait(150);
  assert.deepEqual(await rows(), ['Holes 1\u20134 4 Scramble', 'Holes 5\u201318 14 Match Play']);
  await page.click('[data-holes="custom"]'); await wait(150);
  for (let i = 0; i < 1; i++) { await page.click('[data-act=holes-step][data-d="1"]'); await wait(100); } // custom starts at 3: four holes, two and two
  st = await state(); assert.equal(st.d.holes, 4);
  await page.click('[data-act=seg-step][data-i="0"][data-d="1"]').catch(() => {}); await wait(150);
  const want = await rows();
  assert.equal(want.length, 2);
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('round-reel-v1')); s.draft.segs = [{ format: 'scramble', n: 2 }, { format: 'match', n: 2 }]; localStorage.setItem('round-reel-v1', JSON.stringify(s)); });
  await page.reload(); await page.waitForSelector('#stretches');
  assert.deepEqual(await rows(), ['Holes 1\u20132 2 Scramble', 'Holes 3\u20134 2 Match Play']);

  // ---- play: the score boxes and the hole title follow the stretch
  await page.click('[data-go=look]'); await page.waitForSelector('[data-act=start]'); await page.click('[data-act=start]');
  await page.waitForSelector('[data-act=tee]'); await page.click('[data-act=tee]');
  await page.waitForFunction(() => /Hole 1/.test(document.querySelector('.holehead').textContent));
  assert.match(await page.textContent('.holehead'), /Scramble/, 'the hole says which game is on');
  const done = async (n) => { await page.click('[data-act=hole-done]'); await page.waitForSelector('[data-act=next]'); if (n) await shot(n); await page.click('[data-act=next]'); await wait(250); };
  const boxes = () => page.$$eval('[data-score][data-d="1"]', (L) => L.map((b) => b.dataset.score));
  await page.waitForSelector('[data-score]');
  assert.deepEqual(await boxes(), ['T0', 'T1'], 'one score per team in the scramble');
  await page.click('[data-score=T1][data-d="1"]'); await wait(150); // the second team makes bogey
  await done('3-hole-end');
  await done(); // hole 2 halved in par
  await page.waitForFunction(() => /Hole 3/.test(document.querySelector('.holehead').textContent));
  assert.match(await page.textContent('.holehead'), /Match Play/);
  await page.waitForSelector('[data-score]');
  assert.equal((await boxes()).length, 4, 'a score per player once the scramble is over');
  await page.click('[data-act=hole-done]'); await page.waitForSelector('[data-act=next]');
  await shot('2-score');
  st = await state();
  assert.deepEqual(Object.keys(st.r.scores[0]).sort(), ['T0', 'T1']); assert.equal(Object.keys(st.r.scores[2]).length, 4);
  const sums = await page.evaluate(async () => {
    const E = await import('./js/engine.js'), s = JSON.parse(localStorage.getItem('round-reel-v1')), r = s.rounds.find((x) => x.id === s.current);
    const c = E.calc(r, 2), b = E.boardModel(r, 2, E.DEFAULT_LOOK, 0), f = E.fullModel(r, 1);
    return { games: c.S.map((x) => x.games), board: b.rows.map((x) => x.score), lead: f.lead };
  });
  assert.deepEqual(sums.games, [1, 0], 'the first team took the scramble'); assert.deepEqual(sums.board, ['AS', 'AS'], 'the match starts level');
  assert.match(sums.lead, /^SCRAMBLE: .* WINS$/);
  assert.deepEqual(errors, [], 'no page errors');
  console.log('multi e2e passed');
} finally {
  if (browser) await browser.close();
  server.kill();
}
