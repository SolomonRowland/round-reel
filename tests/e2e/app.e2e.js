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
  await page.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; window.RR_FOLDS_OPEN = true; window.RR_NO_NOTES = true; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* no storage on a blank page */ } }); // these runs cover the app itself, with sign in off
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const shot = (n) => page.screenshot({ path: path.join(out, n + '.png') });
  const openFold = (id) => page.evaluate((f) => { const d = document.querySelector(`[data-fold=${f}]`); if (d && !d.open) d.querySelector('summary').click(); }, id);
  const noSideScroll = async (n) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'sideways scroll on ' + n);

  await page.goto(URL); await shot('01-home'); await noSideScroll('home');
  // settings: the gear opens a list with one row per section, and each row opens its own page
  const title = (t) => page.waitForFunction((x) => (document.querySelector('h1') || {}).textContent === x, t); // a tap changes the page a moment later
  await page.click('.gear'); await page.waitForSelector('.srow');
  assert.deepEqual(await page.locator('.srow b').allTextContents(), ['Profile', 'New Rounds', 'Players', 'Camera and Microphone', 'Appearance', 'Quick Start', 'Pro Tips', 'Help Center', 'Version History', 'Storage', 'Subscription', 'Privacy Policy', 'Terms of Use'], 'the sections of Settings');
  await shot('01a-settings'); await noSideScroll('settings');
  await page.click('[data-go="settings/profile"]'); await page.waitForSelector('[data-prof=name]'); await page.fill('[data-prof=name]', 'Solo');
  await page.fill('[data-prof=hcp]', '12'); assert.equal(await page.locator('[data-club]').count(), 0, 'the bag starts empty'); await page.selectOption('[data-clubadd]', 'driver'); await page.selectOption('[data-clubadd]', '5w'); await page.click('[data-act=club-del][data-id="5w"]'); assert.equal(await page.locator('[data-club]').count(), 1, 'a club can be taken out'); await page.fill('[data-club=driver]', '255'); await noSideScroll('profile'); await page.click('[data-act=set-save]'); await page.waitForSelector('.srow');
  assert.match(await page.textContent('#app'), /Saved\./, 'Save says so and goes back to Settings');
  assert.match(await page.textContent('[data-go="settings/profile"]'), /Solo · Handicap 12 · 1 club with distances/, 'the row shows the name and what is filled in');
  await page.click('[data-go="settings/look"]'); await page.click('[data-theme-pick=dark]'); assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark', 'dark appearance is applied');
  await page.click('[data-go=settings]'); await title('Settings'); await shot('01b-settings-dark'); await page.click('[data-go="settings/profile"]'); assert.equal(await page.inputValue('[data-club=driver]'), '255', 'club distances are kept'); await page.click('[data-go=settings]');
  await page.click('[data-go="settings/look"]'); await page.click('[data-theme-pick=light]'); await page.click('[data-go=settings]');
  // the Help Center: guides by topic, a search box, and the Shot Tracer guide with its steps
  await page.click('[data-go="settings/help"]'); await page.waitForSelector('[data-helpq]');
  const guides = await page.locator('#helplist .srow b').allTextContents(); assert.equal(guides.length, 14); assert.ok(guides.includes('Film With More Than One Phone')); assert.ok(guides.includes('Shot List and Gear')); assert.ok(guides.includes('Cards, Pop-Ups and Highlights')); assert.ok(guides.includes('Shot Tracer Guide'), 'the Shot Tracer guide is listed');
  await shot('01c-help'); await noSideScroll('help center');
  await page.fill('[data-helpq]', 'zoom'); assert.match(await page.textContent('#helplist'), /How do I zoom\?/, 'search finds an answer'); assert.equal(await page.evaluate(() => document.activeElement.dataset.helpq != null), true, 'and the box keeps the keyboard');
  await page.fill('[data-helpq]', 'qqqq'); assert.match(await page.textContent('#helplist'), /Nothing matches/);
  await page.fill('[data-helpq]', 'tracer'); await page.click('#helplist [data-go="settings/help/tracer"]'); await page.waitForSelector('ol.steps');
  assert.equal(await page.locator('ol.steps li').count(), 6, 'the tracer guide is six steps'); assert.match(await page.textContent('#app'), /Set Impact.*Set Landing.*Set Apex.*Adjust the flight.*Tips.*The line runs ahead of the ball.*Does the app find the ball by itself\?/s);
  await shot('01d-help-tracer'); await noSideScroll('tracer guide');
  await page.click('.srow >> nth=0'); await title('Scores, Games and Handicaps'); // Next goes to the following guide
  await page.click('[data-go="settings/help"]');
  assert.equal(await page.inputValue('[data-helpq]'), 'tracer', 'the search is still there on the way back'); await page.click('[data-go=settings]');
  await page.click('[data-go="settings/version"]'); await title('Version History'); assert.match(await page.textContent('#app'), /Update App/); assert.match(await page.textContent('#app'), /\(Current\)/); await page.click('[data-go=settings]');
  await page.click('[data-go="settings/storage"]'); await title('Storage'); assert.match(await page.textContent('#app'), /0 rounds and 4 layouts /); await page.click('[data-go=settings]');
  await page.click('[data-go="settings/rounds"]'); assert.equal(await page.getAttribute('[data-act=prof-fill]', 'aria-pressed'), 'true'); await page.click('[data-go=settings]');
  await page.click('[data-go=home]');
  await page.click('[data-act=create]'); await page.click('[data-act=create-round]'); await page.click('[data-act=add-player]'); await page.click('[data-act=add-blank]');
  assert.equal(await page.inputValue('[data-player-name="1"]'), '', 'other name fields start empty');
  assert.equal(await page.inputValue('[data-player-name="0"]'), 'Solo', 'Player 1 comes from the profile'); // player 2 is left empty and should become Player 2
  assert.equal((await page.evaluate(() => JSON.parse(localStorage.getItem('round-reel-v1')).draft.players[0].hcp)), 12, 'with the profile handicap');
  // photo: choose a wide picture, zoom and drag in the cropper, save a square
  await page.setInputFiles('[data-photo]', path.join(out, 'face.png'));
  await page.waitForSelector('#cropcv');
  await page.fill('[data-zoom]', '2'); await page.dispatchEvent('[data-zoom]', 'input');
  const box = await page.locator('#cropcv').boundingBox();
  await page.mouse.move(box.x + 150, box.y + 150); await page.mouse.down(); await page.mouse.move(box.x + 90, box.y + 150, { steps: 4 }); await page.mouse.up();
  await shot('02a-crop'); await page.click('[data-act=crop-save]');
  const dims = await page.evaluate(async () => { const s = JSON.parse(localStorage.getItem('round-reel-v1')); const im = new Image(); im.src = Object.values(s.draft.photos)[0]; await im.decode(); return [im.naturalWidth, im.naturalHeight]; });
  assert.deepEqual(dims, [256, 256], 'photo is saved as a square');
  await page.click('[data-act=add-player]'); await page.click('[data-act=add-blank]'); await page.click('[data-teams="1"]');
  await shot('02-players'); await noSideScroll('players');
  await page.click('[data-dd=format] summary'); await page.click('[data-format=custom]'); await page.fill('[data-custom-name]', 'Birdie hunt');
  await page.click('[data-cscore=points]'); await page.click('[data-cpoint=birdie][data-d="1"]'); await page.click('[data-ccount=total]');
  await shot('02b-custom'); await noSideScroll('custom');
  await page.click('[data-teams="0"]'); await page.click('[data-holes="9"]');
  // course lookup, with the course database stood in for: search, open a course, pick tees, use it, correct a hole
  const fakeCourse = { id: 'c1', course_name: 'Test Links Golf Club', city: 'Austin', state: 'TX', type: 'public', par: 72, holes: 18, address: '1 Fairway Dr, Austin, TX 78701, USA',
    tees: [{ tee_key: 'blue-male', tee_name: 'Blue', gender: 'Male', course_rating: 72.4, slope: 131 }, { tee_key: 'white-male', tee_name: 'White', gender: 'Male', course_rating: 70.1, slope: 124 }],
    holes_data: Array.from({ length: 18 }, (_, i) => ({ number: i + 1, par: [4, 5, 3][i % 3], handicap_index: ((i * 7) % 18) + 1, yardages: { blue: 400 + i, white: 350 + i, web: 400 + i } })) };
  await page.route('https://api.opengolfapi.org/**', (route) => route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify(route.request().url().includes('/search') ? { courses: [fakeCourse], total: 1 } : fakeCourse) }));
  await page.fill('[data-course-q]', 'test links'); await page.click('[data-act=course-search]');
  await page.waitForSelector('[data-act=course-view]'); assert.match(await page.textContent('[data-act=course-view]'), /Test Links Golf Club.*Austin, TX/s, 'a result shows the course name and where it is');
  await page.click('[data-act=course-view]'); await page.waitForSelector('[data-act=course-open]'); // picking a course applies it at once
  const detail = await page.textContent('.card:has([data-act=course-open])');
  assert.match(detail, /1 Fairway Dr/, 'the course page shows the address');
  assert.equal(await page.locator('[data-tee]').count(), 2, 'a set of tees listed twice shows once');
  assert.equal(await page.locator('table').count(), 0, 'no scorecard is shown up front');
  await page.click('[data-tee=white]'); await page.selectOption('[data-start]', { value: '8' }); await shot('02c-course'); await noSideScroll('course page');
  const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem('round-reel-v1')).draft);
  let dr = await draft(); assert.deepEqual([dr.course.tee, dr.start, dr.pars[0], dr.yards[0], dr.yards[1], dr.look.label], ['White', 8, 3, 358, 350, 'Test Links'], 'the round takes the course, the tees and the starting hole');
  assert.match(await page.textContent('.card:has([data-act=course-open]) .note'), /hole 9, par 3, 358 yards from the White tees/, 'it says what the video will open on');
  await page.selectOption('[data-start]', { value: '0' }); dr = await draft(); assert.deepEqual([dr.pars[1], dr.yards[0], dr.yards[8], dr.si[1]], [5, 350, 358, 8], 'moving the starting hole moves every hole');
  await page.click('[data-act=card-edit]'); await page.selectOption('[data-ch=par][data-h="0"]', '5'); await page.fill('[data-ch=yards][data-h="2"]', '199'); await page.fill('[data-ch=si][data-h="3"]', '2');
  assert.equal(await page.inputValue('[data-ch=si][data-h="3"]'), '2', 'moving from box to box keeps what was typed');
  await page.click('[data-act=card-edit]'); assert.match(await page.textContent('[data-act=card-edit]'), /3 changed/, 'corrections are counted'); await shot('02d-course-fixed');
  await page.click('[data-tee=blue]'); dr = await draft(); assert.deepEqual([dr.pars[0], dr.yards[0], dr.yards[2], dr.si[3]], [5, 400, 402, 2], 'changing tees moves every distance and keeps a corrected par');
  await page.click('[data-act=card-edit]'); await page.click('[data-act=course-reset]'); dr = await draft(); assert.deepEqual([dr.pars[0], dr.si[3], dr.course.tee], [4, 4, 'Blue'], 'the course numbers can be put back');
  await page.click('[data-act=course-clear]'); assert.match(await page.textContent('.modal'), /Remove this course\?.*Cancel.*Remove/s, 'removing a course asks first'); await page.click('[data-act=ask-yes]'); assert.equal((await draft()).course, undefined, 'the course can be removed');
  await page.click('[data-go=look]');
  for (const s of ['Ticker', 'Classic', 'Minimal', 'Pills', 'Blade', 'Tour', 'Marquee', 'Outline', 'Colors', 'Broadcast']) { await page.click(`[data-look-style=${s}]`); await wait(150); await shot('03-look-' + s); }
  await page.click('[data-preview=recap]'); await wait(1300); await shot('04-look-recap');
  for (const c of ['Marks', 'Paper', 'Chalk', 'Ink', 'Grid']) { await page.click(`[data-look-card=${c}]`); await wait(200); assert.equal((await draft()).look.card, c, 'the scorecard style is kept'); await shot('04-look-card-' + c); }
  await page.click('[data-preview=intro]'); await shot('05-look-intro');
  await page.click('[data-preview=winner]'); await shot('06-look-final');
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
  await page.click('[data-act=music-on]'); await page.click('[data-act=sample][data-id=sunny]'); await wait(900);
  assert.match(await page.textContent('.prow.playing'), /Playing now/, 'the song being sampled is marked as playing'); await shot('06e-look-music-playing');
  await page.click('[data-act=sample][data-id=sunny]'); assert.equal(await page.locator('.prow.playing').count(), 0, 'tapping again stops it'); await page.click('[data-track=sunny]'); await shot('06d-look-music');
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
    if (hole === 1) { // distance and club for the next shot; the owner's own bag points out a club
      assert.equal(await page.locator('[data-nextclub]').count(), 0, 'no club is asked for while filming');
      await page.click('[data-who]:nth-child(2)'); assert.equal(await page.locator('[data-nextyd]').count(), 0, 'the tee shot does not ask for the distance twice'); await page.fill('[data-yards]', '152'); await page.locator('[data-yards]').blur(); await shot('08f-film-details');
    }
    await page.click('#rec'); await wait(2200);
    if (hole === 0) await shot('08-film-recording');
    if (hole === 0) { // changing par mid clip must not reset the record button
      await page.click('[data-par="3"]');
      assert.equal(await page.getAttribute('#rec', 'aria-pressed'), 'true', 'record button stays on');
      assert.ok(await page.isVisible('#badge'), 'timer stays visible');
    }
    await page.click('#rec'); await page.waitForFunction((n) => document.body.textContent.includes(n + ' clip on this hole'), 1, { timeout: 20000 });
    if (hole === 0) { // Redo deletes the take just filmed, then it is filmed again
      await page.click('[data-act=redo]'); assert.match(await page.textContent('.modal'), /Delete this take\?/, 'Redo asks before it deletes');
      await page.click('[data-act=ask-no]'); assert.equal(await page.locator('#saved').count(), 1, 'Cancel keeps the take');
      await page.click('[data-act=redo]'); await page.click('[data-act=ask-yes]'); await page.waitForFunction(() => document.body.textContent.includes('0 clips on this hole'), null, { timeout: 10000 });
      assert.equal(await page.locator('[data-act=redo]').count(), 0, 'Redo goes away once used');
      await page.click('#rec'); await wait(2200); await page.click('#rec'); await page.waitForFunction(() => document.body.textContent.includes('1 clip on this hole'), null, { timeout: 20000 });
      await shot('08c-film-redo');
    }
    if (hole === 1) { // the clip just saved can be starred, noted and moved to the player who really hit it
      assert.match(await page.textContent('#saved'), /Shot 1 · Player 2.*152 yards/s, 'the saved card says what the clip was filed as');
      await page.click('[data-act=lc-star]'); await page.click('[data-act=lc-note]'); await page.click('[data-tag="Great shot"]'); await page.fill('[data-clipnote]', 'Great shot, off the tree');
      await page.click('[data-act=lc-who]'); await page.click('[data-lcwho]:nth-child(3)');
      const last = (await page.evaluate(() => JSON.parse(localStorage.getItem('round-reel-v1')).rounds[0])).clips.slice(-1)[0];
      assert.deepEqual([!['p1', 'p2'].includes(last.who), last.star, last.note, last.club || '', last.yd], [true, true, 'Great shot, off the tree', '', 152], 'star, note, club and distance are kept with the clip');
      assert.match(await page.textContent('#saved'), /Shot 1 · Player 3/, 'Wrong Player moves the clip');
      await page.click('[data-act=lc-who]'); await page.click('[data-lcwho]:nth-child(2)'); await shot('08e-film-saved');
      assert.match(await page.textContent('[data-who]:nth-child(2)'), /Shot 2/, 'the picker counts the moved clip');
      await page.click('[data-who]:nth-child(1)');
    }
    if (hole === 1) assert.match(await page.textContent('[data-who]:nth-child(2)'), /1 (shot )?filmed/, 'tally shows on the picker');
    if (hole === 0) { // an extra does not count as a shot, and the player's count carries on after it
      // the zoom slider: left is normal, right zooms in
      await page.locator('[data-camzoom]').evaluate((el) => { el.value = '2'; el.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(300);
      assert.equal(await page.textContent('#zoomval'), '2.0×', 'the zoom readout follows the slider'); await shot('08d-film-zoom');
      await page.click('[data-who=extra]'); await page.click('#rec'); await wait(1200); await page.click('#rec');
      await page.waitForFunction(() => document.body.textContent.includes('2 clips on this hole'), null, { timeout: 20000 });
      assert.match(await page.textContent('[data-who]:nth-child(1)'), /1 (shot )?filmed/, 'extra is not counted as a shot');
      await shot('08b-film-extra');
      await page.click('[data-who]:nth-child(1)');
      assert.match(await page.textContent('body'), /shot 2 for Solo/, 'shot count resumes after an extra');
    }
    await page.click('[data-par="5"]'); await page.fill('[data-yards]', '512');
    await page.click('[data-score][data-d="-1"]');
    await noSideScroll('film');
    await page.click('[data-act=hole-done]'); await wait(1300); await shot('09-film-recap-' + (hole + 1));
    if (hole === 0) {
      await page.click('[data-act=next]'); await page.waitForSelector('#rec');
      // a phone turned sideways: the picture and the record button are both on screen with no scrolling
      await page.setViewportSize({ width: 844, height: 390 }); await wait(300);
      const fb = await page.locator('#frame').boundingBox(), rb = await page.locator('#rec').boundingBox();
      assert.ok(fb.height > 280 && fb.y >= 0 && fb.y + fb.height <= 390, 'sideways, the picture fills the height');
      assert.ok(rb.y >= 0 && rb.y + rb.height <= 390 && rb.x > fb.x + fb.width, 'sideways, the record button sits beside the picture');
      await shot('08g-film-sideways'); await noSideScroll('film sideways');
      await page.setViewportSize({ width: 390, height: 844 }); await wait(200);
      // the Rounds tab leads with the round in progress
      await page.click('[data-go=home]'); assert.match(await page.textContent('.hero'), /Round in progress.*Hole 2/s, 'home leads with the round in progress'); await shot('08h-home-live');
      await page.click('.hero [data-act=open]'); await page.click('[data-act=camera]'); await page.waitForSelector('#rec');
    }
  }
  assert.ok((await page.evaluate(() => localStorage.getItem('round-reel-v1'))).includes('"Player 2"'), 'empty name falls back to its hint');
  // start timer: tap record, count down 5 seconds, then it records by itself
  await page.click('[data-act=next]'); await page.waitForSelector('#rec');
  await openFold('cam'); await page.click('[data-delay="5"]'); await page.click('#rec');
  await page.waitForSelector('#count'); await shot('09b-countdown');
  assert.ok(!(await page.isVisible('#badge')), 'not recording during the countdown');
  await page.click('#rec'); assert.equal(await page.$('#count'), null, 'second tap cancels');
  await page.click('#rec'); await page.waitForSelector('#badge:not([hidden])', { timeout: 8000 });
  assert.equal(await page.$('#count'), null, 'countdown is gone once recording');
  await wait(1200); await page.click('#rec');
  await page.waitForFunction(() => document.body.textContent.includes('1 clip on this hole'), null, { timeout: 20000 });
  // finish the round and film a closing video for the final scorecard to play over
  await page.click('[data-act=finish]'); await page.waitForSelector('[data-act=outro]'); await shot('09c-final-screen');
  await page.click('[data-act=outro]'); await page.click('[data-act=camera]'); await page.waitForSelector('#rec'); await openFold('cam'); await page.click('[data-delay="0"]');
  await page.click('#rec'); await wait(2200); await page.click('#rec'); await page.waitForFunction(() => document.body.textContent.includes('Closing video filmed'), null, { timeout: 20000 });
  await shot('09d-closing-video'); await page.click('[data-act=outro-done] >> nth=1'); await page.waitForSelector('[data-go=studio]');
  await page.click('[data-go=studio]'); await wait(300);
  await page.setViewportSize({ width: 1280, height: 800 }); await wait(200); await shot('10-studio'); await noSideScroll('studio');
  await page.click('[data-sel="2"]'); await wait(500); await shot('11-studio-clip');
  // music can be set part by part, and the song can be switched in the studio
  await page.click('[data-mlev="2"]'); assert.equal(await page.getAttribute('[data-mlev="2"]', 'aria-pressed'), 'true', 'this part is set to loud');
  await page.click('[data-track=topdown]'); assert.equal(await page.getAttribute('[data-track=topdown]', 'aria-pressed'), 'true', 'song switched in the studio');
  // shot tracer: three taps in its own screen put a line on a shot, and the video is then built with it
  for (let i = 0; i < await page.locator('[data-sel]').count(); i++) { await page.click(`[data-sel="${i}"]`); await wait(250); if (await page.locator('[data-act=trace-edit]').count()) break; } // the first part that is a golf shot
  await page.click('[data-act=trace-edit]'); await page.waitForSelector('#trxcv'); await page.waitForFunction(() => document.getElementById('trxv').readyState >= 2, null, { timeout: 15000 }); await wait(500);
  const tapPic = async (fx, fy) => { const b = await page.locator('#trxcv').boundingBox(); await page.mouse.move(b.x + b.width * fx, b.y + b.height * fy); await page.mouse.down(); await wait(60); await page.mouse.up(); await wait(450); };
  await tapPic(0.3, 0.8); await page.click('[data-tx=setA]'); assert.match(await page.textContent('#trxpanel'), /Set Landing/); await tapPic(0.7, 0.5); await page.click('[data-tx=setB]'); await page.waitForFunction(() => /Set Apex/.test(document.getElementById('trxpanel').textContent), null, { timeout: 40000 }); await page.click('[data-tx=setM]'); await page.waitForFunction(() => /Adjust the Flight/.test(document.getElementById('trxpanel').textContent), null, { timeout: 30000 });
  await shot('11c-tracer'); await noSideScroll('tracer'); await page.click('[data-tx=done]'); await page.waitForSelector('[data-act=trace-edit]'); await wait(300);
  const tr = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('round-reel-v1')), r = s.rounds.find((x) => x.id === s.current) || s.rounds[0]; return { tr: r.clips.map((c) => c.tr).filter(Boolean), on: r.look.tracer }; });
  assert.equal(tr.tr.length, 1, 'the tracer is saved on the clip'); assert.ok(tr.tr[0].a && tr.tr[0].m && tr.tr[0].b && tr.tr[0].dur > 0.25, 'as three marks and a time in the air'); assert.ok(tr.on, 'and tracers are turned on');
  assert.match(await page.textContent('body'), /Change the Tracer/, 'the shot now offers to change its tracer'); await shot('11c-studio-tracer');
  await page.evaluate(() => { window.RR_SIZE = 720; });
  await page.click('[data-act=export]');
  await page.waitForSelector('.modal.dark', { timeout: 5000 }); await shot('11b-building');
  let sawLeft = false; const leftWatch = setInterval(async () => { try { if (/left|almost done/.test(await page.textContent('#proglabel', { timeout: 300 }))) sawLeft = true; } catch (e) { /* the build has finished */ } }, 250);
  await page.waitForSelector('#result, .insp .warn', { timeout: 120000 });
  clearInterval(leftWatch);
  await shot('12-exported');
  // the build said how long was left, and the raw clips can be backed up: one file per clip, named by where it belongs
  assert.ok(sawLeft, 'the build showed how long was left');
  { const got = []; const on = (d) => got.push(d.suggestedFilename()); page.on('download', on);
    const n = await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('round-reel-v1')); return (s.rounds.find((x) => x.id === s.current) || s.rounds[0]).clips.length; });
    await page.click('[data-act=backup]'); await page.waitForFunction(() => /backed up/.test(document.getElementById('app').textContent), null, { timeout: 30000 }); await wait(500); page.off('download', on);
    assert.equal(got.length, n, 'every clip was handed over: ' + got.join(', ')); assert.ok(got.every((f) => /^round-reel-\d{4}-\d\d-\d\d-(intro|closing|hole\d+)-\d+\.(mp4|webm|m4a|mov)$/.test(f)), got.join(', ')); assert.equal(new Set(got).size, n, 'no two files share a name'); }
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
  // the Studio tab names the course, the game and who played, and says where the round stands
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('round-reel-v1')); s.rounds[0].course = { name: 'Test Links Golf Club', tee: 'White' }; localStorage.setItem('round-reel-v1', JSON.stringify(s)); });
  await page.goto(URL + '#studios'); await page.reload(); await page.waitForSelector('.rcard');
  assert.match(await page.textContent('.rcard'), /Test Links Golf Club.*9 holes.*White tees.*Solo, Player 2, Player 3.*Finished.*Video built.*clips.*Open in Studio/s, 'a round on the Studio tab shows its course and details');
  await shot('12b-studio-tab'); await noSideScroll('studio tab');
  // deleting asks first: Cancel keeps the round, Delete removes it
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
