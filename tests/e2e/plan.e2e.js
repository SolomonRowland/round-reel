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
  const strip = () => page.locator('.strip [data-preview]').allTextContents();
  const tog = (k) => page.locator(`[data-look-toggle=${k}]`).first();
  const look = () => page.evaluate(() => JSON.parse(localStorage.getItem('round-reel-v1')).draft.look);
  const addPlayer = async () => { await page.click('[data-act=add-player]'); await page.click('[data-act=add-blank]'); await wait(150); };
  const plan = async (p) => { await hash('settings/plan'); await page.click(`[data-plan=${p}]`); assert.equal(await page.getAttribute(`[data-plan=${p}]`, 'aria-pressed'), 'true'); };
  await page.goto(URL); await page.waitForSelector('[data-act=create]');
  assert.equal(await page.locator('.protag').count(), 0, 'Pro is the starting view: nothing is tagged');

  // ----- Pro: two layouts, and each fits the round
  await hash('layouts'); assert.deepEqual(await page.locator('.card.pad b').allTextContents(), ['Pro', 'Quick Start'], 'one Pro layout and one Quick Start layout');
  await page.click('[data-act=tpl-use][data-id=pro]'); await page.waitForSelector('[data-go=look]');
  assert.equal(await page.locator('[data-player-name]').count(), 1, 'the layout no longer adds players');
  await page.click('[data-go=look]'); await page.waitForSelector('[data-ltab=adv]');
  // on your own: nothing that needs an opponent
  let cards = await strip(); for (const n of ['Versus', 'Winner', 'Best Player', 'Stakes', 'Challenge']) assert.ok(!cards.includes(n), 'a solo round has no ' + n + ' card: ' + cards);
  for (const n of ['Intro', 'Players', 'Hole', 'Name Tag', 'Play', 'Scorecard', 'Turn', 'Outro']) assert.ok(cards.includes(n), 'Pro solo has ' + n + ': ' + cards);
  await page.click('[data-ltab=adv]'); await page.locator('details[data-fold=lk-cards] summary').click(); await page.locator('details[data-fold=lk-show] summary').click(); await wait(200);
  for (const k of ['h2h', 'stakes', 'contest', 'potr']) { assert.equal(await tog(k).getAttribute('aria-disabled'), 'true', k + ' is switched off for one side'); assert.equal(await tog(k).getAttribute('aria-pressed'), 'false'); }
  await tog('h2h').click({ force: true }); await page.waitForSelector('[data-act=note-ok]'); assert.match(await page.textContent('[role=alertdialog]'), /Needs an Opponent/); await page.click('[data-act=note-ok]'); await wait(150);
  assert.equal((await look()).h2h, true, 'the layout itself still has the card, ready for a match');
  await page.screenshot({ path: path.join(out, 'plan-pro-solo.png'), fullPage: true });
  // a second player: the match cards come on by themselves
  await page.click('[data-go=players]'); await page.waitForSelector('[data-act=add-player]'); await addPlayer(); await page.click('[data-go=look]'); await page.waitForSelector('[data-ltab=adv]');
  cards = await strip(); for (const n of ['Versus', 'Winner', 'Best Player']) assert.ok(cards.includes(n), 'a match has the ' + n + ' card: ' + cards);
  for (const k of ['h2h', 'stakes', 'contest', 'potr']) assert.equal(await tog(k).getAttribute('aria-disabled'), null, k + ' can be switched in a match');
  assert.equal(await tog('h2h').getAttribute('aria-pressed'), 'true'); assert.equal(await tog('potr').getAttribute('aria-pressed'), 'true');
  await page.screenshot({ path: path.join(out, 'plan-pro-match.png'), fullPage: true });

  // ----- Free, with that same Pro round still being set up
  await plan('free');
  await hash('home'); assert.match(await page.textContent('.proline'), /viewing the Free plan/i);
  await hash('layouts'); assert.deepEqual(await page.locator('.card.pad b').allTextContents(), ['Quick Start'], 'Free shows Quick Start and nothing else');
  assert.equal(await page.locator('[data-act=tpl-new], [data-act=tpl-edit], [data-act=tpl-use][data-id=pro]').count(), 0, 'no Pro layout, no new layout, no editing');
  await page.screenshot({ path: path.join(out, 'plan-free-layouts.png') });
  await hash('look'); await page.waitForSelector('[data-ltab=adv]');
  assert.equal(await page.locator('[data-dd=tpl]').count(), 0, 'there is no template to choose on Free'); assert.equal(await page.locator('[data-act=tpl-keep]').count(), 0);
  assert.deepEqual(await strip(), ['Intro', 'Play', 'Scorecard', 'Winner'], 'a Free match shows only what Free has');
  for (const k of ['replay', 'captions']) { assert.equal(await tog(k).getAttribute('aria-pressed'), 'false', k + ' is off on Free'); assert.ok(await tog(k).locator('.protag').count(), k + ' carries the Pro tag'); }
  await blocked('[data-look-toggle=replay]', /Slow-motion replays/); assert.equal(await tog('replay').getAttribute('aria-pressed'), 'false');
  for (const k of ['meet', 'holeCards', 'tracer', 'outro']) assert.equal(await tog(k).locator('.protag').count(), 0, k + ' is part of Free');
  assert.equal(await page.locator('[aria-pressed=true] .protag, .protag + [aria-pressed=true]').count(), 0, 'nothing tagged Pro is switched on');
  assert.equal(await page.locator('.prolock[aria-pressed=true]').count(), 0, 'nothing locked is switched on');
  assert.equal((await look()).status, true, 'Quick Start in a match shows who leads at each tee');
  assert.ok(await page.locator('[data-ltab=adv] .protag').count(), 'Advanced carries the Pro tag'); await blocked('[data-ltab=adv]', /Advanced layout settings/); assert.equal(await page.getAttribute('[data-ltab=ess]', 'aria-pressed'), 'true');
  // a Free switch works, and its card joins the preview
  await tog('holeCards').click(); await wait(250); assert.deepEqual(await strip(), ['Intro', 'Hole', 'Play', 'Scorecard', 'Winner']); await tog('holeCards').click(); await wait(200);
  await page.screenshot({ path: path.join(out, 'plan-free-layout.png'), fullPage: true });
  // players stop at four
  await page.click('[data-go=players]'); await page.waitForSelector('[data-act=add-player]'); await addPlayer(); await addPlayer();
  assert.equal(await page.locator('[data-player-name]').count(), 4); await blocked('[data-act=add-player]', /More than 4 players/); assert.equal(await page.locator('[data-player-name]').count(), 4);
  // Free on your own: the simplest video, with nothing about a match
  for (let i = 0; i < 3; i++) { await page.locator('[data-act=del-player]').last().click(); await wait(150); if (await page.$('[data-act=ask-yes]')) { await page.click('[data-act=ask-yes]'); await wait(150); } }
  assert.equal(await page.locator('[data-player-name]').count(), 1); await page.click('[data-go=look]'); await page.waitForSelector('[data-ltab=adv]');
  assert.deepEqual(await strip(), ['Intro', 'Play', 'Scorecard'], 'Free solo');
  await page.screenshot({ path: path.join(out, 'plan-free-solo.png'), fullPage: true });

  // ----- back to Pro: everything opens again, and the round has its Pro layout back
  await plan('pro'); await hash('layouts'); assert.equal(await page.locator('.protag').count(), 0);
  assert.deepEqual(await page.locator('.card.pad b').allTextContents(), ['Pro', 'Quick Start']);
  await hash('look'); await page.waitForSelector('[data-dd=tpl]'); cards = await strip(); for (const n of ['Players', 'Hole', 'Name Tag', 'Turn', 'Outro']) assert.ok(cards.includes(n), 'Pro is back with ' + n + ': ' + cards);
  assert.equal(await page.locator('.protag, .prolock').count(), 0); assert.equal(await tog('replay').getAttribute('aria-pressed'), 'true');
  await page.click('[data-ltab=adv]'); await wait(200); assert.equal(await page.getAttribute('[data-ltab=adv]', 'aria-pressed'), 'true');
  await hash('layouts'); await page.click('[data-act=tpl-new]'); await page.waitForFunction(() => location.hash === '#layout');
  assert.deepEqual(errors, []);
  console.log('plan: all checks passed');
} finally { await browser.close(); server.kill(); }
