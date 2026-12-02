// Notification-permission + Lottie loader tests, LOCAL emulator build, throwaway Pro account.
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const BASE = 'http://localhost:5191';
const SHOTS = process.argv[2];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const ok = (n, c, x = '') => { results.push({ name: n, pass: !!c, extra: x }); console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  ' + x : '')); };
const clickBtn = (p, t, sel = 'button') => p.evaluate((t, sel) => { const e = [...document.querySelectorAll(sel)].find((x) => x.innerText.trim().includes(t) && !x.disabled); if (e) { e.click(); return true; } return false; }, t, sel);

// Stub the browser permission APIs before any page script runs.
const stub = (initial, onRequest) => `(() => {
  let state = ${JSON.stringify(initial)};
  const listeners = [];
  Object.defineProperty(Notification, 'permission', { get: () => state, configurable: true });
  Notification.requestPermission = async () => { window.__asked = (window.__asked || 0) + 1; state = ${JSON.stringify(onRequest)} || state; return state; };
  window.__setPerm = (s) => { state = s; listeners.forEach((l) => l()); };
  const q = navigator.permissions.query.bind(navigator.permissions);
  navigator.permissions.query = async (d) => d && d.name === 'notifications' ? { get state() { return state === 'default' ? 'prompt' : state; }, addEventListener: (e, l) => listeners.push(l), removeEventListener() {} } : q(d);
})();`;

async function open(initial, onRequest, w = 1280) {
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => !/Installations|API key/.test(String(e)) && errors.push(String(e).slice(0, 150)));
  await page.setViewport({ width: w, height: 900 });
  await page.evaluateOnNewDocument(stub(initial, onRequest));
  await page.goto(BASE + '/auth', { waitUntil: 'networkidle2' });
  await page.waitForSelector('input[type=email]');
  await page.type('input[type=email]', 'pro@taskmate.test');
  await page.type('input[type=password]', 'LocalTest#2026');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.pathname === '/dashboard', { timeout: 30000 });
  await page.goto(BASE + '/tasks', { waitUntil: 'networkidle2' });
  await page.waitForFunction(() => { const b = [...document.querySelectorAll('header button')].find((x) => /Add task/.test(x.innerText)); return b && !b.disabled; }, { timeout: 40000 });
  await clickBtn(page, 'Add task', 'header button'); await page.waitForSelector('[role=dialog]', { timeout: 30000 }); await sleep(1200);
  return { browser, page, errors };
}
const dlgText = (p) => p.evaluate(() => document.querySelector('[role=dialog]')?.innerText ?? '');
const reminderBtn = (p) => p.evaluate(() => { const b = [...document.querySelectorAll('[role=dialog] button')].find((x) => /Set a reminder|AM|PM/.test(x.innerText)); return b ? { disabled: b.disabled, text: b.innerText } : null; });
const pickerOpen = (p) => p.evaluate(() => !!document.querySelector('[role=grid], .rdp, [role=dialog] table'));

