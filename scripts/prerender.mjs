// Post-build step: inline the landing page's first screen into dist/index.html.
//
// Why: the landing text is otherwise created by JavaScript, so nothing readable paints until the
// bundle has downloaded, parsed and run (7.6 s LCP on a throttled phone). With the first screen in
// the HTML, text paints with the CSS (~1 s) and React takes over seamlessly.
//
// The markup lives in a <template> and is cloned into #root only when the path is exactly "/", so
// every other route (and the SPA fallback) is unaffected.
import { build } from 'vite';
import { readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const ssrOut = resolve(root, 'dist-ssr');

await build({
  configFile: resolve(root, 'vite.config.ts'),
  logLevel: 'warn',
  build: { ssr: resolve(root, 'src/prerender-entry.tsx'), outDir: ssrOut, emptyOutDir: true, copyPublicDir: false },
});

const mod = await import(pathToFileURL(resolve(ssrOut, 'prerender-entry.js')).href);
const html = mod.render();

const indexPath = resolve(root, 'dist/index.html');
const shell = readFileSync(indexPath, 'utf-8');
if (!shell.includes('<!--STATIC_LANDING-->')) throw new Error('index.html is missing the <!--STATIC_LANDING--> marker');

const injected = `<template id="static-landing">${html}</template>
    <script>if(location.pathname==="/"){var t=document.getElementById("static-landing"),r=document.getElementById("root");if(t&&r)r.appendChild(t.content.cloneNode(true))}</script>`;

// Per-route HTML. Each public page gets its own title, description, canonical and robots tag in the HTML that
// crawlers read, without running JavaScript. Only the home page carries the landing markup and its schema.
// The list is scripts/seo-pages.json, which the sitemap test also checks.
const seo = JSON.parse(readFileSync(resolve(root, 'scripts/seo-pages.json'), 'utf-8'));
const siteUrl = seo.siteUrl.replace(/\/$/, '');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const setTag = (html, pattern, tag) => (pattern.test(html) ? html.replace(pattern, tag) : html.replace('</head>', `    ${tag}\n  </head>`));

function applyHead(html, p) {
  const url = `${siteUrl}${p.path}`;
  const title = esc(p.title);
  const description = esc(p.description);
  let out = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${title}</title>`);
  out = setTag(out, /<meta name="description"[^>]*>/, `<meta name="description" content="${description}" />`);
  out = setTag(out, /<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${url}" />`);
  out = setTag(out, /<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${title}" />`);
  out = setTag(out, /<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${description}" />`);
  out = setTag(out, /<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${url}" />`);
  out = setTag(out, /<meta name="twitter:title"[^>]*>/, `<meta name="twitter:title" content="${title}" />`);
  out = setTag(out, /<meta name="twitter:description"[^>]*>/, `<meta name="twitter:description" content="${description}" />`);
  if (p.noindex) out = setTag(out, /<meta name="robots"[^>]*>/, '<meta name="robots" content="noindex, follow" />');
  if (p.structuredData) {
    const json = JSON.stringify(p.structuredData).replace(/</g, '\\u003c');
    out = out.replace('</head>', `    <script type="application/ld+json">${json}</script>\n  </head>`);
  }
  return out;
}

const home = seo.pages.find((p) => p.home);
writeFileSync(indexPath, applyHead(shell.replace('<!--STATIC_LANDING-->', injected), home));

const routes = seo.pages.filter((p) => !p.home);
for (const p of routes) {
  const dir = resolve(root, 'dist', p.path.replace(/^\//, ''));
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, 'index.html'), applyHead(shell.replace('<!--STATIC_LANDING-->', ''), p));
}

rmSync(ssrOut, { recursive: true, force: true });
console.log(`prerendered landing first screen: ${(html.length / 1024).toFixed(1)} KB inlined into dist/index.html; ${routes.length} public route pages written`);
