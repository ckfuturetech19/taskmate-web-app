// Post-build step: inline the landing page's first screen into dist/index.html.
//
// Why: the landing text is otherwise created by JavaScript, so nothing readable paints until the
// bundle has downloaded, parsed and run (7.6 s LCP on a throttled phone). With the first screen in
// the HTML, text paints with the CSS (~1 s) and React takes over seamlessly.
//
// The markup lives in a <template> and is cloned into #root only when the path is exactly "/", so
// every other route (and the SPA fallback) is unaffected.
import { build } from 'vite';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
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
let page = readFileSync(indexPath, 'utf-8');
if (!page.includes('<!--STATIC_LANDING-->')) throw new Error('index.html is missing the <!--STATIC_LANDING--> marker');

const injected = `<template id="static-landing">${html}</template>
    <script>if(location.pathname==="/"){var t=document.getElementById("static-landing"),r=document.getElementById("root");if(t&&r)r.appendChild(t.content.cloneNode(true))}</script>`;
page = page.replace('<!--STATIC_LANDING-->', injected);
writeFileSync(indexPath, page);
rmSync(ssrOut, { recursive: true, force: true });
console.log(`prerendered landing first screen: ${(html.length / 1024).toFixed(1)} KB of HTML inlined into dist/index.html`);
