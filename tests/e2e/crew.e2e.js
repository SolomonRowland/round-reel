// The two workspaces: the front door, the switch between Phone and Crew, and a Crew event from setup to the timeline.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), out = path.join(root, 'tests/e2e/out'); mkdirSync(out, { recursive: true });
const PORT = 8793, URL = `http://localhost:${PORT}/`;
const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
let browser;
try {
  await wait(900);
  browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: 'block', deviceScaleFactor: 2 });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/api.opengolfapi.org/**', (r) => r.abort());
  await page.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; window.RR_DOOR = true; window.RR_NO_NOTES = true; });
  const shot = async (name, full) => { await wait(250); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), name + ' does not scroll sideways'); await page.screenshot({ path: path.join(out, name + '.png'), fullPage: !!full }); };
  const ws = () => page.evaluate(() => localStorage.getItem('round-reel-workspace'));

  // a new user meets the front door first, and With a Crew opens the Crew workspace
  await page.goto(URL); await page.waitForSelector('.door');
  assert.equal(await page.locator('.doorpick').count(), 2); await shot('door');
  await page.click('[data-door=crew]'); await page.waitForSelector('#crew .c-brand');
  assert.equal(await ws(), 'crew'); assert.match(page.url(), /\/crew\/$/);
  // from then on the app opens in Crew
  await page.goto(URL); await page.waitForSelector('#crew .c-brand'); assert.match(page.url(), /\/crew\/$/, 'the app opens where it was left');
  // the switch goes to Phone and back, and Phone is remembered too
  await page.click('.c-ws [data-ws=phone]'); await page.waitForSelector('#app .ws');
  assert.equal(await ws(), 'phone'); assert.equal(await page.locator('.door').count(), 0, 'the front door is only shown once');
  await page.reload(); await page.waitForSelector('#app .ws'); assert.doesNotMatch(page.url(), /crew/);
  if (await page.locator('[data-act=tour-done]').count()) await page.click('[data-act=tour-done]');
  // the appearance chosen in Phone carries into Crew
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('round-reel-v1') || '{}'); s.profile = { ...(s.profile || {}), theme: 'dark', colors: 'navy', name: 'Sol' }; localStorage.setItem('round-reel-v1', JSON.stringify(s)); });
  await page.goto(URL + 'crew/'); await page.waitForSelector('#crew .c-brand');
  assert.deepEqual(await page.evaluate(() => [document.documentElement.dataset.theme, document.documentElement.dataset.colors]), ['dark', 'navy']);
  await page.click('[data-act=settings]'); assert.equal(await page.inputValue('[data-field=my-name]'), 'Sol', 'the name comes from the Round Reel profile');
  await page.click('.c-pick:text-is("Light")');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('round-reel-v1')).profile.theme), 'light', 'and Crew changes the same setting');
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('round-reel-v1')); s.profile.colors = 'green'; localStorage.setItem('round-reel-v1', JSON.stringify(s)); });
  await page.reload(); await page.waitForSelector('#crew .c-brand');

  // people, saved once
  await page.click('[data-act=people]');
  for (const [name, type] of [['Solomon', 'Player'], ['John', 'Player'], ['Daniel', 'Player'], ['Mike', 'Player'], ['Riley', 'Crew']]) {
    await page.click('[data-act=person-new]'); await page.fill('[data-field=p-name]', name); await page.click(`.c-pick:text-is("${type}")`);
    await page.fill('[data-field=p-phone]', '555 0100'); await page.click('[data-act=person-save]');
  }
  assert.equal(await page.locator('.c-person').count(), 6, 'five people and you'); await shot('crew-people', true);
  await page.click('[data-act=home]'); await shot('crew-home');

  // a nine hole event with three formats
  await page.click('[data-act=new]'); await page.fill('[data-field=name]', 'Saturday 2 v 2'); await page.fill('[data-field=date]', '2027-01-09');
  await page.click('.c-pick:text-is("Front 9")'); assert.match(await page.textContent('#play-note'), /9 holes, holes 1 to 9/);
  await page.click('text=Next: Players');
  for (const n of ['Solomon', 'John', 'Daniel', 'Mike']) await page.click(`.c-check:has-text("${n}")`);
  assert.equal(await page.textContent('.c-count'), '4');
  await page.click('text=Next: Format'); await page.click('.c-pick:text-is("Several Formats")');
  await page.selectOption('[data-field=seg-format][data-i="0"]', 'scramble'); await page.selectOption('[data-field=seg-score][data-i="0"]', 'holes');
  await page.selectOption('[data-field=seg-format][data-i="2"]', 'custom'); await page.fill('[data-field=custom-name]', 'Money Ball'); await page.click('.c-pick:text-is("Points")');
  await page.click('.c-check:has-text("Something is on the line")'); await page.fill('[data-field=stakes-text]', '$20 a man');
  assert.deepEqual(await page.locator('.c-card > .c-row > strong').allTextContents(), ['Holes 1 to 3', 'Holes 4 to 6', 'Holes 7 to 9']); await shot('crew-format', true);
  await page.click('text=Next: Teams'); assert.equal(await page.locator('.c-seat').count(), 4); await shot('crew-teams', true);
  await page.click('text=Next: Crew'); await page.click('.c-check:has-text("Riley")'); await page.selectOption('[data-field=crew-job]', 'Scorer');
  await page.click('text=Next: Rules'); assert.equal(await page.locator('.c-check:has-text("team picks one ball")').count(), 1, 'rules follow the format');
  await page.click('.c-check:has-text("Mulligans")'); await page.fill('[data-field=new-rule]', 'Winner picks the music'); await page.click('[data-act=custom-rule-add]');
  await page.click('.c-sticky-foot >> text=Save Event'); assert.equal(await page.textContent('#crew h1'), 'Saturday 2 v 2'); await shot('crew-event', true);

  // the day overview and tasks
  await page.click('[data-act=overview]'); const sheet = (await page.textContent('.c-sheet')).replace(/\s+/g, ' ');
  for (const part of ['Holes 1 to 3: Scramble, holes won.', 'Money Ball', '$20 a man', 'Riley', 'Mulligans', 'Winner picks the music']) assert.ok(sheet.includes(part), 'the overview has ' + part);
  await shot('crew-overview', true); await page.click('[data-act=hub]');
  await page.click('[data-act=tasks]'); await page.click('.c-check:has-text("Mic check")'); assert.match(await page.textContent('h1 + p'), /^1 of 14 done/); await page.click('[data-act=hub]');

  // logging follows the format: one ball per team in the scramble, one per player in the points game
  await page.click('[data-act=start]');
  assert.deepEqual(await page.locator('.c-player .c-name').allTextContents(), ['Blue team', 'Red team']);
  const play = async (name, results) => { await page.click(`.c-player:has-text("${name}")`); for (const r of results) { await page.click(`.c-pick:text-is("${r}")`); await page.click('[data-act=save-shot]'); } };
  await page.click('.c-pick:text-is("Fairway")'); await shot('crew-scorer');
  await page.click('[data-act=save-shot]'); await play('Blue team', ['Green', 'Holed']); await play('Red team', ['Rough', 'Green', 'Green', 'Holed']);
  assert.match(await page.textContent('.c-game'), /Scramble, holes won.*Blue 1 up thru 1/);
  for (let i = 0; i < 6; i++) await page.click('[data-act=hole][data-d="1"]');
  assert.deepEqual(await page.locator('.c-player .c-name').allTextContents(), ['Solomon', 'John', 'Daniel', 'Mike']);
  await play('Solomon', ['Green', 'Holed']); await play('John', ['Green', 'Green', 'Holed']); await play('Daniel', ['Green', 'Green', 'Holed']); await play('Mike', ['Green', 'Green', 'Green', 'Holed']);
  assert.match(await page.textContent('.c-game'), /Money Ball.*Blue 4, Red 3 pts thru 1/);
  for (const j of ['Notes', 'Camera', 'Audio']) { await page.click(`.c-tabs >> text=${j}`); assert.equal(await page.getAttribute('#crew', 'data-job'), j); await shot('crew-' + j.toLowerCase()); }
  await page.click('.c-tabs >> text=Notes'); await page.click('[data-act=highlight]');
  await page.click('.c-tabs >> text=Audio'); await page.click('.c-mic >> nth=0 >> button'); assert.equal(await page.locator('.c-mic.c-bad').count(), 1);
  await page.click('.c-tabs >> text=Scorer'); await page.click('[data-act=undo]'); await page.click('.c-tabs >> text=Audio'); assert.equal(await page.locator('.c-mic.c-bad').count(), 0, 'undo takes back the last entry');
  await page.click('[data-act=timeline]'); assert.match(await page.textContent('h1 + p'), /^20 entries/);
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('[data-act=export-csv]')]); assert.equal(file.suggestedFilename(), 'saturday-2-v-2-log.csv');
  // it is all still there after a reload, and the sample event opens
  await page.reload(); await page.waitForSelector('#crew .c-brand'); assert.equal(await page.locator('.c-tile').count(), 1);
  await page.click('[data-act=sample]'); await page.click('[data-act=start]'); assert.equal(await page.locator('[data-field=group]').count(), 1, 'several groups bring the group picker');

  // the Phone workspace is untouched: it opens on Rounds with the switch in the bar
  await page.click('[data-act=hub]'); await page.click('[data-act=home]'); await page.click('.c-ws [data-ws=phone]'); await page.waitForSelector('[data-act=create]');
  assert.equal(await page.textContent('.ws [aria-current]'), 'Phone'); await shot('phone-home');
  assert.deepEqual(errors, [], 'no page errors');
  console.log('crew: all checks passed');
} finally {
  if (browser) await browser.close();
  server.kill();
}
