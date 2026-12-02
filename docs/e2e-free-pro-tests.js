// Phase 3 browser tests against the LOCAL emulator build (http://localhost:5191). Throwaway accounts only.
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const BASE = 'http://localhost:5191';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PASS = 'LocalTest#2026';
const SHOTS = process.argv[2];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const ok = (name, cond, extra = '') => { results.push({ name, pass: !!cond, extra }); console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };

async function login(_b, email, w = 1280) {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
  const ctx = { close: () => browser.close() };
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => (!/Installations|API key not valid/.test(String(e)) && errors.push(String(e).slice(0, 150))));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|favicon|net::ERR|Installations|API key not valid/.test(m.text()) && errors.push(m.text().slice(0, 150)));
  await page.setViewport({ width: w, height: 860 });
  await page.goto(BASE + '/auth', { waitUntil: 'networkidle2' });
  await page.waitForSelector('input[type=email]');
  await page.type('input[type=email]', email);
  await page.type('input[type=password]', PASS);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.pathname === '/dashboard', { timeout: 20000 });
  await sleep(800);
  return { ctx, page, errors };
}
const text = (page) => page.evaluate(() => document.body.innerText);
const go = async (page, p) => { await page.goto(BASE + p, { waitUntil: 'networkidle2' }); await page.waitForFunction(() => !document.querySelector('[role=status][aria-label=Loading]') && !document.querySelector('header .animate-pulse'), { timeout: 40000 }).catch(() => {}); await sleep(1500); };
const clickText = (page, sel, t) => page.evaluate((sel, t) => { const el = [...document.querySelectorAll(sel)].find((e) => e.textContent.trim().includes(t)); if (el) { el.click(); return true; } return false; }, sel, t);

