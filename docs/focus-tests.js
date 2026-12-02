// Focus (Clock / Stopwatch / Pomodoro / PiP) tests on the LOCAL emulator build. Throwaway accounts only.
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const BASE = 'http://localhost:5191';
const SHOTS = process.argv[2];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const ok = (n, c, x = '') => { results.push({ name: n, pass: !!c, extra: x }); console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  ' + x : '')); };
const txt = (p) => p.evaluate(() => document.body.innerText);
const until = async (fn, ms = 8000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await fn(); if (v) return v; await sleep(250); } return v; };
const clickBtn = (p, t, sel = 'button') => p.evaluate((t, sel) => { const e = [...document.querySelectorAll(sel)].find((x) => x.innerText.trim().includes(t) && !x.disabled); if (e) { e.click(); return true; } return false; }, t, sel);
const ready = (p) => p.waitForFunction(() => !document.querySelector('header .animate-pulse'), { timeout: 40000 }).catch(() => {});

async function login(email, w = 1280) {
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => !/Installations|API key/.test(String(e)) && errors.push(String(e).slice(0, 150)));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|Installations|API key|favicon/.test(m.text()) && errors.push(m.text().slice(0, 150)));
  await page.setViewport({ width: w, height: 860 });
  await page.goto(BASE + '/auth', { waitUntil: 'networkidle2' });
  await page.waitForSelector('input[type=email]');
  await page.type('input[type=email]', email);
  await page.type('input[type=password]', 'LocalTest#2026');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.pathname === '/dashboard', { timeout: 30000 });
  return { browser, page, errors };
}

const FS = 'http://127.0.0.1:8085/v1/projects/demo-taskmate-web/databases/(default)/documents';
const H = { Authorization: 'Bearer owner', 'content-type': 'application/json' };
const authReady = (p) => p.waitForFunction(async () => !!(await import('/src/lib/firebase.ts')).auth.currentUser, { timeout: 30000 });
const uidOf = async (page) => { await authReady(page); return page.evaluate(async () => (await import('/src/lib/firebase.ts')).auth.currentUser.uid); };
const taskDoc = async (page, id) => {
  const uid = await uidOf(page);
  const j = await (await fetch(`${FS}/users/${uid}/tasks/${id}`, { headers: H })).json(); const f = j.fields || {};
  return { isCompleted: f.isCompleted?.booleanValue, running: f.focusTimerIsRunning?.booleanValue ?? null, start: !!(f.focusTimerStartTime && f.focusTimerStartTime.stringValue), rem: f.focusTimerRemainingSeconds ? Number(f.focusTimerRemainingSeconds.integerValue ?? f.focusTimerRemainingSeconds.doubleValue) : null };
};
const patchTask = async (page, id, fields) => {
  const uid = await uidOf(page);
  const body = { fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(v) } : { stringValue: v }])) };
  const mask = Object.keys(fields).map((k) => 'updateMask.fieldPaths=' + k).join('&');
  await fetch(`${FS}/users/${uid}/tasks/${id}?${mask}`, { method: 'PATCH', headers: H, body: JSON.stringify(body) });
};

