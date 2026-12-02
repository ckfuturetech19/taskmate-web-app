// Visual + functional QA with real viewport emulation. Usage: node qa.js <outDir> [base]
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const OUT = process.argv[2];
const BASE = process.argv[3] || 'http://localhost:5180';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const WIDTHS = [360, 375, 390, 430, 768, 1024, 1280, 1440];
const ROUTES = [
  ['landing', '/'],
  ['about', '/about'],
  ['contact', '/contact'],
  ['privacy', '/privacy'],
  ['terms', '/terms'],
  ['auth', '/auth'],
  ['auth-signup', '/auth?mode=signup'],
  ['auth-forgot', '/auth?mode=forgot'],
  ['404', '/this-page-does-not-exist'],
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] });
  const report = [];
  for (const [name, route] of ROUTES) {
    for (const w of WIDTHS) {
      // Landing at all widths; other routes at 1440, 768, 390, 360
      const page = await browser.newPage();
      const errors = [];
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 160)));
      page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 160)));
      page.on('requestfailed', (r) => errors.push('REQFAILED ' + r.url().slice(0, 100)));
      const mobile = w <= 480;
      await page.setViewport({ width: w, height: mobile ? 844 : 900, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
      await page.goto(BASE + route, { waitUntil: 'networkidle2', timeout: 60000 });
      await new Promise((r) => setTimeout(r, 1200));
      // scroll through so whileInView reveals fire, then back to top
      const total = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < total; y += 500) {
        await page.evaluate((yy) => window.scrollTo(0, yy), y);
        await new Promise((r) => setTimeout(r, 90));
      }
      await new Promise((r) => setTimeout(r, 600));
      await page.evaluate(() => window.scrollTo(0, 0));
      const metrics = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const off = [];
        document.querySelectorAll('body *').forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.right > vw + 1 && !el.closest('[role=tablist]') && getComputedStyle(el).position !== 'fixed') {
            off.push((el.tagName + '.' + String(el.className).slice(0, 40)));
          }
        });
        return {
          vw,
          scrollW: document.documentElement.scrollWidth,
          h: document.documentElement.scrollHeight,
          h1: document.querySelectorAll('h1').length,
          noAlt: [...document.images].filter((i) => !i.hasAttribute('alt')).length,
          small: [...document.querySelectorAll('a,button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.height < 32 || r.width < 32) && getComputedStyle(e).display !== 'inline'; }).length,
          off: off.slice(0, 4),
        };
      });
      const file = path.join(OUT, `${name}-${w}.png`);
      await page.screenshot({ path: file, fullPage: true });
      report.push({ name, w, ...metrics, errors: [...new Set(errors)].slice(0, 4) });
      await page.close();
    }
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'qa-report.json'), JSON.stringify(report, null, 1));
  for (const r of report) {
    const flags = [];
    if (r.scrollW > r.vw) flags.push('OVERFLOW ' + r.scrollW + '>' + r.vw);
    if (r.h1 !== 1) flags.push('h1=' + r.h1);
    if (r.noAlt) flags.push('noAlt=' + r.noAlt);
    if (r.errors.length) flags.push('errors=' + r.errors.join(' | '));
    console.log(`${r.name.padEnd(8)} ${String(r.w).padStart(4)} h=${String(r.h).padStart(5)} smallTargets=${r.small} ${flags.join('  ') || 'ok'}`);
  }
})().catch((e) => { console.error(e); process.exit(1); });
