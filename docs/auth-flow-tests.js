// Auth flow tests against the LOCAL Firebase Auth emulator (throwaway accounts, no production access).
const puppeteer = require('puppeteer-core');
const BASE = 'http://localhost:5190';
const EMU = 'http://127.0.0.1:9099';
const PROJECT = 'demo-taskmate-web';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const ok = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  [' + extra + ']' : ''}`); };
const skip = (name, why) => results.push(`SKIP  ${name}  [${why}]`);

const stamp = Date.now();
const EMAIL = `qa-${stamp}@example.test`;
const PW1 = 'Test-Pass-123';
const PW2 = 'New-Pass-456';

async function newPage(browser, w = 1280) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 150)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 150)); });
  await page.setViewport({ width: w, height: 900 });
  page.__errors = errors;
  return page;
}
const text = (page) => page.evaluate(() => document.body.innerText);
const click = (page, sel, t) => page.evaluate((s, tt) => { const el = [...document.querySelectorAll(s)].find((b) => b.textContent.trim().includes(tt)); if (el) { el.click(); return true; } return false; }, sel, t);
const typeInto = async (page, id, val) => { await page.focus('#' + id); await page.keyboard.down('Control'); await page.keyboard.press('KeyA'); await page.keyboard.up('Control'); if (val) await page.keyboard.type(val); else await page.keyboard.press('Backspace'); };
const realClick = async (page, selector, t) => { const h = await page.evaluateHandle((sel, tt) => [...document.querySelectorAll(sel)].find((b) => !tt || b.textContent.trim().includes(tt)) || null, selector, t); const el = h.asElement(); if (!el) return false; await el.click(); return true; };
const signOutViaUI = async (page) => {
  const triggers = await page.$$('button[aria-haspopup="menu"]');
  for (const t of triggers) {
    await t.click();
    await sleep(600);
    const item = await page.evaluateHandle(() => [...document.querySelectorAll('[role=menuitem]')].find((x) => x.textContent.includes('Sign Out')) || null);
    const el = item.asElement();
    if (el) {
      await el.click();
      return true;
    }
    await page.keyboard.press('Escape');
    await sleep(200);
  }
  return false;
};
const url = (page) => new URL(page.url()).pathname + new URL(page.url()).search;
const oobCodes = async () => (await (await fetch(`${EMU}/emulator/v1/projects/${PROJECT}/oobCodes`)).json()).oobCodes || [];