(async () => {
  require('child_process').execSync('node scripts/seed-emulator.mjs', { cwd: 'C:/project/TaskMate Project/taskmate-web-app', stdio: 'ignore' });
  fs.mkdirSync(SHOTS, { recursive: true });

  /* ---- loader: delay a lazy route so the Suspense fallback is visible ---- */
  {
    const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
    const page = await browser.newPage();
    await page.setViewport({ width: 1000, height: 700 });
    await page.setRequestInterception(true);
    page.on('request', (r) => { if (/\/src\/AppShell\.tsx/.test(r.url())) setTimeout(() => r.continue(), 2500); else r.continue(); });
    page.goto(BASE + '/auth', { waitUntil: 'domcontentloaded' }).catch(() => {});
    await page.waitForSelector('[role=status] svg', { timeout: 20000 }).catch(() => {});
    await sleep(1200);
    const info = await page.evaluate(() => { const s = document.querySelector('[role=status] svg'); return { svg: !!s, paths: s ? s.querySelectorAll('path').length : 0, text: document.querySelector('[role=status]')?.innerText, bounce: !!document.querySelector('.animate-bounce-subtle'), imgs: document.querySelectorAll('[role=status] img').length }; });
    ok('Loader: Lottie animation renders (SVG paths) and the old bouncing logo is gone', info.svg && info.paths >= 3 && !info.bounce && info.imgs === 0, JSON.stringify(info));
    await page.screenshot({ path: path.join(SHOTS, 'loader-dark.png') });
    await page.evaluate(() => document.documentElement.classList.remove('dark'));
    await page.screenshot({ path: path.join(SHOTS, 'loader-light.png') });
    await browser.close();
  }

  /* ---- A: permanently blocked ---- */
  {
    const { browser, page, errors } = await open('denied', null);
    const t = await dlgText(page);
    ok('Blocked: explains notifications are blocked and how to turn them on', /Notifications are blocked/.test(t) && /Site settings|Permissions|address bar/i.test(t) && /Check again/.test(t));
    const b = await reminderBtn(page);
    ok('Blocked: "Set a reminder" is disabled and no picker opens', b && b.disabled && !(await pickerOpen(page)));
    await page.screenshot({ path: path.join(SHOTS, 'reminder-blocked.png') });
    // user turns it on in browser settings, then presses Check again
    await page.evaluate(() => window.__setPerm('granted')); await clickBtn(page, 'Check again'); await sleep(800);
    const b2 = await reminderBtn(page);
    ok('Blocked -> allowed in settings: notice disappears and the reminder button works after "Check again"', b2 && !b2.disabled && !/blocked/i.test(await dlgText(page)));
    await clickBtn(page, 'Settings', 'aside a').catch(() => {});
    ok('Blocked: no page errors', errors.length === 0, errors.join(' | '));
    await browser.close();
  }

  /* ---- B: not asked yet, user denies the prompt ---- */
  {
    const { browser, page } = await open('default', 'denied');
    ok('Undecided: shows a short explanation and an Allow button', /Reminders need notification permission/.test(await dlgText(page)) && /Allow notifications/.test(await dlgText(page)));
    await page.screenshot({ path: path.join(SHOTS, 'reminder-undecided.png') });
    await page.evaluate(() => [...document.querySelectorAll('[role=dialog] button')].find((x) => /Set a reminder/.test(x.innerText)).click()); await sleep(900);
    ok('Undecided: browser was asked once', (await page.evaluate(() => window.__asked)) === 1);
    ok('Denied at the prompt: reminder cannot be set, blocked help is shown', !(await pickerOpen(page)) && /Notifications are blocked/.test(await dlgText(page)));
    await browser.close();
  }

  /* ---- C: not asked yet, user allows ---- */
  {
    const { browser, page } = await open('default', 'granted');
    await page.evaluate(() => [...document.querySelectorAll('[role=dialog] button')].find((x) => /Set a reminder/.test(x.innerText)).click()); await sleep(1200);
    ok('Allowed at the prompt: the date picker opens and the notice is gone', (await pickerOpen(page)) && !/Reminders need notification permission|blocked/.test((await dlgText(page)).replace(/\n/g, ' ')) );
    await page.screenshot({ path: path.join(SHOTS, 'reminder-allowed-picker.png') });
    await browser.close();
  }

  /* ---- D: already allowed ---- */
  {
    const { browser, page } = await open('granted', null);
    console.log('DEBUG D', JSON.stringify(await page.evaluate(() => ({ dlg: !!document.querySelector('[role=dialog]'), txt: (document.querySelector('[role=dialog]')?.innerText || document.body.innerText).slice(0, 200) }))));
    const asked0 = await page.evaluate(() => window.__asked || 0);
    await page.evaluate(() => [...document.querySelectorAll('[role=dialog] button')].find((x) => /Set a reminder/.test(x.innerText)).click()); await sleep(1000);
    console.log('DEBUG D2', JSON.stringify(await page.evaluate(() => ({ btn: [...document.querySelectorAll('[role=dialog] button')].filter((x) => /reminder/i.test(x.innerText)).map((b) => b.innerText + ':' + b.disabled), ps: [...document.querySelectorAll('[role=dialog]')].length, grid: document.querySelectorAll('[role=grid]').length, rdp: document.querySelectorAll('.rdp').length, tbl: document.querySelectorAll('table').length }))));
    ok('Already allowed: picker opens straight away, no extra prompt', (await pickerOpen(page)) && ((await page.evaluate(() => window.__asked || 0)) === asked0));
    await browser.close();
  }

  /* ---- E: Settings page ---- */
  {
    const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
    const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 900 });
    await page.evaluateOnNewDocument(stub('denied', null));
    await page.goto(BASE + '/auth', { waitUntil: 'networkidle2' }); await page.waitForSelector('input[type=email]');
    await page.type('input[type=email]', 'pro@taskmate.test'); await page.type('input[type=password]', 'LocalTest#2026'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => location.pathname === '/dashboard', { timeout: 30000 });
    await page.goto(BASE + '/settings', { waitUntil: 'networkidle2' }); await sleep(1500);
    ok('Settings: shows "Blocked in the browser" with the steps', /Blocked in the browser/.test(await page.evaluate(() => document.body.innerText)) && /Notifications are blocked/.test(await page.evaluate(() => document.body.innerText)));
    await page.screenshot({ path: path.join(SHOTS, 'settings-notifications-blocked.png') });
    await browser.close();
  }

  fs.writeFileSync(path.join(SHOTS, 'notif-e2e-results.json'), JSON.stringify(results, null, 1));
  const f = results.filter((r) => !r.pass);
  console.log(`\n${results.length - f.length}/${results.length} passed`);
  process.exit(f.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
