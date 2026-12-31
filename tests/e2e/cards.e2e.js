// The extra cards (stakes, head to head, the bag, flyover, name tag, counter) and editing players after filming starts.
// Run with: npm run test:cards
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'tests/e2e/out'); mkdirSync(out, { recursive: true });
const PORT = 8787, URL = `http://localhost:${PORT}/`;
const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let browser;
try {
  await wait(800);
  browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', permissions: ['camera', 'microphone'] });
  const page = await ctx.newPage();
  await page.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; window.RR_FOLDS_OPEN = true; window.RR_NO_NOTES = true; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* no storage on a blank page */ } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const shot = (n) => page.screenshot({ path: path.join(out, `cards-${n}.png`) });
  const state = () => page.evaluate(() => { const s = JSON.parse(localStorage.getItem('round-reel-v1')); return s.draft || s.rounds.find((x) => x.id === s.current) || s.rounds[0]; });
  const top = () => page.evaluate(() => window.scrollTo(0, 0));

  // a name and a few club distances in the Profile, for the bag card
  await page.goto(URL + '#settings/profile'); await page.waitForSelector('[data-prof=name]');
  await page.fill('[data-prof=name]', 'John Doe'); for (const [c, y] of [['driver', 240], ['7i', 150], ['pw', 115], ['sw', 85]]) { await page.selectOption('[data-clubadd]', c); await page.fill(`[data-club="${c}"]`, String(y)); } await page.locator('[data-club="sw"]').blur();
  await page.evaluate(() => { location.hash = 'home'; }); await page.click('[data-act=create]'); await page.click('[data-act=create-round]'); await page.click('[data-act=add-player]'); await page.click('[data-act=add-blank]'); await page.waitForSelector('[data-player-name="1"]');
  // Custom gives any number of holes from 1 to 18
  await page.click('[data-holes=custom]'); await wait(200); assert.equal((await state()).holes, 3); await page.click('[data-act=holes-step][data-d="1"]'); await wait(200); assert.equal((await state()).holes, 4); assert.equal(await page.textContent('#holesn'), '4');
  await page.click('[data-act=holes-step][data-d="-1"]'); await page.click('[data-act=holes-step][data-d="-1"]'); await page.click('[data-act=holes-step][data-d="-1"]'); await wait(200); assert.equal((await state()).holes, 1); assert.ok(await page.locator('[data-act=holes-step][data-d="-1"]').isDisabled());
  await page.click('[data-holes="9"]'); await page.fill('[data-player-name="1"]', 'Sam Lee'); await page.click('[data-go=look]'); await page.waitForSelector('[data-act=start]');
  // every new card starts switched off, and Pro Layout switches on the three every round has
  let r = await state(); for (const k of ['stakes', 'flyover', 'contest', 'turn', 'lower', 'potr', 'bag', 'h2h', 'outro']) assert.equal(!!r.look[k], false, k + ' starts off');
  await page.click('[data-dd=tpl] summary'); await page.click('[data-use-tpl=pro]'); await wait(400);
  r = await state(); for (const k of ['stakes', 'flyover', 'contest', 'turn', 'lower', 'potr', 'h2h', 'outro']) assert.equal(!!r.look[k], ['turn', 'lower', 'outro', 'h2h', 'potr'].includes(k), k + ' in the Pro layout: the cards every round has, and the two a match adds'); assert.equal(r.look.counter || '', '');
  for (const k of ['lower', 'turn', 'outro', 'h2h', 'potr']) { await page.click(`[data-look-toggle=${k}]`); await wait(120); } // off again, to try each switch
  // switch each one on: the preview shows it, and the fields that go with it appear
  for (const k of ['h2h', 'bag', 'stakes', 'flyover', 'lower', 'contest', 'turn', 'potr', 'outro']) { await page.click(`[data-look-toggle=${k}]`); await wait(250); assert.equal((await state()).look[k], true, k); await top(); await shot('look-' + k); }
  await page.fill('[data-rx=stakes]', 'Loser Buys Lunch'); await page.fill('[data-look-text=outroText]', 'Next Round: Saturday'); await page.locator('[data-look-text=outroText]').blur();
  await page.click('[data-ctype=ld]'); await page.selectOption('[data-rx=contestH]', '0'); await page.click('[data-counter=pars]'); await wait(300); await top(); await shot('look-counter');
  r = await state(); assert.equal(r.stakes, 'Loser Buys Lunch'); assert.equal(r.look.outroText, 'Next Round: Saturday'); assert.deepEqual([r.contest.type, r.contest.h], ['ld', 0]); assert.equal(r.look.counter, 'pars');
  await page.click('[data-act=start]'); await page.waitForSelector('[data-act=tee]');
  // players can still be edited once the round has started: name, About and photo
  await page.click('[data-act=roster]'); await page.waitForSelector('[data-player-name="1"]'); assert.match(await page.textContent('h1'), /Edit Players/);
  await page.fill('[data-player-name="1"]', 'Sam Lee Jr'); await page.click('[data-act=pabout][data-i="1"]'); await page.fill('[data-pnick="1"]', 'Slammin Sam'); await page.locator('[data-pnick="1"]').blur();
  await page.setInputFiles(`[data-photo="${r.players[1].id}"]`, path.join(root, 'assets/par3.jpg')); await page.waitForSelector('[data-act=crop-save]'); await page.click('[data-act=crop-save]'); await wait(400);
  assert.equal(await page.locator('[data-act=del-player], [data-act=add-player]').count(), 0, 'who is playing cannot change once the round is on'); await shot('roster');
  await page.click('.btn.primary[data-go=film]'); await page.waitForSelector('[data-act=tee]');
  r = await state(); assert.equal(r.started, true); assert.equal(r.players[1].name, 'Sam Lee Jr'); assert.equal(r.players[1].nick, 'Slammin Sam'); assert.ok(r.photos[r.players[1].id], 'the photo was added to the round in play');
  // film one shot, then the Studio has the new cards in order ahead of the hole
  await page.click('[data-act=tee]'); await page.waitForSelector('[data-act=reopen]');
  // the arrow on a first hole with nothing filmed goes back to the opening, and from a player intro back to the opening
  await page.click('[data-act=reopen]'); await page.waitForSelector('[data-act=tee]'); assert.equal((await state()).stage, 'intro');
  await page.click('.deck [data-act=pintro]'); await page.waitForSelector('[data-pwho]'); await page.click('.bar [data-act=pintro]'); await page.waitForSelector('[data-act=side]'); assert.equal(await page.locator('[data-pwho]').count(), 0);
  await page.click('[data-act=tee]'); await page.waitForSelector('[data-act=camera], #rec'); if (await page.$('[data-act=camera]')) await page.click('[data-act=camera]'); await page.waitForSelector('#rec'); // the camera may still be open from the player intro page
  await page.click('#rec'); await wait(2600); if (await page.$('#count')) { await page.click('#rec'); await page.click('[data-delay="0"]'); await page.click('#rec'); await wait(2600); } await page.click('#rec');
  await page.waitForFunction(() => /1 clip on this hole/.test(document.body.textContent), null, { timeout: 20000 });
  assert.equal(await page.locator('[data-act=reopen]').count(), 0, 'once a shot is filmed the arrow goes to Rounds');
  // something missed earlier is filmed as an Extra and sent to where it belongs: a player's intro, then the round intro
  const take = async () => { await page.click('#rec'); await wait(2300); await page.click('#rec'); await page.waitForFunction(() => !document.getElementById('badge') || document.getElementById('badge').hidden, null, { timeout: 20000 }); await wait(900); };
  await page.click('[data-who=extra]'); await page.waitForSelector('[data-xto]'); assert.equal(await page.inputValue('[data-xto]'), '');
  await page.selectOption('[data-xto]', 'p:' + r.players[1].id); await wait(400); await shot('extra-to-player'); await take();
  let rr = await state(); let last = rr.clips[rr.clips.length - 1]; assert.deepEqual([last.h, last.pid, last.x], [-1, r.players[1].id, true]); assert.equal(await page.inputValue('[data-xto]'), '', 'the next extra goes right here again');
  await page.selectOption('[data-xto]', 'intro'); await wait(300); await take();
  rr = await state(); last = rr.clips[rr.clips.length - 1]; assert.deepEqual([last.h, !!last.pid, last.x], [-1, false, true]);
  await take(); rr = await state(); last = rr.clips[rr.clips.length - 1]; assert.deepEqual([last.h, last.x], [0, true], 'a plain extra stays on the hole');
  await page.click('[data-go=studio]'); await page.waitForSelector('[data-sel]');
  const labels = await page.$$eval('[data-sel]', (els) => els.map((e) => e.textContent.trim()));
  assert.deepEqual(labels.slice(0, 8), ['Intro', 'Intro clip', 'Sam', 'John', 'Versus', 'Bag', 'Stakes', 'Card'], labels.join(', ')); // the round intro and Sam's intro, both filmed late, are at the start; John, with no clip of his own, gets a card
  const at = (n) => labels.indexOf(n);
  for (const [i, n] of [[at('Versus'), 'versus'], [at('Bag'), 'bag'], [at('Stakes'), 'stakes'], [at('Card'), 'flyover'], [at('Card') + 1, 'shot']]) { await page.click(`[data-sel="${i}"]`); await wait(500); await top(); await shot('studio-' + n); }
  await page.click(`[data-sel="${at('Stakes')}"]`); await wait(300); assert.equal(await page.inputValue('.insp [data-rx=stakes]'), 'Loser Buys Lunch');
  await page.click(`[data-sel="${at('Card')}"]`); await wait(300); await page.fill('[data-hnote="0"]', 'Water Left'); await page.locator('[data-hnote="0"]').blur(); assert.equal((await state()).hnotes[0], 'Water Left');
  await page.click(`[data-sel="${at('Card') + 1}"]`); await wait(300); assert.equal(await page.locator('.insp [data-cv]').count(), 2, 'each player has a box for the challenge on its hole');
  await page.fill(`[data-cv="${r.players[0].id}"]`, '262'); await page.locator(`[data-cv="${r.players[0].id}"]`).blur(); assert.equal((await state()).contest.v[r.players[0].id], 262);
  assert.equal(await page.locator('.insp [data-act=roster]').count(), 1, 'Edit Players is in the Studio too');
  await page.evaluate(() => { window.RR_SIZE = 720; }); await page.click('[data-act=export]'); await page.waitForSelector('#result, .insp .warn', { timeout: 180000 });
  assert.ok(await page.$('#result'), 'the video was built: ' + (await page.textContent('.insp')).slice(-300));
  const secs = await page.$eval('#result', (v) => new Promise((ok) => { if (v.duration) ok(v.duration); else v.onloadedmetadata = () => ok(v.duration); }));
  assert.ok(secs > 4 + 4 + 3 * 4.5 + 4 + 4 * 1.5 && secs < 4 + 4 + 3 * 4.5 + 4 + 4 * 4 + 8, 'the two late intros, three cards, the flyover, the shot and the extra: ' + secs);
  // the built video is kept: after the app is reopened it is waiting in the Studio, with no rebuild
  assert.match(await page.textContent('.insp'), /built in \d+ seconds/);
  await page.reload(); await page.waitForSelector('[data-sel]'); // the app comes back on the Studio
  await page.waitForSelector('#result', { timeout: 20000 }); assert.match(await page.textContent('.insp'), /built [A-Z][a-z]{2} \d+/, 'it says when it was built');
  const again = await page.$eval('#result', (v) => new Promise((ok) => { if (v.duration) ok(v.duration); else v.onloadedmetadata = () => ok(v.duration); })); assert.ok(Math.abs(again - secs) < 0.2, 'the same video: ' + again);
  assert.equal(await page.locator('.insp a[download]').count(), 1, 'and it can be downloaded');
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  console.log('cards: all checks passed, video ' + secs.toFixed(1) + ' seconds');
} finally {
  if (browser) await browser.close();
  server.kill();
}