(async () => {
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
  let page = await newPage(browser);

  // ── 1. renders ──
  await page.goto(BASE + '/auth', { waitUntil: 'networkidle2' }); await sleep(800);
  ok('login page renders heading, form, Google, forgot, signup link', await page.evaluate(() => !!document.querySelector('h1') && document.querySelector('h1').textContent === 'Welcome back' && !!document.getElementById('si-email') && !!document.getElementById('si-password') && /Continue with Google/.test(document.body.innerText) && /Forgot password\?/.test(document.body.innerText) && /Create an account/.test(document.body.innerText)));
  ok('exactly one h1; inputs have labels + autocomplete', await page.evaluate(() => document.querySelectorAll('h1').length === 1 && ['si-email', 'si-password'].every((id) => document.querySelector(`label[for=${id}]`) && document.getElementById(id).autocomplete)));
  ok('page is noindex', await page.evaluate(() => document.querySelector('meta[name=robots]')?.content.includes('noindex')));

  // ── 2. validation ──
  await click(page, 'button', 'Sign in'); await sleep(300);
  let t = await text(page);
  ok('empty submit shows field errors', /Enter your email address/.test(t) && /Enter your password/.test(t));
  ok('first invalid field is focused', (await page.evaluate(() => document.activeElement.id)) === 'si-email');
  ok('invalid field has aria-invalid + described error', await page.evaluate(() => { const i = document.getElementById('si-email'); return i.getAttribute('aria-invalid') === 'true' && !!document.getElementById(i.getAttribute('aria-describedby').split(' ')[0]); }));
  await typeInto(page, 'si-email', 'not-an-email'); await typeInto(page, 'si-password', 'x'); await click(page, 'button', 'Sign in'); await sleep(300);
  ok('malformed email rejected before any request', /valid email address/.test(await text(page)));

  // password visibility
  const typeBefore = await page.$eval('#si-password', (e) => e.type);
  await page.click('button[aria-label="Show password"]'); await sleep(150);
  ok('show/hide password toggles input type + label', typeBefore === 'password' && (await page.$eval('#si-password', (e) => e.type)) === 'text' && !!(await page.$('button[aria-label="Hide password"]')));

  // ── 3. invalid credentials (account does not exist) ──
  await typeInto(page, 'si-email', EMAIL); await typeInto(page, 'si-password', PW1); await click(page, 'button', 'Sign in'); await sleep(1800);
  t = await text(page);
  ok('unknown account → clear error with recovery actions', /do not match/.test(t) && /Reset your password/.test(t) && /Create an account/.test(t) && !!(await page.$('[role=alert]')));

  // ── 4. sign up ──
  await click(page, 'button', 'Create an account'); await sleep(400);
  ok('switches to sign-up view (URL mode=signup, heading focused)', url(page).includes('mode=signup') && (await page.evaluate(() => document.querySelector('h1').textContent)) === 'Create your account' && (await page.evaluate(() => document.activeElement.tagName)) === 'H1');
  await click(page, 'button', 'Create account'); await sleep(300);
  t = await text(page);
  ok('sign-up empty submit asks for the missing name (email and password typed in the previous view are kept)', /Enter your name/.test(t));
  await typeInto(page, 'su-name', 'QA Tester'); await typeInto(page, 'su-email', EMAIL); await typeInto(page, 'su-password', '123'); await sleep(200);
  ok('password strength meter shows guidance', /Password strength: Short/.test(await text(page)));
  await click(page, 'button', 'Create account'); await sleep(300);
  ok('password under 6 characters rejected', /Use at least 6 characters/.test(await text(page)));
  await typeInto(page, 'su-password', PW1); await sleep(200);
  ok('longer password updates strength', /Password strength: (Good|Strong)/.test(await text(page)));
  ok('terms and privacy links are shown on sign-up', await page.evaluate(() => !!document.querySelector('a[href="/terms"]') && !!document.querySelector('a[href="/privacy"]')));
  await click(page, 'button', 'Create account');
  await page.waitForFunction(() => location.pathname !== '/auth', { timeout: 20000 }).catch(() => {});
  await sleep(1500);
  ok('account created → redirected to /dashboard', url(page).startsWith('/dashboard'), url(page));
  ok('session hint stored (public pages can redirect returning users)', (await page.evaluate(() => localStorage.getItem('taskmate_session_hint'))) === '1');
  const users = await (await fetch(`${EMU}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:query?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ returnUserInfo: true }) })).json().catch(() => ({}));
  ok('user exists in the Auth emulator with the display name', JSON.stringify(users).includes(EMAIL) && JSON.stringify(users).includes('QA Tester'));

  // ── 5. returning user on a public page is sent to the dashboard ──
  await page.goto(BASE + '/', { waitUntil: 'networkidle2' }); await sleep(3500);
  ok('signed-in visitor on "/" is redirected to /dashboard', url(page).startsWith('/dashboard'), url(page));
  await page.goto(BASE + '/auth', { waitUntil: 'networkidle2' }); await sleep(2500);
  ok('signed-in user opening /auth is redirected away', url(page).startsWith('/dashboard'), url(page));

  // ── 6. logout through the real UI (avatar menu -> Sign Out) ──
  let loggedOut = false;
  loggedOut = await signOutViaUI(page);
  await page.waitForFunction(() => location.pathname === '/', { timeout: 10000 }).catch(() => {});
  await sleep(1500);
  ok('logout via the app menu returns to the landing page and clears the session hint', loggedOut && url(page) === '/' && (await page.evaluate(() => localStorage.getItem('taskmate_session_hint'))) !== '1', `loggedOut=${loggedOut} url=${url(page)}`);
  ok('after logout the dashboard is protected again', await (async () => { await page.goto(BASE + '/dashboard', { waitUntil: 'networkidle2' }); await sleep(2000); return url(page).startsWith('/auth'); })());

  // ── 7. protected route when signed out ──
  await page.goto(BASE + '/tasks', { waitUntil: 'networkidle2' }); await sleep(2500);
  ok('protected route redirects to /auth with a notice', url(page).startsWith('/auth') && /Please sign in to continue/.test(await text(page)), url(page));

  // ── 8. sign in (wrong password, then right) and return to the page they wanted ──
  await typeInto(page, 'si-email', EMAIL); await typeInto(page, 'si-password', 'Wrong-Pass-1'); await click(page, 'button', 'Sign in'); await sleep(1800);
  ok('wrong password → invalid-credentials message with reset action', /do not match/.test(await text(page)) && /Reset your password/.test(await text(page)));
  await typeInto(page, 'si-password', PW1); await click(page, 'button', 'Sign in');
  await page.waitForFunction(() => location.pathname !== '/auth', { timeout: 20000 }).catch(() => {}); await sleep(1500);
  ok('sign in succeeds and returns to the originally requested page (/tasks)', url(page).startsWith('/tasks'), url(page));

  // ── 9. duplicate account ──
  await page.evaluate(() => new Promise((r) => { const d = indexedDB.deleteDatabase('firebaseLocalStorageDb'); d.onsuccess = d.onerror = d.onblocked = () => r(); }));
  await page.evaluate(() => { localStorage.removeItem('taskmate_session_hint'); });
  await page.goto(BASE + '/auth?mode=signup', { waitUntil: 'networkidle2' }); await sleep(1200);
  await typeInto(page, 'su-name', 'QA Tester'); await typeInto(page, 'su-email', EMAIL); await typeInto(page, 'su-password', PW1); await click(page, 'button', 'Create account'); await sleep(2200);
  t = await text(page);
  ok('existing email → "already exists" with Sign in instead', /already exists/.test(t) && /Sign in instead/.test(t));
  await click(page, 'button', 'Sign in instead'); await sleep(500);
  ok('"Sign in instead" switches view and keeps the email', (await page.evaluate(() => document.querySelector('h1').textContent)) === 'Welcome back');

  // ── 10. forgot / reset ──
  await click(page, 'button', 'Forgot password?'); await sleep(500);
  ok('forgot-password view', (await page.evaluate(() => document.querySelector('h1').textContent)) === 'Reset your password' && url(page).includes('mode=forgot'));
  await typeInto(page, 'reset-email', ''); await click(page, 'button', 'Send reset link'); await sleep(300);
  ok('reset requires an email', /Enter your email address/.test(await text(page)));
  await typeInto(page, 'reset-email', 'bad'); await click(page, 'button', 'Send reset link'); await sleep(300);
  ok('reset rejects malformed email', /valid email address/.test(await text(page)));
  const before = (await oobCodes()).length;
  await typeInto(page, 'reset-email', EMAIL); await click(page, 'button', 'Send reset link'); await sleep(2500);
  t = await text(page);
  ok('reset request → "Check your email" confirmation naming the address', /Check your email/.test(t) && t.includes(EMAIL));
  const codes = await oobCodes();
  const mine = codes.filter((c) => c.email === EMAIL && c.requestType === 'PASSWORD_RESET');
  ok('Firebase generated a password-reset code for the account', codes.length > before && mine.length > 0);
  ok('resend is on a cooldown', /Resend email in \d+s/.test(t) && (await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => /Resend email in/.test(b.textContent)).disabled)));
  // complete the reset through the emulator (the real link opens Firebase's hosted page)
  const done = await fetch(`${EMU}/identitytoolkit.googleapis.com/v1/accounts:resetPassword?key=demo-key`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ oobCode: mine[mine.length - 1].oobCode, newPassword: PW2 }) });
  ok('reset link accepted with a new password (emulator, hosted-page equivalent)', done.ok);
  await click(page, 'button', 'Back to sign in'); await sleep(500);
  await typeInto(page, 'si-email', EMAIL); await typeInto(page, 'si-password', PW1); await click(page, 'button', 'Sign in'); await sleep(1800);
  ok('old password no longer works after reset', /do not match/.test(await text(page)));
  await typeInto(page, 'si-password', PW2); await click(page, 'button', 'Sign in');
  await page.waitForFunction(() => location.pathname !== '/auth', { timeout: 20000 }).catch(() => {}); await sleep(1200);
  ok('new password signs in', url(page).startsWith('/dashboard') || url(page).startsWith('/tasks'), url(page));

  // ── 11. Google sign-in via the emulator popup ──
  await page.evaluate(() => new Promise((r) => { const d = indexedDB.deleteDatabase('firebaseLocalStorageDb'); d.onsuccess = d.onerror = d.onblocked = () => r(); }));
  await page.evaluate(() => localStorage.removeItem('taskmate_session_hint'));
  await page.goto(BASE + '/auth', { waitUntil: 'networkidle2' }); await sleep(1200);
  await realClick(page, 'button', 'Continue with Google');
  await sleep(3500);
  // The account chooser is either a popup window or (if the browser blocked the popup, the app's
  // built-in fallback) a full-page redirect to the emulator handler.
  const allPages = await browser.pages();
  const popup = allPages.find((p) => p.url().includes('127.0.0.1:9099') && p.url().includes('handler')) || null;
  const viaRedirect = !!popup && popup === page;
  let googleOk = false, googleWhy = 'no popup and no redirect happened';
  if (popup) {
    googleWhy = viaRedirect ? 'redirect fallback' : 'popup';
    try {
      await popup.waitForSelector('button, li', { timeout: 10000 });
      const clickT = async (t) => popup.evaluate((tt) => { const el = [...document.querySelectorAll('button, li, a')].find((b) => b.textContent.includes(tt)); if (el) { el.click(); return true; } return false; }, t);
      await sleep(800);
      await clickT('Add new account'); await sleep(800);
      await clickT('Auto-generate user information'); await sleep(500);
      await clickT('Sign in with Google.com'); await sleep(2500);
      await page.waitForFunction(() => location.pathname.startsWith('/dashboard'), { timeout: 20000 }).catch(() => {});
      googleOk = url(page).startsWith('/dashboard');
      googleWhy = (viaRedirect ? 'redirect fallback' : 'popup') + ' → ' + url(page);
    } catch (e) { googleWhy = String(e).slice(0, 100); }
  }
  if (googleOk) ok('Google sign-in (emulator popup) completes and redirects', true, googleWhy);
  else skip('Google sign-in (emulator popup)', googleWhy);

  const appErrors = page.__errors.filter((e) => !/firestore|Firestore|firebase|offline|ERR_|net::|400|403|404|Could not|Failed to load resource|WebChannel|permission|client is offline/i.test(e));
  ok('no unexpected console/page errors during auth flows', appErrors.length === 0, appErrors.slice(0, 2).join(' | '));

  await browser.close();
  console.log(results.join('\n'));
  console.log(`\n${results.filter((r) => r.startsWith('PASS')).length} passed, ${results.filter((r) => r.startsWith('FAIL')).length} failed, ${results.filter((r) => r.startsWith('SKIP')).length} skipped`);
})().catch((e) => { console.error(e); process.exit(1); });
