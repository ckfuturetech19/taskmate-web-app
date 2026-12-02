// Groups, both ways: owner, a second Pro member joining through the REAL join function, a Free member. LOCAL emulators.
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const BASE = 'http://localhost:5191';
const SHOTS = process.argv[2];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const ok = (n, c, x = '') => { results.push({ name: n, pass: !!c, extra: x }); console.log((c ? 'PASS ' : 'FAIL ') + n + (x ? '  ' + x : '')); };
const clickBtn = (p, t, sel = 'button') => p.evaluate((t, sel) => { const e = [...document.querySelectorAll(sel)].find((x) => x.innerText.trim().includes(t) && !x.disabled); if (e) { e.click(); return true; } return false; }, t, sel);
const until = async (fn, ms = 12000) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await fn(); if (v) return v; await sleep(250); } return v; };
const text = (p) => p.evaluate(() => document.body.innerText);

const FS = 'http://127.0.0.1:8085/v1/projects/demo-taskmate-web/databases/(default)/documents';
const H = { Authorization: 'Bearer owner' };
const A = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts';
const signIn = async (email) => (await (await fetch(`${A}:signInWithPassword?key=demo-key`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'LocalTest#2026', returnSecureToken: true }) })).json());
const joinViaFunction = async (email, code) => { const l = await signIn(email); const r = await fetch('http://127.0.0.1:5001/demo-taskmate-web/us-central1/joinGroupWithCode', { method: 'POST', headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + l.idToken }, body: JSON.stringify({ data: { joinCode: code } }) }); return r.status; };
const docs = async (p) => ((await (await fetch(`${FS}/${p}?pageSize=100`, { headers: H })).json()).documents || []);
const f = (d, k) => { const v = d.fields?.[k]; return v ? (v.stringValue ?? v.booleanValue ?? (v.integerValue !== undefined ? Number(v.integerValue) : undefined) ?? v.timestampValue) : undefined; };

async function login(email, w = 1280) {
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => !/Installations|API key/.test(String(e)) && errors.push(String(e).slice(0, 160)));
  await page.setViewport({ width: w, height: 900 });
  await page.goto(BASE + '/auth', { waitUntil: 'networkidle2' });
  await page.waitForSelector('input[type=email]');
  await page.type('input[type=email]', email);
  await page.type('input[type=password]', 'LocalTest#2026');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.pathname === '/dashboard', { timeout: 30000 });
  return { browser, page, errors };
}
const gotoGroups = async (page, p = '/groups') => { await page.goto(BASE + p, { waitUntil: 'networkidle2' }); await page.waitForFunction(() => !document.querySelector('header .animate-pulse') && !document.querySelector('[role=status][aria-label=Loading]'), { timeout: 40000 }).catch(() => {}); await sleep(1500); };