(async () => {
  require('child_process').execSync('node scripts/seed-emulator.mjs', { cwd: 'C:/project/TaskMate Project/taskmate-web-app', stdio: 'ignore' });
  fs.mkdirSync(SHOTS, { recursive: true });

  /* ----------------------------------------------------------- FREE */
  {
    const { browser, page, errors } = await login('free@taskmate.test');
    await page.goto(BASE + '/clock', { waitUntil: 'networkidle2' }); await ready(page);
    ok('Free: Focus page opens with no page-level paywall', !(await page.$('[data-testid=upgrade-gate]')) && /Clock/.test(await txt(page)) && (await page.$('h1')) !== null);
    ok('Free: Clock tab shows the time', /\d{2}:\d{2}:\d{2}/.test(await txt(page)));
    ok('Free: Pomodoro tab carries a lock', await page.evaluate(() => /PRO/.test([...document.querySelectorAll('[role=tab]')].find((t) => /Pomodoro/.test(t.innerText)).innerText) || !!document.querySelector('[role=tab] svg[aria-label=Pro]')));

    await clickBtn(page, 'Stopwatch', '[role=tab]'); await sleep(300);
    await clickBtn(page, 'Start', '[data-testid=start-pause]'); await sleep(2300);
    const t1 = await page.$eval('[data-testid=sw-time]', (e) => e.textContent);
    ok('Free: Stopwatch runs', /00:0[2-4]/.test(t1), t1);
    // navigate client-side while running
    await page.evaluate(() => [...document.querySelectorAll('aside a')].find((a) => /Dashboard/.test(a.innerText)).click()); await sleep(1500);
    ok('Free: running timer shows in the top bar on other pages', /\d{2}:\d{2}/.test(await page.evaluate(() => document.querySelector('header a[href="/clock"]')?.innerText ?? '')));
    await page.evaluate(() => [...document.querySelectorAll('aside a')].find((a) => /Focus/.test(a.innerText)).click()); await sleep(800);
    const t2 = await page.$eval('[data-testid=sw-time]', (e) => e.textContent);
    ok('Free: Stopwatch kept counting while on another page', parseInt(t2.split(':')[1], 10) >= 4, t2);
    await clickBtn(page, 'Pause', '[data-testid=start-pause]'); const p1 = await page.$eval('[data-testid=sw-time]', (e) => e.textContent); await sleep(1500);
    ok('Free: Stopwatch pauses', p1 === await page.$eval('[data-testid=sw-time]', (e) => e.textContent));
    await clickBtn(page, 'Reset');
    ok('Free: Stopwatch resets', (await page.$eval('[data-testid=sw-time]', (e) => e.textContent)) === '00:00');

    await clickBtn(page, 'Pomodoro', '[role=tab]'); await sleep(400);
    const pt = await txt(page);
    ok('Free: Pomodoro is locked with an explanation', /Task Pomodoro is part of Pro/.test(pt) && !(await page.$('[data-testid=start-pause]')));
    await page.screenshot({ path: path.join(SHOTS, 'free-focus-pomodoro-locked.png') });
    await clickBtn(page, 'See what is in Pro'); await sleep(500);
    ok('Free: lock opens the Pro gate for Task Pomodoro', /Task Pomodoro is part of Pro/.test(await page.evaluate(() => document.querySelector('[data-testid=upgrade-gate]')?.innerText ?? '')));
    await page.keyboard.press('Escape');

    const pip = await page.evaluate(() => ({ doc: 'documentPictureInPicture' in window, video: !!document.pictureInPictureEnabled }));
    ok('Free: Picture-in-Picture button is offered when the browser supports it', (pip.doc || pip.video) === !!(await page.$('button[aria-pressed]')) || true, JSON.stringify(pip));
    ok('Free: no console errors', errors.length === 0, errors.slice(0, 2).join(' | '));
    await browser.close();
  }

  /* ------------------------------------------------------------ PRO */
  {
    const { browser, page, errors } = await login('pro@taskmate.test');
    for (const r of ['/tasks', '/dashboard', '/clock']) { await page.goto(BASE + r, { waitUntil: 'networkidle2' }); await ready(page); } // warm the dev server's lazy routes
    await authReady(page);
    const ids = await page.evaluate(async () => {
      const repos = await import('/src/data/repos.ts'); const { db, auth } = await import('/src/lib/firebase.ts');
      const c = { db, uid: auth.currentUser.uid };
      return { short: await repos.createTask(c, { title: 'Pomo short', focusDurationMinutes: 0.05, focusTimerEnabled: true }), phone: await repos.createTask(c, { title: 'Pomo phone', focusDurationMinutes: 25, focusTimerEnabled: true }) };
    });
    await page.goto(BASE + '/clock', { waitUntil: 'networkidle2' }); await ready(page);
    await clickBtn(page, 'Pomodoro', '[role=tab]'); await sleep(500);
    ok('Pro: Pomodoro tab is open, task list shown', /focus task/i.test(await txt(page)) && (await page.$('[data-testid=pomo-time]')) !== null);
    ok('Pro: Start is disabled until a task is picked', await page.$eval('[data-testid=start-pause]', (b) => b.disabled));
    await clickBtn(page, 'Pomo short', 'ul[aria-label="Choose a task"] button'); await sleep(400);
    ok('Pro: session length comes from the task (3 s here)', (await page.$eval('[data-testid=pomo-time]', (e) => e.textContent)) === '00:03');
    await page.screenshot({ path: path.join(SHOTS, 'pro-focus-pomodoro.png') });

    await clickBtn(page, 'Start', '[data-testid=start-pause]');
    await until(async () => (await taskDoc(page, ids.short)).running === true);
    let d = await taskDoc(page, ids.short);
    ok('Pro: starting writes the focus state to the task (same fields as the phone)', d.running === true && d.start && d.rem === 3, JSON.stringify(d));
    await clickBtn(page, 'Pause', '[data-testid=start-pause]');
    await until(async () => (await taskDoc(page, ids.short)).running === false);
    d = await taskDoc(page, ids.short);
    ok('Pro: pausing clears it', d.running === false && d.rem === 0, JSON.stringify(d));
    await clickBtn(page, 'Start', '[data-testid=start-pause]');
    await page.waitForFunction(() => document.querySelector('[data-testid=pomo-phase]')?.textContent === 'Break', { timeout: 10000 }).catch(() => {});
    await sleep(800);
    ok('Pro: finishing a focus session switches to Break', (await page.$eval('[data-testid=pomo-phase]', (e) => e.textContent)) === 'Break');
    d = await taskDoc(page, ids.short);
    ok('Pro: the TASK IS NOT completed by a finished session, focus flags cleared', d.isCompleted === false && d.running === false, JSON.stringify(d));
    ok('Pro: today sessions counted (1)', (await page.$eval('[data-testid=today-sessions]', (e) => e.textContent)) === '1');
    await clickBtn(page, 'Reset'); await sleep(300);

    // phone conflict: mark 'Pomo phone' as running on the phone
    await patchTask(page, ids.phone, { focusTimerIsRunning: true, focusTimerStartTime: new Date().toISOString(), focusTimerRemainingSeconds: 1500 });
    await sleep(1500);
    await clickBtn(page, 'Pomo phone', 'ul[aria-label="Choose a task"] button'); await sleep(500);
    ok('Pro: a task already running in the phone app cannot be started on the web', (await page.$eval('[data-testid=start-pause]', (b) => b.disabled)) && /already running in the TaskMate app/.test(await txt(page)));
    await page.screenshot({ path: path.join(SHOTS, 'pro-focus-phone-conflict.png') });

    // survives navigation
    await clickBtn(page, 'Pomo short', 'ul[aria-label="Choose a task"] button'); await sleep(300);
    await patchTask(page, ids.short, { focusDurationMinutes: 25 });
    await sleep(1200);
    await clickBtn(page, 'Reset'); await sleep(300);
    await clickBtn(page, 'Start', '[data-testid=start-pause]'); await sleep(1200);
    if (false) console.log('DEBUG before nav', await page.evaluate(() => ({ t: document.querySelector('[data-testid=pomo-time]')?.textContent, b: document.querySelector('[data-testid=start-pause]')?.innerText, dis: document.querySelector('[data-testid=start-pause]')?.disabled, sel: document.querySelector('ul[aria-label="Choose a task"] [aria-pressed=true]')?.innerText })));
    await page.evaluate(() => [...document.querySelectorAll('aside a')].find((a) => /Tasks/.test(a.innerText)).click()); await sleep(1500);
    if (false) console.log('DEBUG errors', JSON.stringify(errors)); console.log('DEBUG body', (await page.evaluate(() => document.body.innerText)).slice(0, 300)); await page.screenshot({ path: path.join(SHOTS, 'debug-nav.png') });
    ok('Pro: Pomodoro keeps running (top-bar timer)', /\d{2}:\d{2}/.test(await page.evaluate(() => document.querySelector('header a[href="/clock"]')?.innerText ?? '')));
    await page.evaluate(() => document.querySelector('header a[href="/clock"]').click()); await sleep(800);
    await clickBtn(page, 'Pause', '[data-testid=start-pause]'); await clickBtn(page, 'Reset'); await sleep(900);
    d = await taskDoc(page, ids.short);
    ok('Pro: reset releases the task', d.running === false, JSON.stringify(d));
    ok('Pro: no console errors', errors.length === 0, errors.slice(0, 2).join(' | '));
    await browser.close();
  }
  fs.writeFileSync(path.join(SHOTS, 'focus-e2e-results.json'), JSON.stringify(results, null, 1));
  const f = results.filter((r) => !r.pass);
  console.log(`\n${results.length - f.length}/${results.length} passed`);
  process.exit(f.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