(async () => {
  require('child_process').execSync('node scripts/seed-emulator.mjs', { cwd: 'C:/project/TaskMate Project/taskmate-web-app', stdio: 'ignore' });
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });

  /* ------------------------------------------------------------ FREE */
  {
    const { ctx, page, errors } = await login(browser, 'free@taskmate.test');
    ok('Free: can log in and reach dashboard', page.url().endsWith('/dashboard'));
    const dash = await text(page);
    ok('Free: dashboard shows Free plan usage (1 of 2 notes, 1 of 1 milestone)', /1 of 2/.test(dash) && /1 of 1/.test(dash));

    await go(page, '/tasks');
    const t = await text(page);
    ok('Free: sees all mobile-created tasks', ['Renew car insurance', 'Submit assignment', 'Pay rent', 'Buy groceries', 'Book dentist'].every((x) => t.includes(x)));
    ok('Free: sees completed task under Completed filter', (await clickText(page, '[role=tab]', 'Completed')) && (await sleep(300), (await text(page)).includes('Send invoice')));
    await clickText(page, '[role=tab]', 'All');
    ok('Free: no task is an interactive checkbox', (await page.$$('[role=checkbox]')).length === 0);
    ok('Free: Add task is labelled Pro', /Add task\s*PRO/i.test(await page.evaluate(() => [...document.querySelectorAll('header button')].find((b) => /Add task/.test(b.innerText))?.innerText ?? '')));
    await page.screenshot({ path: path.join(SHOTS, 'free-tasks-1280.png') });

    await clickText(page, 'button', 'Add task');
    await sleep(500);
    const gate = await text(page);
    ok('Free: Add task opens the contextual Pro gate', /Creating tasks on the web is part of Pro/.test(gate) && /Android app/.test(gate));
    ok('Free: gate has Explore Pro and Get Pro on Android links', await page.evaluate(() => !!document.querySelector('[data-testid=upgrade-gate] a[href="/#pricing"]') && !!document.querySelector('[data-testid=upgrade-gate] a[href*="play.google.com"]')));
    await page.screenshot({ path: path.join(SHOTS, 'free-task-gate-1280.png') });
    await page.keyboard.press('Escape'); await sleep(300);
    ok('Free: gate closes with Escape', !(await page.$('[data-testid=upgrade-gate]')));

    await clickText(page, 'li button', 'Renew car insurance'); await sleep(500);
    const detail = await text(page);
    ok('Free: task detail shows description, subtasks and due date', /Gather the documents/.test(detail) && /1\/2/.test(detail) && /due/i.test(detail));
    ok('Free: task detail has no Edit/Delete controls', !/Edit task/.test(detail) && !(await page.$('[aria-label="Delete task"]')));
    await page.screenshot({ path: path.join(SHOTS, 'free-task-detail-1280.png') });
    await page.keyboard.press('Escape'); await sleep(300);

    // Bypass attempts from the page (like dev tools): the data layer must refuse.
    const bypass = await page.evaluate(async () => {
      const repos = await import('/src/data/repos.ts');
      const { db, auth } = await import('/src/lib/firebase.ts');
      const ctx = { db, uid: auth.currentUser.uid };
      const out = {};
      for (const [k, fn] of Object.entries({
        create: () => repos.createTask(ctx, { title: 'bypass' }),
        update: () => repos.updateTask(ctx, 'x', { title: 'bypass' }),
        complete: () => repos.updateTask(ctx, 'x', { isCompleted: true }),
        del: () => repos.deleteTask(ctx, 'x'),
      })) { try { await fn(); out[k] = 'ALLOWED'; } catch (e) { out[k] = e.name; } }
      return out;
    });
    ok('Free: data layer refuses create/update/complete/delete from the console', Object.values(bypass).every((v) => v === 'EntitlementError'), JSON.stringify(bypass));

    // Tamper local React state: still refused because entitlement is re-read from the server.
    await page.evaluate(() => { localStorage.setItem('isPro', 'true'); localStorage.setItem('taskmate_is_pro', 'true'); });
    const tamper = await page.evaluate(async () => {
      const repos = await import('/src/data/repos.ts');
      const { db, auth } = await import('/src/lib/firebase.ts');
      try { await repos.createTask({ db, uid: auth.currentUser.uid }, { title: 'tamper' }); return 'ALLOWED'; } catch (e) { return e.name; }
    });
    ok('Free: setting isPro in localStorage does not grant access', tamper === 'EntitlementError');

    // Notes: free has 1 (from phone). 2nd allowed, 3rd gated.
    await go(page, '/notes');
    ok('Free: sees the note created on the phone', (await text(page)).includes('Trip checklist'));
    await page.waitForFunction(() => { const b=[...document.querySelectorAll('header button')].find((x)=>/New note/.test(x.innerText)); return b && !b.disabled; }); await clickText(page, 'header button', 'New note'); await sleep(2500);
    ok('Free: second note can be created', /\/notes\/\w+/.test(page.url()));
    await go(page, '/notes');
    await page.waitForFunction(() => { const b=[...document.querySelectorAll('header button')].find((x)=>/New note/.test(x.innerText)); return b && !b.disabled; }, { timeout: 40000 }).catch(async () => { await page.screenshot({ path: path.join(SHOTS, 'debug-third-note.png') }); console.log('DEBUG url', page.url(), (await page.evaluate(() => document.querySelector('header')?.innerText))); }); await clickText(page, 'header button', 'New note'); await sleep(900);
    const ng = await text(page);
    ok('Free: third note shows the limit gate with usage "2 of 2 notes used"', /2 of 2 notes used/.test(ng) && /Free plan/.test(ng));
    await page.screenshot({ path: path.join(SHOTS, 'free-note-gate-1280.png') });
    await page.keyboard.press('Escape'); await sleep(300);
    // Concurrent creation from the console
    const conc = await page.evaluate(async () => {
      const repos = await import('/src/data/repos.ts');
      const { db, auth } = await import('/src/lib/firebase.ts');
      const ctx = { db, uid: auth.currentUser.uid };
      const r = await Promise.allSettled(Array.from({ length: 6 }, (_, i) => repos.createNote(ctx, { title: 'c' + i })));
      return { ok: r.filter((x) => x.status === 'fulfilled').length, count: await repos.countNotes(ctx) };
    });
    ok('Free: 6 simultaneous note creations from the console add none (limit already reached)', conc.ok === 0 && conc.count === 2, JSON.stringify(conc));

    // Milestones: free has 1
    await go(page, '/milestones');
    ok('Free: sees the milestone created on the phone with progress', /Started at the gym/.test(await text(page)) && (await page.$('[role=progressbar]')) !== null);
    await page.screenshot({ path: path.join(SHOTS, 'free-milestones-1280.png') });
    await clickText(page, 'header button', 'New milestone'); await sleep(600);
    const mg = await text(page);
    ok('Free: second milestone shows the limit gate "1 of 1 milestone used"', /1 of 1 milestone used/.test(mg));
    await page.screenshot({ path: path.join(SHOTS, 'free-milestone-gate-1280.png') });
    await page.keyboard.press('Escape');

    ok('Free: no console/page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
    await ctx.close();
  }

  /* ------------------------------------------------------------- PRO */
  {
    const { ctx, page, errors } = await login(browser, 'pro@taskmate.test');
    ok('Pro: can log in', page.url().endsWith('/dashboard'));
    ok('Pro: header shows Pro, no Free usage panel', /\bPro\b/.test(await page.evaluate(() => document.querySelector('header').innerText)) && !/Free plan/.test(await text(page)));
    await go(page, '/tasks');
    ok('Pro: tasks are interactive checkboxes', (await page.$$('[role=checkbox]')).length >= 5);
    ok('Pro: Add task has no Pro badge', !/PRO/.test(await page.evaluate(() => [...document.querySelectorAll('header button')].find((b) => /Add task/.test(b.innerText))?.innerText ?? '')));
    await page.screenshot({ path: path.join(SHOTS, 'pro-tasks-1280.png') });

    // complete a task via UI
    await page.evaluate(() => [...document.querySelectorAll('[role=checkbox]')].find((e) => e.getAttribute('aria-label')?.includes('Pay rent'))?.click());
    await sleep(900);
    ok('Pro: completing a task moves it out of the active list', !(await text(page)).includes('Pay rent') || (await clickText(page, '[role=tab]', 'Completed'), await sleep(300), (await text(page)).includes('Pay rent')));
    await clickText(page, '[role=tab]', 'All');

    // create via dialog
    await clickText(page, 'header button', 'Add task'); await sleep(800);
    ok('Pro: Add task opens the task editor (no paywall)', !(await page.$('[data-testid=upgrade-gate]')) && (await page.$('[role=dialog]')) !== null);
    await page.screenshot({ path: path.join(SHOTS, 'pro-task-dialog-1280.png') });
    const filled = await page.evaluate(() => { const i = document.querySelector('[role=dialog] input[type=text], [role=dialog] input:not([type])'); if (!i) return false; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, 'E2E Pro task'); i.dispatchEvent(new Event('input', { bubbles: true })); return true; });
    ok('Pro: task editor has a title field', filled);
    const saved = await clickText(page, '[role=dialog] button', 'Create') || await clickText(page, '[role=dialog] button', 'Save') || await clickText(page, '[role=dialog] button', 'Add');
    await sleep(1500);
    ok('Pro: created task appears in the list', saved && (await text(page)).includes('E2E Pro task'));

    // open detail, edit controls exist, delete
    await clickText(page, 'li button', 'E2E Pro task'); await sleep(500);
    ok('Pro: detail has Edit and Delete', /Edit task/.test(await text(page)) && !!(await page.$('[aria-label="Delete task"]')));
    await page.screenshot({ path: path.join(SHOTS, 'pro-task-detail-1280.png') });
    await page.click('[aria-label="Delete task"]'); await sleep(400);
    await clickText(page, '[role=alertdialog] button', 'Delete'); await sleep(1200);
    ok('Pro: deleted task disappears', !(await text(page)).includes('E2E Pro task'));

    // subtasks via data layer & notes/milestones beyond free limits
    const lim = await page.evaluate(async () => {
      const repos = await import('/src/data/repos.ts');
      const { db, auth } = await import('/src/lib/firebase.ts');
      const ctx = { db, uid: auth.currentUser.uid };
      const id = await repos.createTask(ctx, { title: 'sub', subtasks: [{ id: 's', title: 's', completed: false }] });
      await repos.updateTask(ctx, id, { subtasks: [{ id: 's', title: 's', completed: true }] });
      await repos.deleteTask(ctx, id);
      for (let i = 0; i < 3; i++) await repos.createNote(ctx, { title: 'pro note ' + i });
      for (let i = 0; i < 2; i++) await repos.createMilestone(ctx, { title: 'pro ms ' + i, startDate: new Date().toISOString() });
      return { notes: await repos.countNotes(ctx), ms: await repos.countMilestones(ctx) };
    });
    ok('Pro: subtasks, 3 notes and 2 milestones allowed (no Free limits)', lim.notes === 3 && lim.ms === 2, JSON.stringify(lim));
    await go(page, '/notes');
    await page.waitForFunction(() => { const b=[...document.querySelectorAll('header button')].find((x)=>/New note/.test(x.innerText)); return b && !b.disabled; }); await clickText(page, 'header button', 'New note'); await page.waitForFunction(() => /\/notes\/\w+/.test(location.pathname), { timeout: 20000 }).catch(() => {}); await sleep(500);
    ok('Pro: New note opens the editor, no gate', /\/notes\/\w+/.test(page.url()) && !(await page.$('[data-testid=upgrade-gate]')));
    await page.screenshot({ path: path.join(SHOTS, 'pro-note-editor-1280.png') });
    ok('Pro: no console/page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
    await ctx.close();
  }

  await browser.close();
  fs.writeFileSync(path.join(SHOTS, 'e2e-results.json'), JSON.stringify(results, null, 1));
  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
