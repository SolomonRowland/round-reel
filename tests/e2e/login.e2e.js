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
  await page.addInitScript(() => { window.RR_CLOUD = { url: 'https://fake.supabase.co', key: 'public-key' }; window.RR_AGREE = false; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* no storage on a blank page */ } });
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
    if (url.includes('/auth/v1/recover')) return json(200, {});
    if (url.includes('/auth/v1/user')) { const u = users['sam@example.com']; if (req.method() === 'PUT' && body.password) u.password = body.password; return json(200, u); }
    if (url.includes('/rest/v1/rpc/delete_account')) { delete users['sam@example.com']; return json(200, null); }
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
  // forgot password: ask for the link, then open it and choose a new password
  await page.click('[data-authmode=in]'); await page.click('[data-authmode=forgot]'); assert.equal(await page.locator('[name=password]').count(), 0, 'only the email is asked for');
  await page.fill('[name=email]', 'sam@example.com'); await page.click('button[type=submit]'); await page.waitForSelector('.login [role=status]'); assert.match(await page.textContent('.login [role=status]'), /link is on its way/);
  assert.ok(calls.some((c) => c.includes('/auth/v1/recover')), 'the reset email was asked for');
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), jwt = [b64({ alg: 'HS256', typ: 'JWT' }), b64({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + 3600 }), 'sig'].join('.');
  await page.goto('about:blank'); await page.goto(URL + '#access_token=' + jwt + '&refresh_token=r&expires_in=3600&token_type=bearer&type=recovery'); await page.waitForSelector('.login-form');
  assert.match(await page.textContent('.login .lead'), /Choose a new password/); assert.equal(await page.locator('[name=email]').count(), 0);
  await page.fill('[name=password]', 'brandnew123'); await page.click('button[type=submit]'); await page.waitForSelector('[data-act=create]'); assert.equal(users['sam@example.com'].password, 'brandnew123', 'the new password was saved');
  // an expired link says so and offers a new one
  await page.goto('about:blank'); await page.goto(URL + '#error=access_denied&error_code=otp_expired&error_description=expired'); await page.waitForSelector('.login-form'); assert.match(await page.textContent('.login [role=alert]'), /expired/); await page.click('.login [data-go=home]'); await page.waitForSelector('[data-act=create]');
  // privacy and terms open from Settings, and the account can be deleted
  await page.click('.gear'); await page.click('[data-go="legal/privacy"]'); await page.waitForFunction(() => /What stays on your phone/.test(document.querySelector('#app').textContent)); await page.click('[data-go=settings]');
  await page.click('[data-go="legal/terms"]'); await page.waitForFunction(() => /Your videos/.test(document.querySelector('#app').textContent)); await page.click('[data-go=settings]');
  await page.click('[data-go="settings/profile"]'); await page.click('[data-act=del-account]'); assert.match(await page.textContent('.modal'), /Delete your account\?/); await page.click('[data-act=ask-yes]');
  await page.waitForSelector('.login-form'); assert.match(await page.textContent('.login [role=status]'), /has been deleted/); assert.ok(!users['sam@example.com'], 'the account is gone');
  await page.click('.login a[href="#legal/privacy"]'); await page.waitForFunction(() => /What stays on your phone/.test(document.querySelector('#app').textContent)); await page.click('[data-go=login]'); await page.waitForSelector('.login-form');
  await ctx.close();

  // a brand new user: the front door, then the account, and only then the tour, on the home page
  ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => { window.RR_CLOUD = { url: 'https://fake.supabase.co', key: 'public-key' }; window.RR_AGREE = false; window.RR_DOOR = true; });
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
  await page.addInitScript(() => { window.RR_CLOUD = { url: 'https://fake.supabase.co', key: 'public-key' }; window.RR_AGREE = false; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* no storage on a blank page */ } });
  await page.route('https://fake.supabase.co/**', (route) => route.abort());
  await page.goto(URL); await page.waitForSelector('.login-form'); await page.click('[data-act=guest]'); await page.waitForSelector('[data-act=create]');
  await page.reload(); await page.waitForSelector('[data-act=create]'); assert.equal(await page.locator('.login-form').count(), 0, 'the choice is remembered');
  await page.click('.gear'); await page.click('[data-go="settings/profile"]'); await page.waitForSelector('[data-prof=name]'); assert.match(await page.textContent('#app'), /No account on this phone/);
  await page.click('[data-go=login]'); await page.waitForSelector('.login-form'); assert.equal(await page.locator('[data-act=guest]').count(), 0); await page.click('.login [data-go=home]'); await page.waitForSelector('[data-act=create]');
  await ctx.close();

  // saved data the app cannot use: it opens anyway, the bad round is left out, and a copy is set aside
  for (const [bad, want] of [['{"rounds":"x","looks":5}', 'create'], ['{"rounds":[null,{"id":"a"}],"current":"a"}', 'create'], ['{"rounds":[],"templates":[{"id":"pro","look":{"shape":{}}}],"draft":7}', 'any']]) {
    ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); page = await ctx.newPage();
    await page.addInitScript((v) => { window.RR_CLOUD = { url: '', key: '' }; window.RR_NO_NOTES = true; if (!sessionStorage.getItem('seeded')) { localStorage.setItem('round-reel-v1', v); localStorage.setItem('round-reel-tour', '1'); sessionStorage.setItem('seeded', '1'); } }, bad);
    await page.goto(URL); await page.waitForFunction(() => !document.querySelector('#loading'), null, { timeout: 8000 });
    if (want === 'create') { assert.ok(await page.locator('[data-act=create]').count(), 'the app opens: ' + bad); assert.equal(await page.evaluate(() => localStorage.getItem('round-reel-v1-aside')), bad, 'the unreadable copy is set aside'); }
    else if (await page.locator('#boot-fresh').count()) { await page.click('#boot-fresh'); await page.waitForSelector('[data-act=create]'); assert.equal(await page.evaluate(() => localStorage.getItem('round-reel-v1-aside')), bad); }
    await ctx.close();
  }
  // nobody gets in without agreeing to the Terms and the Privacy Policy: a guest, then someone with an account, and again when they change
  ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => { window.RR_CLOUD = { url: 'https://fake.supabase.co', key: 'public-key' }; try { localStorage.setItem('round-reel-tour', '1'); } catch (e) { /* no storage on a blank page */ } });
  const meta = []; await page.route('https://fake.supabase.co/**', (route) => { const u = { id: 'u3', email: 'ann@example.com', user_metadata: { name: 'Ann Golfer' } }, req = route.request(); if (req.method() === 'PUT') { try { meta.push(req.postDataJSON().data); } catch (e) { /* not json */ } } return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(req.url().includes('/user') ? u : { access_token: 'a.b.c', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r', user: u }) }); });
  await page.goto(URL); await page.waitForSelector('.login-form'); await page.click('[data-act=guest]'); await page.waitForSelector('[data-act=agree-yes]');
  assert.ok(await page.isDisabled('[data-act=agree-yes]'), 'the button waits for the tick'); assert.equal(await page.locator('[data-act=create]').count(), 0);
  await page.goto(URL + '#home'); await page.waitForSelector('[data-act=agree-yes]'); await page.goto(URL + '#studio'); await page.waitForSelector('[data-act=agree-yes]'); // no way round it
  await page.click('[data-go="legal/terms"]'); await page.waitForFunction(() => /Agreement/.test(document.querySelector('#app').innerText)); await page.click('[data-go=agree]'); await page.waitForSelector('[data-act=agree-tick]');
  await page.click('[data-act=agree-tick]'); assert.equal(await page.getAttribute('[data-act=agree-tick]', 'aria-checked'), 'true'); await page.click('[data-act=agree-yes]'); await page.waitForSelector('[data-act=create]');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('round-reel-v1')).agreed.v), 1, 'the agreement is kept on the phone');
  await page.reload(); await page.waitForSelector('[data-act=create]'); // asked once
  // creating an account afterwards records the agreement on the account
  await page.click('.gear'); await page.click('[data-go="settings/profile"]'); await page.click('[data-go=login]'); await page.waitForSelector('.login-form');
  await page.fill('[name=name]', 'Ann Golfer'); await page.fill('[name=email]', 'ann@example.com'); await page.fill('[name=password]', 'longenough1'); await page.click('button[type=submit]'); await page.waitForSelector('[data-act=create]');
  await page.waitForFunction(() => true); await new Promise((r) => setTimeout(r, 600)); assert.ok(meta.some((m) => m && m.agreed_version === 1 && m.agreed_at), 'the account carries the version and the date');
  // a newer version of the terms asks again
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('round-reel-v1')); s.agreed.v = 0; localStorage.setItem('round-reel-v1', JSON.stringify(s)); }); await page.reload(); await page.waitForSelector('[data-act=agree-yes]');
  assert.match(await page.textContent('h1'), /Terms Have Changed/i);
  await page.screenshot({ path: path.join(out, 'agree.png') });
  await ctx.close();
  assert.deepEqual(errors, []);
  console.log('login e2e passed');
} finally { await browser.close(); server.kill(); }