(async () => {
  require('child_process').execSync('node scripts/seed-emulator.mjs && node scripts/seed-groups.mjs', { cwd: 'C:/project/TaskMate Project/taskmate-web-app', stdio: 'ignore' });
  fs.mkdirSync(SHOTS, { recursive: true });

  /* -------- second Pro user joins through the web UI -> real Cloud Function -------- */
  {
    const { browser, page, errors } = await login('member@taskmate.test');
    await gotoGroups(page);
    ok('Pro member: no groups yet, empty state offers create and join', /No groups yet/.test(await text(page)));
    await clickBtn(page, 'Join with code', 'header button'); await page.waitForSelector('#g-code'); await sleep(300);
    await clickBtn(page, 'Join group'); await sleep(500);
    ok('Join: an incomplete code is rejected before any request', /8 letters and numbers/.test(await text(page)));
    await page.type('#g-code', 'zzzz9999'); await clickBtn(page, 'Join group');
    ok('Join: an unknown code says so', !!(await until(async () => /No group has that invite code/.test(await text(page)))));
    await page.click('#g-code'); await page.keyboard.down('Control'); await page.keyboard.press('KeyA'); await page.keyboard.up('Control'); await page.keyboard.press('Backspace'); await page.type('#g-code', 'abcd 2345');
    ok('Join: the code is shown upper-case without spaces', (await page.$eval('#g-code', (e) => e.value)) === 'ABCD2345');
    await clickBtn(page, 'Join group');
    ok('Join: a valid code joins through the real function and opens the group', !!(await until(async () => /\/groups\/g-house/.test(page.url()))));
    await sleep(2500);
    const t = await text(page);
    ok('Group page: name, shared phone task and invite code are shown', /Household/.test(t) && /Buy detergent/.test(t) && /ABCD2345/.test(t));
    const rows = await page.$$eval('[data-testid=member-row]', (r) => r.map((x) => x.innerText.replace(/\n+/g, ' | ')));
    ok('Members: real names and joined dates (owner first, "(you)" on mine)', rows.length === 2 && /Pro Tester/.test(rows[0]) && /Owner/.test(rows[0]) && /Joined Nov 1, 2026/.test(rows[0]) && /Member Tester\s*\(you\)/.test(rows[1]) && /Joined Dec \d/.test(rows[1]), JSON.stringify(rows));
    await page.screenshot({ path: path.join(SHOTS, 'group-detail-member.png') });
    const mine = (await docs('groups/g-house/members')).find((d) => f(d, 'userId') && f(d, 'displayName') === 'Member Tester');
    ok('Both apps see the same record: the member document stores the name and joined time', !!mine && !!f(mine, 'joinedAt'));

    // Pro member works with the shared task: complete it, add one
    await page.evaluate(() => document.querySelector('[role=checkbox][aria-label*="Buy detergent"]').click());
    ok('Pro member can complete the phone-made shared task (saved to the same document)', !!(await until(async () => (await docs('groups/g-house/tasks')).some((d) => f(d, 'title') === 'Buy detergent' && f(d, 'isCompleted') === true))));
    await clickBtn(page, 'Add task', 'header button'); await page.waitForSelector('#te-title'); await sleep(400);
    await page.click('#te-title'); await page.keyboard.type('Water the plants');
    await clickBtn(page, 'Create task');
    const created = await until(async () => (await docs('groups/g-house/tasks')).find((d) => f(d, 'title') === 'Water the plants'));
    ok('Adding a group task from the web writes it in the phone format (id, groupId, isGroupTask, priority string)', created && f(created, 'groupId') === 'g-house' && f(created, 'isGroupTask') === true && f(created, 'isDeleted') === false && f(created, 'id') === created.name.split('/').pop() && typeof f(created, 'priority') === 'string' && f(created, 'createdById'));

    // leave and rejoin
    await clickBtn(page, 'Leave group'); await sleep(500); await clickBtn(page, 'Leave group', '[role=alertdialog] button');
    ok('Leave: the group disappears from the list', !!(await until(async () => { await sleep(0); return /\/groups$/.test(page.url()); })));
    await gotoGroups(page);
    ok('Leave: after leaving, the member no longer sees the group', /No groups yet/.test(await text(page)));
    ok('Member: no page errors', errors.length === 0, errors.join(' | '));
    await browser.close();
  }

  /* -------- owner view -------- */
  {
    const st = await joinViaFunction('member@taskmate.test', 'ABCD2345'); // rejoin like the phone would
    const { browser, page, errors } = await login('pro@taskmate.test');
    await gotoGroups(page);
    ok('Owner: sees the group with the Owner badge', /Household/.test(await text(page)) && /Owner/.test(await text(page)));
    await page.screenshot({ path: path.join(SHOTS, 'groups-list-owner.png') });
    await clickBtn(page, 'Household', 'a'); await sleep(2500);
    const rows = await page.$$eval('[data-testid=member-row]', (r) => r.map((x) => x.innerText.replace(/\n+/g, ' | ')));
    ok('Owner sees the other member by REAL NAME with a joined date', st === 200 && rows.some((r) => /Member Tester/.test(r) && /Joined Dec \d/.test(r) && /Member/.test(r)) && rows.some((r) => /Pro Tester\s*\(you\)/.test(r)), JSON.stringify(rows));
    ok('Owner sees the invite code and the Delete group button', /ABCD2345/.test(await text(page)) && /Delete group/.test(await text(page)));
    await page.screenshot({ path: path.join(SHOTS, 'group-detail-owner.png') });

    // Tasks page: group tasks scope
    await gotoGroups(page, '/tasks');
    await clickBtn(page, 'Group tasks', '[role=tab]'); await sleep(1500);
    const tt = await text(page);
    ok('Tasks page: "Group tasks" shows shared tasks tagged with the group name', /Water the plants/.test(tt) && /Household/.test(tt));
    await page.screenshot({ path: path.join(SHOTS, 'tasks-group-scope.png') });
    await clickBtn(page, 'My tasks', '[role=tab]'); await sleep(800);
    ok('Tasks page: "My tasks" does not include group tasks', !/Water the plants/.test(await text(page)));

    // create a group in the UI
    await gotoGroups(page);
    await clickBtn(page, 'New group', 'header button'); await page.waitForSelector('#g-name'); await sleep(800);
    await page.type('#g-name', 'Trip to Goa'); await page.type('#g-desc', 'Flights and hotel');
    await clickBtn(page, 'Create group');
    ok('Create group: opens the new group page', !!(await until(async () => /\/groups\/(?!g-house)\w+/.test(page.url()))));
    await sleep(2000);
    const gid = page.url().split('/groups/')[1];
    const g = (await docs('groups')).find((d) => d.name.endsWith('/' + gid));
    const mem = (await docs(`groups/${gid}/members`))[0];
    ok('Create group: stored like the phone (id, joinCode 8 chars, ownerId) with an OWNER member that carries my name', g && f(g, 'id') === gid && /^[A-Z2-9]{8}$/.test(f(g, 'joinCode')) && mem && f(mem, 'role') === 'OWNER' && f(mem, 'displayName') === 'Pro Tester');
    ok('Owner: no page errors', errors.length === 0, errors.join(' | '));
    await browser.close();
  }

  /* -------- Free member: sees everything, changes nothing -------- */
  {
    const st = await joinViaFunction('free@taskmate.test', 'ABCD2345'); // Free joined from the phone
    const { browser, page, errors } = await login('free@taskmate.test');
    await gotoGroups(page);
    ok('Free member: sees the group they joined on the phone (membership read allowed by the proposed rule)', st === 200 && /Household/.test(await text(page)) && /Member/.test(await text(page)));
    await clickBtn(page, 'Household', 'a'); await sleep(2500);
    const t = await text(page);
    ok('Free member: sees shared tasks and members read-only', /Buy detergent/.test(t) && /Pro Tester/.test(t) && (await page.$$('[role=checkbox]')).length === 0);
    await clickBtn(page, 'Add task', 'header button'); await sleep(700);
    ok('Free member: Add task opens the Pro explanation and creates nothing', !!(await page.$('[data-testid=upgrade-gate]')) && !(await docs('groups/g-house/tasks')).some((d) => /Free/i.test(f(d, 'createdById') || '')));
    await page.keyboard.press('Escape'); await sleep(300);
    await clickBtn(page, 'Leave group'); await sleep(700);
    ok('Free member: Leave group is gated (membership stays)', !!(await page.$('[data-testid=upgrade-gate]')));
    await page.screenshot({ path: path.join(SHOTS, 'group-free-gate.png') });
    ok('Free member: no page errors', errors.length === 0, errors.join(' | '));
    await browser.close();
  }

  fs.writeFileSync(path.join(SHOTS, 'groups-e2e-results.json'), JSON.stringify(results, null, 1));
  const fl = results.filter((r) => !r.pass);
  console.log(`\n${results.length - fl.length}/${results.length} passed`);
  process.exit(fl.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
