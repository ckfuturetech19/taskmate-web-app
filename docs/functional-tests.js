const puppeteer = require('puppeteer-core');
const BASE = process.argv[2] || 'http://localhost:5180';
const results = [];
const ok = (name, cond, extra = '') => results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  [' + extra + ']' : ''}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clickText = (page, sel, text, exact = false) =>
  page.evaluate((s, t, ex) => {
    const el = [...document.querySelectorAll(s)].find((b) => (ex ? b.textContent.trim() === t : b.textContent.includes(t)));
    if (!el) return false;
    el.click();
    return true;
  }, sel, text, exact);

(async () => {
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 140)));
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 140)));
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(BASE + '/', { waitUntil: 'networkidle2' });
  await sleep(800);

  // ---- hero capture ----
  const text0 = await page.$eval('#hero-capture', (e) => e.value);
  ok('hero demo pre-filled', text0.includes('electricity'));
  ok('hero parses default sentence (monthly on 5th)', await page.evaluate(() => document.body.innerText.includes('Pay electricity bill') && document.body.innerText.includes('Monthly on the 5th')));
  await page.focus('#hero-capture');
  await page.keyboard.down('Control');
  await page.keyboard.press('KeyA');
  await page.keyboard.up('Control');
  await page.keyboard.type('Dentist next Monday at 10:30am; gym tonight; renew passport on 20 December, urgent');
  await sleep(700);
  const t2 = await page.evaluate(() => document.body.innerText);
  ok('hero splits 3 tasks and finds priority', t2.includes('Dentist') && t2.includes('Gym') && t2.includes('Renew passport') && t2.includes('High priority'));
  await clickText(page, 'button', 'Take medicine');
  await sleep(500);
  ok('example chip fills the box', (await page.$eval('#hero-capture', (e) => e.value)).startsWith('Take medicine'));
  await page.focus('#hero-capture');
  await page.keyboard.down('Control');
  await page.keyboard.press('KeyA');
  await page.keyboard.up('Control');
  await page.keyboard.press('Backspace');
  await sleep(500);
  ok('empty input shows empty state and disables CTA', await page.evaluate(() => document.body.innerText.includes('Start typing') && [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Add these'))?.disabled === true));
  await page.keyboard.type('Pay rent every month');
  await sleep(500);
  await clickText(page, 'button', 'Add these');
  await sleep(1500);
  const stored = await page.evaluate(() => sessionStorage.getItem('taskmate_pending_capture'));
  ok('"Add these" goes to /auth and stores the text', page.url().endsWith('/auth') && stored === 'Pay rent every month', page.url());

  // ---- tour tabs ----
  await page.goto(BASE + '/', { waitUntil: 'networkidle2' });
  await sleep(600);
  const tabs = await page.$$('[role=tab]');
  ok('7 tour tabs', tabs.length === 7, String(tabs.length));
  await tabs[0].focus();
  const labels = [];
  for (let i = 0; i < 7; i++) {
    labels.push(await page.evaluate(() => document.querySelector('[role=tab][aria-selected=true]').textContent.trim()));
    await page.keyboard.press('ArrowRight');
    await sleep(350);
  }
  const wrapped = await page.evaluate(() => document.querySelector('[role=tab][aria-selected=true]').textContent.trim());
  ok('arrow keys move through all tabs and wrap', labels.join('|') === 'Tasks|Voice & AI|Repeats|Calendar|Notes & groups|Focus timer|Goals' && wrapped === 'Tasks', labels.join('|') + ' -> ' + wrapped);
  ok('tab panel is labelled by its tab', await page.evaluate(() => { const t = document.querySelector('[role=tab][aria-selected=true]'); const p = document.getElementById(t.getAttribute('aria-controls')); return !!p && p.getAttribute('aria-labelledby') === t.id; }));

  await clickText(page, '[role=tab]', 'Repeats');
  await sleep(500);
  const before = await page.evaluate(() => document.querySelector('ol[aria-live]').innerText);
  await clickText(page, '[role=radio]', 'Week', true);
  await sleep(300);
  const after = await page.evaluate(() => document.querySelector('ol[aria-live]').innerText);
  ok('recurring demo updates the next dates', before !== after && after.split('\n').length >= 5);

  await clickText(page, '[role=tab]', 'Focus');
  await sleep(500);
  const t0 = await page.$eval('[role=timer]', (e) => e.textContent);
  await clickText(page, 'button', 'Start', true);
  await sleep(2300);
  const t1 = await page.$eval('[role=timer]', (e) => e.textContent);
  ok('focus timer counts down while running', t0 === '25:00' && t1 !== '25:00', `${t0} -> ${t1}`);
  await clickText(page, 'button', 'Pause', true);
  const p1 = await page.$eval('[role=timer]', (e) => e.textContent);
  await sleep(1500);
  ok('focus timer pauses', p1 === (await page.$eval('[role=timer]', (e) => e.textContent)));
  await clickText(page, 'button', '45 min');
  await sleep(300);
  ok('timer length presets work', (await page.$eval('[role=timer]', (e) => e.textContent)) === '45:00');

  await clickText(page, '[role=tab]', 'Goals');
  await sleep(500);
  ok('goal countdown shows days', await page.evaluate(() => /days until/.test(document.body.innerText)));

  // ---- FAQ accordion ----
  await page.evaluate(() => document.getElementById('faq').scrollIntoView());
  await sleep(400);
  ok('FAQ first item open by default', (await page.$eval('#faq-q-0', (e) => e.getAttribute('aria-expanded'))) === 'true');
  await page.click('#faq-q-1');
  await sleep(350);
  ok('FAQ opens another and closes the first', (await page.$eval('#faq-q-1', (e) => e.getAttribute('aria-expanded'))) === 'true' && (await page.$eval('#faq-q-0', (e) => e.getAttribute('aria-expanded'))) === 'false');
  await page.focus('#faq-q-1');
  await page.keyboard.press('Enter');
  await sleep(300);
  ok('FAQ toggles with keyboard', (await page.$eval('#faq-q-1', (e) => e.getAttribute('aria-expanded'))) === 'false');

  // ---- theme ----
  const dark0 = await page.evaluate(() => document.documentElement.classList.contains('dark'));
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.click('button[aria-label^="Switch to"]');
  await sleep(300);
  ok('theme toggle flips dark/light', (await page.evaluate(() => document.documentElement.classList.contains('dark'))) !== dark0);
  await page.click('button[aria-label^="Switch to"]');

  // ---- links ----
  const hrefs = await page.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')));
  const bad = hrefs.filter((h) => h === '#' || h === '' || h.startsWith('javascript'));
  ok('no dead "#" links on the page', bad.length === 0, bad.join(','));
  ok('Play Store, Windows and sign-in links present', hrefs.some((h) => h.includes('play.google.com')) && hrefs.some((h) => h.includes('TaskMate%20Setup')) && hrefs.includes('/auth'));
  await page.evaluate(() => document.querySelector('nav a[href="/#pricing"]').click());
  await sleep(900);
  ok('nav "Pricing" scrolls to the pricing section', await page.evaluate(() => { const r = document.getElementById('pricing').getBoundingClientRect(); return r.top < 300 && r.bottom > 0; }));

  // ---- mobile menu ----
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto(BASE + '/', { waitUntil: 'networkidle2' });
  await sleep(500);
  await page.click('button[aria-label="Open menu"]');
  await sleep(400);
  ok('mobile menu opens (aria-expanded)', (await page.$eval('button[aria-controls=mobile-menu]', (e) => e.getAttribute('aria-expanded'))) === 'true' && (await page.evaluate(() => document.getElementById('mobile-menu').getAttribute('aria-hidden') === 'false')));
  await page.keyboard.press('Escape');
  await sleep(500);
  ok('Escape closes the mobile menu', await page.evaluate(() => document.getElementById('mobile-menu').getAttribute('aria-hidden') === 'true' && document.querySelector('button[aria-controls=mobile-menu]').getAttribute('aria-expanded') === 'false'));
  await page.click('button[aria-label="Open menu"]');
  await sleep(300);
  await page.evaluate(() => document.querySelector('#mobile-menu a[href="/#faq"]').click());
  await sleep(2600);
  ok('menu link closes menu and scrolls to FAQ', await page.evaluate(() => document.getElementById('mobile-menu').getAttribute('aria-hidden') === 'true' && document.getElementById('faq').getBoundingClientRect().top < 400));

  // ---- contact (no submit: that would write to production) ----
  await page.goto(BASE + '/contact', { waitUntil: 'networkidle2' });
  await sleep(400);
  ok('contact inputs are labelled and required', await page.evaluate(() => ['c-name', 'c-email', 'c-message'].every((id) => document.querySelector(`label[for=${id}]`) && document.getElementById(id).required)));
  ok('contact honeypot is hidden from users', await page.evaluate(() => { const i = document.querySelector('input[name=website]'); return !!i && i.tabIndex === -1 && !!i.closest('[aria-hidden=true]'); }));

  for (const r of ['/about', '/privacy', '/terms', '/auth']) {
    const res = await page.goto(BASE + r, { waitUntil: 'networkidle2' });
    ok(`route ${r} loads`, res.status() === 200 && (await page.evaluate(() => document.querySelectorAll('h1').length)) >= 1);
  }

  const real = errors.filter((e) => !e.includes('404 Error'));
  ok('no console errors during the whole run', real.length === 0, real.slice(0, 3).join(' | '));
  await browser.close();
  console.log(results.join('\n'));
  console.log(`\n${results.filter((r) => r.startsWith('PASS')).length}/${results.length} passed`);
})().catch((e) => { console.error(e); process.exit(1); });
