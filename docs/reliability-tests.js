// Reliability pack tests: quick add, lean task editor, landing-task import. LOCAL emulator build, throwaway accounts.
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const BASE = 'http://localhost:5191';
const SHOTS = process.argv[2];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const ok = (n, c, x = '') => { results.push({ name: n, pass: !!c, extra: x }); console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  ' + x : '')); };
const clickBtn = (p, t, sel = 'button') => p.evaluate((t, sel) => { const e = [...document.querySelectorAll(sel)].find((x) => x.innerText.trim().includes(t) && !x.disabled); if (e) { e.click(); return true; } return false; }, t, sel);
const until = async (fn, ms = 10000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await fn(); if (v) return v; await sleep(250); } return v; };

const FS = 'http://127.0.0.1:8085/v1/projects/demo-taskmate-web/databases/(default)/documents';
const H = { Authorization: 'Bearer owner', 'content-type': 'application/json' };
const val = (f) => !f ? undefined : f.stringValue ?? (f.integerValue !== undefined ? Number(f.integerValue) : undefined) ?? f.booleanValue ?? (f.nullValue !== undefined ? null : undefined) ?? (f.arrayValue ? (f.arrayValue.values || []).map((v) => Object.fromEntries(Object.entries(v.mapValue.fields).map(([k, x]) => [k, val(x)]))) : undefined);
const uidOf = async (page) => { await page.waitForFunction(async () => !!(await import('/src/lib/firebase.ts')).auth.currentUser, { timeout: 30000 }); return page.evaluate(async () => (await import('/src/lib/firebase.ts')).auth.currentUser.uid); };
const tasksOf = async (page) => { const uid = await uidOf(page); const j = await (await fetch(`${FS}/users/${uid}/tasks?pageSize=100`, { headers: H })).json(); return (j.documents || []).map((d) => ({ id: d.name.split('/').pop(), ...Object.fromEntries(Object.entries(d.fields).map(([k, v]) => [k, val(v)])) })); };
const putTask = async (page, id, fields) => { const uid = await uidOf(page); const body = { fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(v) } : { stringValue: String(v) }])) }; await fetch(`${FS}/users/${uid}/tasks/${id}?${Object.keys(fields).map((k) => 'updateMask.fieldPaths=' + k).join('&')}`, { method: 'PATCH', headers: H, body: JSON.stringify(body) }); };

const stub = (initial) => `(() => { let s=${JSON.stringify(initial)}; Object.defineProperty(Notification,'permission',{get:()=>s,configurable:true}); Notification.requestPermission=async()=>s; const q=navigator.permissions.query.bind(navigator.permissions); navigator.permissions.query=async(d)=>d&&d.name==='notifications'?{get state(){return s==='default'?'prompt':s},addEventListener(){},removeEventListener(){}}:q(d); })();`;

async function login(email, { perm = 'denied', pending = null, w = 1280 } = {}) {
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => !/Installations|API key/.test(String(e)) && errors.push(String(e).slice(0, 150)));
  await page.setViewport({ width: w, height: 900 });
  await page.evaluateOnNewDocument(stub(perm));
  await page.goto(BASE + '/auth', { waitUntil: 'networkidle2' });
  if (pending) await page.evaluate((p) => localStorage.setItem('taskmate_pending_capture', JSON.stringify({ text: p, savedAt: Date.now() })), pending);
  await page.waitForSelector('input[type=email]');
  await page.type('input[type=email]', email);
  await page.type('input[type=password]', 'LocalTest#2026');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.pathname === '/dashboard', { timeout: 30000 });
  return { browser, page, errors };
}
const toTasks = async (page) => { await page.goto(BASE + '/tasks', { waitUntil: 'networkidle2' }); await page.waitForFunction(() => { const b = [...document.querySelectorAll('header button')].find((x) => /Add task/.test(x.innerText)); return b && !b.disabled; }, { timeout: 40000 }); await sleep(1200); };
const type = async (page, sel, text) => { await page.$eval(sel, (e) => e.scrollIntoView({ block: 'center' })); await sleep(150); await page.click(sel); await page.keyboard.type(text); };

