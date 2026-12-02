// Responsive sweep of the authenticated app (local emulator build). Usage: node p3-sweep.js <outDir> <free|pro>
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2];
const WHO = process.argv[3];
const BASE = 'http://localhost:5191';
const WIDTHS = [360, 375, 390, 430, 768, 1024, 1280, 1440];
const ROUTES = [['dashboard', '/dashboard'], ['tasks', '/tasks'], ['notes', '/notes'], ['milestones', '/milestones'], ['focus', '/clock'], ['insights', '/analytics'], ['settings', '/settings']];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
  const p = await b.newPage();
  const errors = [];
  p.on('pageerror', (e) => !/Installations|API key/.test(String(e)) && errors.push('PAGEERROR ' + String(e).slice(0, 140)));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|Installations|API key|favicon/.test(m.text()) && errors.push(m.text().slice(0, 140)));
  await p.setViewport({ width: 1280, height: 860 });
  await p.goto(BASE + '/auth', { waitUntil: 'networkidle2' });
  await p.waitForSelector('input[type=email]');
  await p.type('input[type=email]', `${WHO}@taskmate.test`);
  await p.type('input[type=password]', 'LocalTest#2026');
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => location.pathname === '/dashboard', { timeout: 30000 });

  const report = [];
  const run = async (theme, widths) => {
    for (const [name, route] of ROUTES) {
      for (const w of widths) {
        errors.length = 0;
        const mobile = w <= 480;
        await p.setViewport({ width: w, height: mobile ? 844 : 860, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
        await p.evaluateOnNewDocument((t) => { try { localStorage.setItem('theme', t); } catch (e) {} }, theme).catch(() => {});
        await p.goto(BASE + route, { waitUntil: 'networkidle2' });
        await p.evaluate((t) => { document.documentElement.classList.toggle('dark', t === 'dark'); try { localStorage.setItem('theme', t); } catch (e) {} }, theme);
        await p.waitForFunction(() => !document.querySelector('[role=status][aria-label=Loading]') && !document.querySelector('header .animate-pulse'), { timeout: 40000 }).catch(() => {});
        await sleep(500);
        const m = await p.evaluate(() => {
          const vw = document.documentElement.clientWidth;
          const off = [];
          document.querySelectorAll('body *').forEach((el) => {
            const r = el.getBoundingClientRect();
            if (r.width > 0 && r.right > vw + 1 && !el.closest('[role=tablist]') && !el.closest('.overflow-x-auto') && getComputedStyle(el).position !== 'fixed') off.push(el.tagName + '.' + String(el.className).slice(0, 40));
          });
          return {
            scrollW: document.documentElement.scrollWidth, vw,
            h1: document.querySelectorAll('h1').length,
            noAlt: [...document.images].filter((i) => !i.hasAttribute('alt')).length,
            unnamed: [...document.querySelectorAll('button,a')].filter((e) => !(e.innerText || '').trim() && !e.getAttribute('aria-label') && !e.getAttribute('title') && !e.querySelector('img[alt]:not([alt=""])')).length,
            small: [...document.querySelectorAll('header button, aside a, aside button, main button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.height < 32 || r.width < 32); }).length,
            off: off.slice(0, 3),
          };
        });
        await p.screenshot({ path: path.join(OUT, `${WHO}-${name}-${w}-${theme}.png`) });
        report.push({ who: WHO, name, w, theme, ...m, errors: [...new Set(errors)].slice(0, 3) });
      }
    }
  };
  await run('dark', WIDTHS);
  await run('light', [390, 1280]);

  // upgrade gate on a phone
  if (WHO === 'free') {
    await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await p.goto(BASE + '/tasks', { waitUntil: 'networkidle2' });
    await p.waitForFunction(() => { const b = [...document.querySelectorAll('header button')].find((x) => /Add task/.test(x.innerText)); return b && !b.disabled; }, { timeout: 40000 }).catch(() => {});
    await p.evaluate(() => [...document.querySelectorAll('header button')].find((x) => /Add task/.test(x.innerText))?.click());
    await sleep(700);
    await p.screenshot({ path: path.join(OUT, 'free-gate-390-dark.png') });
  }
  await b.close();
  fs.writeFileSync(path.join(OUT, `sweep-${WHO}.json`), JSON.stringify(report, null, 1));
  for (const r of report) {
    const f = [];
    if (r.scrollW > r.vw) f.push('OVERFLOW ' + r.scrollW + '>' + r.vw);
    if (r.h1 !== 1) f.push('h1=' + r.h1);
    if (r.noAlt) f.push('noAlt=' + r.noAlt);
    if (r.unnamed) f.push('unnamed=' + r.unnamed);
    if (r.off.length) f.push('off=' + r.off.join(','));
    if (r.errors.length) f.push('err=' + r.errors.join(' | '));
    console.log(`${r.who} ${r.name.padEnd(10)} ${String(r.w).padStart(4)} ${r.theme.padEnd(5)} small=${r.small} ${f.join('  ') || 'ok'}`);
  }
})().catch((e) => { console.error(e); process.exit(1); });
