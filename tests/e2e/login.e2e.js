// Sign in: the preview page with accounts off, then create account and sign in against a stand-in for Supabase.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), PORT = 8771, URL = `http://localhost:${PORT}/`;
const out = path.join(root, 'tests/e2e/out');
const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: root, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));
const browser = await chromium.launch();
try {
  // accounts off: the app opens as always, and #login is only a preview
  let ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), page = await ctx.newPage();
  await page.addInitScript(() => { window.RR_CLOUD = { url: '', key: '' }; window.RR_FOLDS_OPEN = true; window.RR_NO_NOTES = true; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* no storage on a blank page */ } });
  await page.goto(URL); assert.ok(await page.locator('[data-act=create]').count(), 'with accounts off the app opens on Rounds');
  await page.goto(URL + '#login'); await page.waitForSelector('.login-form');
  assert.match(await page.textContent('.login'), /preview/i);
  await page.screenshot({ path: path.join(out, 'login-preview.png') });
  await ctx.close();

  // accounts on, with the Supabase calls answered here
  ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => { window.RR_CLOUD = { url: 'https://fake.supabase.co', key: 'public-key' }; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* no storage on a blank page */ } });
  const users = {}, calls = [];
  const session = (u) => ({ access_token: 'a.b.c', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r', user: u });
  await page.route('https://fake.supabase.co/**', async (route) => {
    const req = route.request(), url = req.url(), body = req.postDataJSON ? (() => { try { return req.postDataJSON(); } catch (e) { return {}; } })() : {};
    const json = (status, data) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(data) });
    if (req.method() === 'OPTIONS') return json(200, {});
    calls.push(url.replace('https://fake.supabase.co', ''));
    if (url.includes('/auth/v1/signup')) {
      if (users[body.email]) return json(422, { code: 'user_already_exists', msg: 'User already registered' });
      users[body.email] = { id: 'u1', email: body.email, password: body.password, user_metadata: body.data };
      return json(200, session(users[body.email]));
    }
    if (url.includes('/auth/v1/token')) { const u = users[body.email]; return u && u.password === body.password ? json(200, session(u)) : json(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' }); }
    return json(200, {});
  });
  await page.goto(URL); await page.waitForSelector('.login-form');
  assert.equal(await page.locator('[data-act=create]').count(), 0, 'with accounts on, sign in comes first');
  await page.click('button[type=submit]'); assert.match(await page.textContent('[role=alert]'), /full name/i);
  await page.fill('[name=name]', 'Sam'); await page.fill('[name=email]', 'sam@example.com'); await page.fill('[name=password]', 'short');
  await page.click('button[type=submit]'); assert.match(await page.textContent('[role=alert]'), /first and last/i, 'one word is not a full name');
  await page.fill('[name=name]', 'Sam Player'); await page.click('button[type=submit]'); assert.match(await page.textContent('[role=alert]'), /8 characters/);
  assert.equal(await page.inputValue('[name=email]'), 'sam@example.com', 'what was typed is kept after a message');
  await page.fill('[name=password]', 'longenough1'); await page.screenshot({ path: path.join(out, 'login-create.png') });
  await page.click('button[type=submit]'); await page.waitForSelector('[data-act=create]');
  await page.click('.gear'); await page.click('[data-go="settings/profile"]'); await page.waitForSelector('[data-prof=name]'); assert.match(await page.textContent('#app'), /Signed in as\s*sam@example\.com/, 'Settings shows who is signed in');
  assert.equal(await page.inputValue('[data-prof=name]'), 'Sam Player', 'the profile name comes from the account'); await page.click('[data-go=settings]'); assert.match(await page.textContent('[data-go="settings/profile"]'), /Sam Player · no handicap · sam@example\.com/, 'the Settings row shows the name and the account'); await page.click('[data-go=home]');
  // still signed in after a reload, with no call to the server
  const before = calls.length; await page.reload(); await page.waitForSelector('[data-act=create]'); assert.equal(calls.length, before, 'opening the app again needs no signal');
  // sign out, wrong password, then sign in
  await page.click('.gear'); await page.click('[data-go="settings/profile"]'); await page.waitForSelector('[data-prof=name]'); await page.click('[data-act=sign-out]'); assert.match(await page.textContent('.modal'), /Sign out\?.*Cancel\s*Sign Out/s, 'signing out asks with its own words'); await page.click('[data-act=ask-yes]'); await page.waitForSelector('.login-form');
  await page.click('[data-authmode=in]'); assert.equal(await page.locator('[name=name]').count(), 0, 'sign in does not ask for a name');
  await page.fill('[name=email]', 'sam@example.com'); await page.fill('[name=password]', 'wrongpass1'); await page.click('button[type=submit]');
  await page.waitForFunction(() => /do not match/.test(document.querySelector('[role=alert]').textContent));
  await page.screenshot({ path: path.join(out, 'login-signin.png') });
  await page.fill('[name=password]', 'longenough1'); await page.click('button[type=submit]'); await page.waitForSelector('[data-act=create]');
  // creating the same account again says so
  await page.click('.gear'); await page.click('[data-go="settings/profile"]'); await page.waitForSelector('[data-prof=name]'); await page.click('[data-act=sign-out]'); await page.click('[data-act=ask-yes]'); await page.waitForSelector('.login-form');
  await page.fill('[name=name]', 'Sam Player'); await page.fill('[name=email]', 'sam@example.com'); await page.fill('[name=password]', 'longenough1'); await page.click('button[type=submit]');
  await page.waitForFunction(() => /already has an account/.test(document.querySelector('[role=alert]').textContent));
  await ctx.close();

  // a brand new user: the front door, then the account, and only then the tour, on the home page
  ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => { window.RR_CLOUD = { url: 'https://fake.supabase.co', key: 'public-key' }; window.RR_DOOR = true; });
  await page.route('https://fake.supabase.co/**', (route) => { const u = { id: 'u2', email: 'new@example.com', user_metadata: { name: 'New Golfer', full_name: 'New Golfer' } }; return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: route.request().method() === 'OPTIONS' ? '{}' : JSON.stringify(session(u)) }); });
  await page.goto(URL); await page.click('[data-door=phone]'); await page.waitForSelector('.login-form');
  assert.equal(await page.locator('.tour').count(), 0, 'no tour over the sign in page'); await page.screenshot({ path: path.join(out, 'login-new-user.png') });
  await page.reload(); await page.waitForSelector('.login-form'); assert.equal(await page.locator('.tour').count(), 0, 'nor after the app is opened again');
  await page.fill('[name=name]', 'New Golfer'); await page.fill('[name=email]', 'new@example.com'); await page.fill('[name=password]', 'longenough1'); await page.click('button[type=submit]');
  await page.waitForSelector('.tour'); assert.equal(await page.textContent('.toursheet h2'), 'Welcome to Round Reel'); assert.match(page.url(), /#home$/, 'the tour starts on the home page');
  await page.screenshot({ path: path.join(out, 'tour-after-login.png') });
  for (let i = 0; i < 6; i++) await page.click('[data-act=tour-next]');
  assert.match(await page.textContent('[data-act=tour-done]'), /Start Using Round Reel/, 'the name came with the account, so there is no profile step'); await page.click('[data-act=tour-done]');
  await page.waitForSelector('[data-act=create]'); await page.reload(); await page.waitForSelector('[data-act=create]'); assert.equal(await page.locator('.tour').count(), 0, 'and the tour does not come back');
  await ctx.close();

  // no account: the app opens with one tap, even when the account server cannot be reached, and stays open
  ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => { window.RR_CLOUD = { url: 'https://fake.supabase.co', key: 'public-key' }; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* no storage on a blank page */ } });
  await page.route('https://fake.supabase.co/**', (route) => route.abort());
  await page.goto(URL); await page.waitForSelector('.login-form'); await page.click('[data-act=guest]'); await page.waitForSelector('[data-act=create]');
  await page.reload(); await page.waitForSelector('[data-act=create]'); assert.equal(await page.locator('.login-form').count(), 0, 'the choice is remembered');
  await page.click('.gear'); await page.click('[data-go="settings/profile"]'); await page.waitForSelector('[data-prof=name]'); assert.match(await page.textContent('#app'), /No account on this phone/);
  await page.click('[data-go=login]'); await page.waitForSelector('.login-form'); assert.equal(await page.locator('[data-act=guest]').count(), 0); await page.click('.login [data-go=home]'); await page.waitForSelector('[data-act=create]');
  assert.deepEqual(errors, []);
  console.log('login e2e passed');
} finally { await browser.close(); server.kill(); }