(async () => {
  require('child_process').execSync('node scripts/seed-emulator.mjs', { cwd: 'C:/project/TaskMate Project/taskmate-web-app', stdio: 'ignore' });
  fs.mkdirSync(SHOTS, { recursive: true });

  /* ------------------------------------------------------------ PRO */
  {
    const { browser, page, errors } = await login('pro@taskmate.test', { perm: 'denied', pending: 'Buy milk tomorrow; Call mom friday at 6pm' });
    // a phone-made task with fields the lean editor does not manage
    await page.waitForFunction(() => true); await sleep(500);
    await toTasks(page);
    ok('Pending: the landing tasks are offered, nothing added automatically', /You typed 2 tasks on the website/.test(await page.evaluate(() => document.body.innerText)) && !(await tasksOf(page)).some((t) => /milk/i.test(t.title)));
    await page.screenshot({ path: path.join(SHOTS, 'pending-pro.png') });
    await clickBtn(page, 'Add 2 tasks');
    ok('Pending: Add creates both tasks and the offer disappears', await until(async () => { const t = await tasksOf(page); return t.some((x) => /milk/i.test(x.title)) && t.some((x) => /mom/i.test(x.title)); }) && !/You typed/.test(await page.evaluate(() => document.body.innerText)));
    ok('Pending: stored text is cleared', await page.evaluate(() => !localStorage.getItem('taskmate_pending_capture')));
    const mom = (await tasksOf(page)).find((t) => /mom/i.test(t.title));
    ok('Pending: "Call mom friday at 6pm" got a due date and, with notifications blocked, no reminder', !!mom.dueDate && !mom.reminder, JSON.stringify({ due: mom.dueDate, rem: mom.reminder }));

    // Quick add
    await type(page, '[data-testid=quick-add]', 'Pay rent every 1st at 9am urgent');
    await sleep(400);
    const prev = await page.evaluate(() => document.querySelector('[data-testid=quick-add-preview]')?.innerText ?? '');
    ok('Quick add: live preview shows date, repeat, priority', /Pay rent/i.test(prev) && /Monthly/i.test(prev) && /high priority/i.test(prev), prev.replace(/\n/g, ' '));
    await page.screenshot({ path: path.join(SHOTS, 'quick-add-preview.png') });
    await page.keyboard.press('Enter');
    const rent = await until(async () => (await tasksOf(page)).find((t) => /pay rent/i.test(t.title) && t.recurrenceType === 'monthly'));
    ok('Quick add: Enter creates the task with the same fields as the phone (monthly, high=3, recurring)', rent && rent.priorityLevel === 3 && rent.isRecurring === true && rent.isDeleted === false, JSON.stringify({ p: rent?.priorityLevel, r: rent?.recurrenceType, rec: rent?.isRecurring }));
    ok('Quick add: input clears after adding', await until(async () => (await page.$eval('[data-testid=quick-add]', (e) => e.value)) === ''));

    // Lean editor: create
    await clickBtn(page, 'Add task', 'header button'); await page.waitForSelector('#te-title', { timeout: 20000 }); await sleep(500);
    ok('Editor: opens as a side panel with the simple fields', await page.evaluate(() => ['#te-title', '#te-desc', '#te-due', '#te-rep', '#te-rem', '#te-focus'].every((s) => document.querySelector(s))));
    ok('Editor: reminder is locked with help when notifications are blocked', await page.$eval('#te-rem', (e) => e.disabled) && /Notifications are blocked/.test(await page.evaluate(() => document.body.innerText)));
    await page.screenshot({ path: path.join(SHOTS, 'task-editor.png') });
    await clickBtn(page, 'Create task');
    ok('Editor: empty title shows an inline message and does not close', /Give the task a title/.test(await page.evaluate(() => document.body.innerText)) && !!(await page.$('#te-title')));
    await type(page, '#te-title', 'Renew passport');
    await page.evaluate(() => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; const e = document.querySelector('#te-due'); set.call(e, '2026-12-20T10:00'); e.dispatchEvent(new Event('input', { bubbles: true })); });
    await clickBtn(page, 'High', 'button[role=radio]');
    await type(page, 'input[aria-label="New subtask"]', 'Photos'); await page.keyboard.press('Enter');
    await type(page, '#te-focus', '50');
    await clickBtn(page, 'Create task');
    const pass = await until(async () => (await tasksOf(page)).find((t) => t.title === 'Renew passport'));
    ok('Editor: create saves title, due, priority, subtask and focus length in the phone format', pass && pass.priorityLevel === 3 && /2026-12-20/.test(pass.dueDate) && pass.subtasks?.[0]?.title === 'Photos' && pass.subtasks[0].isCompleted === false && pass.focusDurationMinutes === 50 && pass.focusTimerEnabled === true, JSON.stringify({ p: pass?.priorityLevel, d: pass?.dueDate, s: pass?.subtasks, f: pass?.focusDurationMinutes }));
    ok('Editor: panel closes after saving', await until(async () => !(await page.$('#te-title'))));

    // Edit a phone-made task that has extra fields: they must survive
    const phoneId = (await tasksOf(page)).find((t) => t.title === 'Renew passport').id;
    await putTask(page, phoneId, { categoryId: 'cat-work', colorIndex: 7, tags: 'x' });
    await sleep(1500);
    await clickBtn(page, 'Renew passport', 'li button'); await sleep(700);
    await clickBtn(page, 'Edit task'); await page.waitForSelector('#te-title'); await sleep(500);
    await page.click('#te-title'); await page.keyboard.down('Control'); await page.keyboard.press('KeyA'); await page.keyboard.up('Control'); await page.keyboard.type('Renew passport (urgent)');
    await clickBtn(page, 'Save changes');
    const edited = await until(async () => (await tasksOf(page)).find((t) => t.id === phoneId && t.title === 'Renew passport (urgent)'));
    ok('Editor: editing keeps fields it does not manage (category, colour) and the subtask', edited && edited.categoryId === 'cat-work' && edited.colorIndex === 7 && edited.subtasks?.length === 1, JSON.stringify({ c: edited?.categoryId, ci: edited?.colorIndex }));
    ok('Pro: no page errors', errors.length === 0, errors.join(' | '));
    await browser.close();
  }

  /* ----------------------------------------------- reminders allowed */
  {
    const { browser, page } = await login('pro@taskmate.test', { perm: 'granted', pending: 'Dentist tomorrow at 3pm remind me 30 minutes before' });
    await toTasks(page);
    await clickBtn(page, 'Add task', 'main button');
    const t = await until(async () => (await tasksOf(page)).find((x) => /^dentist$/i.test(x.title)));
    ok('Reminders allowed: the imported task keeps its reminder (30 min before)', t && t.reminder && t.dueDate && Math.round((new Date(t.dueDate) - new Date(t.reminder)) / 60000) === 30, JSON.stringify({ d: t?.dueDate, r: t?.reminder }));
    await browser.close();
  }

  /* ----------------------------------------------------------- FREE */
  {
    const { browser, page, errors } = await login('free@taskmate.test', { perm: 'denied', pending: 'Buy milk tomorrow' });
    await toTasks(page);
    const before = (await tasksOf(page)).length;
    const txt = await page.evaluate(() => document.body.innerText);
    ok('Free: landing task offer explains it can be added in the Android app, no auto-add', /You typed a task on the website/.test(txt) && /Android app/.test(txt) && /About Pro/.test(txt));
    await page.screenshot({ path: path.join(SHOTS, 'pending-free.png') });
    await clickBtn(page, 'About Pro'); await sleep(600);
    ok('Free: "About Pro" opens the gate and creates nothing', !!(await page.$('[data-testid=upgrade-gate]')) && (await tasksOf(page)).length === before);
    await page.keyboard.press('Escape'); await sleep(300);
    await clickBtn(page, 'Dismiss'); await sleep(300);
    ok('Free: Dismiss removes the offer and the stored text', !/You typed/.test(await page.evaluate(() => document.body.innerText)) && await page.evaluate(() => !localStorage.getItem('taskmate_pending_capture')));
    await page.click('[data-testid=quick-add]'); await sleep(600);
    ok('Free: quick add is a locked entry point that opens the Pro gate', !!(await page.$('[data-testid=upgrade-gate]')) && (await page.$eval('[data-testid=quick-add]', (e) => e.readOnly)));
    ok('Free: nothing was created', (await tasksOf(page)).length === before);
    ok('Free: no page errors', errors.length === 0, errors.join(' | '));
    await browser.close();
  }

  fs.writeFileSync(path.join(SHOTS, 'reliability-e2e-results.json'), JSON.stringify(results, null, 1));
  const f = results.filter((r) => !r.pass);
  console.log(`\n${results.length - f.length}/${results.length} passed`);
  process.exit(f.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
