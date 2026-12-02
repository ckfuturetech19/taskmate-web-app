# Performance audit

## Method (reproducible)

- **Tool:** Lighthouse (npm `lighthouse`) driving Google Chrome headless, plus Chrome DevTools Protocol probes (LCP element, long-animation-frame attribution, CPU/network emulation) and a hydration check. Scripts: `docs/lighthouse/run-lighthouse.js`, raw reports: `docs/lighthouse/*.json`.
- **Target:** the **production build** served locally with `vite preview` (so TTFB ≈ 0, no CDN or real network; results are lab data, not field data).
- **Mobile profile (documented):** Lighthouse default mobile: Moto G Power emulation, **simulated Slow 4G (1.6 Mbps, 150 ms RTT) + 4× CPU slowdown**. Median of 5 runs.
- **Desktop profile:** Lighthouse desktop preset (10 Mbps, 40 ms RTT, no CPU slowdown). Median of 5 runs.
- The numbers in the previous audit (mobile LCP ≈ 5.7 s, "1 MB bundle") came from a lighter CDP-throttled probe. **Reproduced with Lighthouse, the true baseline was worse** (below).

## Before and after (landing page `/`)

| Metric | Mobile before | Mobile after | Desktop before | Desktop after |
|---|---|---|---|---|
| Lighthouse performance score | **39** | **86** | **78** | **99** |
| First Contentful Paint | 4,857 ms | **1,063 ms** | 257 ms | 470 ms |
| **Largest Contentful Paint** | **7,626 ms** | **1,063 ms** | 2,205 ms | **812 ms** |
| Cumulative Layout Shift | 0 | 0 | 0 | 0 |
| Total Blocking Time | 1,353 ms | 529 ms | 274 ms | 36 ms |
| Speed Index | 4,857 ms | 2,466 ms | 1,413 ms | 912 ms |
| TTFB (local) | 4 ms | 6 ms | 3 ms | 5 ms |
| JavaScript transferred | 647 KB | **86 KB** | 647 KB | 86 KB |
| CSS transferred | 30 KB | 30 KB | 30 KB | 30 KB |
| Images transferred | 73 KB | 24 KB | 105 KB | 105 KB |
| Fonts transferred | 97 KB | 79 KB | 97 KB | 79 KB |
| Total transferred | 1,139 KB | **240 KB** | 1,171 KB | 322 KB |
| Network requests | 31 | **9** | 31 | 10 |
| Accessibility / Best practices / SEO | 90 / 100 / 100 | **100 / 100 / 100** | 90 / 100 / 100 | **100 / 100 / 100** |

**Targets requested:** desktop LCP < 2 s → **0.81 s ✅**. Mobile LCP < 2.5 s (profile above) → **1.06 s ✅**. CLS < 0.1 → **0 ✅**. Initial JS substantially lower → **647 KB → 86 KB ✅**.

**Not met / caveats:** mobile Total Blocking Time is 529 ms (Lighthouse "good" is < 200 ms), which holds the mobile score at 86 instead of the 94 seen in one intermediate configuration (see "Reverted"). INP cannot be measured in lab runs; there are no field data. A real phone on a real network will differ.

## What was wrong (investigation findings)

From the baseline waterfall (`before-mobile.json`):

1. **286 KB `logo-512.png`** requested on every page load, only because it was the favicon `<link>`.
2. **≈ 330 KB of Google/Firebase scripts** on a page that only needs to be read: `gtag.js` 177 KB, Firebase Auth iframe 93 KB, Google API loader 41 KB. Cause: the Firebase/Auth provider tree wrapped *every* route, including the marketing pages.
3. **OneSignal SDK** (47 KB, 90 % unused) loaded from `index.html` on every page. There is **no OneSignal initialisation anywhere in `src/`**.
4. **One 288 KB (gz) JS entry** containing the dashboard providers (auth, tasks, notifications, premium, analytics, workspace), framer-motion, radix toasts and more; 140 KB unused at load.
5. Everything on the landing page was **client-rendered**: no readable text until the bundle was downloaded, parsed and run (LCP element = the hero paragraph).
6. Two extra Space Mono font files fetched for a decorative eyebrow label.
7. Main thread: 2.4 s "Other", 1.6 s script evaluation, **1.5 s style & layout**.
8. Two accessibility defects from my own earlier work (invalid `<ol>`/`<li>` structure; white-on-`#8B65C8` buttons at 4.38:1).

Firebase is initialised unnecessarily on public routes (finding 2), authentication initialisation and listeners ran on every route, the lazy-loading itself worked (86 chunks) but the **entry chunk** was the problem.

## What changed

| Change | Effect |
|---|---|
| **Public / app split.** `App.tsx` now serves `/`, `/about`, `/contact`, `/privacy`, `/terms` with only the theme provider and router. `AppShell.tsx` (lazy) holds every provider, auth and all signed-in routes. | removed Firebase/Auth/Firestore/analytics, ~560 KB JS and ~330 KB third-party off the public pages |
| **Session hint.** `AuthContext` writes `taskmate_session_hint`; the landing page loads Firebase *only* if that hint exists, so returning signed-in users are still redirected to `/dashboard` and anonymous visitors never load Firebase. | preserves the redirect without the cost |
| **Analytics deferred.** Public-page analytics (`firebase/app` + `firebase/analytics` only, no Auth/Firestore) load on first interaction or after 8 s. | gtag off the critical path (page views still recorded; see limitation) |
| **OneSignal** loaded by `AppShell` after idle, not by `index.html`. | −47 KB on public pages |
| **Build-time prerender + hydration.** `scripts/prerender.mjs` renders the landing page from the *same* React components and inlines it into `dist/index.html` (cloned into `#root` only at `/`); `main.tsx` hydrates it. | text paints with the CSS; LCP = first paint |
| **No animation library on public pages.** framer-motion replaced by ~25 lines of CSS (reveal, rise, pop, menu, tab fade). Hero text is **not** animated (an entrance animation was delaying LCP by ~0.7 s while the main thread was busy). | −35 KB gz JS, LCP fix |
| **Theme-specific images** load one variant, not both. Phone-sized crop on phones. | −70 KB |
| **Icons.** favicon 286 KB → 4 KB (`logo-48.png`), apple-touch 46 KB; `assets/logo.png` 1.7 MB → 74 KB (also used by the app's loading screen). | −282 KB |
| **Fonts:** non-blocking stylesheet, no `font-mono` webfont on the landing page. | −18 KB, 2 fewer requests |
| **Body background:** the app-wide `background-attachment: fixed` radial gradient + 700 ms colour transition is disabled on public pages (`html.mk-public`). | less paint/style work |
| **Accessibility fixes** (list structure, contrast `#7a54b8`, footer contrast). | a11y 90 → 100 |
| **Intent prefetch:** hovering/focusing/touching a sign-in CTA warms the app shell. | `/auth` feels instant |

## Reverted (honest notes)

- `content-visibility: auto` on landing sections lowered mobile TBT (score 94 in one run) but made the browser **guess section heights**, so smooth-scrolling to an anchor (menu → FAQ) landed in the wrong place on long phone pages. Navigation correctness wins; it was removed.
- `body:has(.mk)` was used first to remove the body background on public pages; `:has()` forced style re-evaluation on every hydration mutation (**TBT 264 → 2,307 ms**). Replaced by a plain class.

## Remaining limitations and next steps

1. **Mobile TBT 529 ms**: hydrating the whole 62 KB page in one pass. Next: hydrate below-the-fold sections lazily (selective hydration / `React.lazy` islands) or cap with `requestIdleCallback`.
2. **Entry JS is 86 KB gz.** React, router and tailwind-merge are most of it; the Firebase-free public bundle is near its floor without islands.
3. The **app shell** (dashboard) still ships ~1 MB raw JS on first sign-in; route-level code splitting exists but providers are eager. Making providers route-scoped and lazy-initialising Firebase Messaging/Analytics would help the signed-in experience (not measured here).
4. Analytics: page views for bounce visitors who neither interact nor stay 8 s are no longer recorded. If those matter, shorten the fallback (cost: gtag re-enters the load window).
5. Lab, not field: no RUM/CrUX data. Re-run `docs/lighthouse/run-lighthouse.js` against the deployed URL before and after release.
6. INP is not measured in lab runs.


---

# Phase 3: authenticated app

Production build (`npm run build`, gzip sizes). Public landing numbers above are unaffected (the build still pre-renders it).

| Chunk | gzip | Loaded |
|---|---|---|
| `index` (public shell, router, React) | 85 KB | every page |
| `AppShell` (providers, auth, routes) | 66 KB | first signed-in / `/auth` visit |
| `firebase` + `index.esm` (Auth, Firestore) | 24 + 108 KB | with the app shell |
| `proxy` (framer-motion, app only) | 39 KB | app shell |
| `Dashboard` / `Tasks` / `Milestones` / `Insights` | 2 / 4 / 3 / 1 KB | on route |
| `TaskDialog` | 20 KB | Pro only, on demand |
| `Notes` (Tiptap editor) | 121 KB | only on `/notes` |

**Listeners.** One `users/{uid}` listener (plan), one tasks listener (app-wide, same query as mobile), plus notes and milestones listeners only while a page that shows them is mounted (Dashboard, Notes, Milestones). No polling. A note/milestone creation costs one document read for the plan, two count queries (about 1 read each) and one write. Offline: listeners serve the cache and the UI shows an offline banner; writes queue (the UI stops waiting after 4 s).

**Cost note.** `includeMetadataChanges` on the tasks listener causes extra callbacks, not extra reads.

**Not measured.** Lighthouse and Web Vitals for the authenticated routes (they sit behind sign-in; lab runs would need the emulator build, which is a dev server); memory/re-render profiling; Firestore read counts on production over a real session. The tasks list renders all tasks without virtualisation or pagination (the mobile query is also unpaged); users with thousands of tasks should get pagination.
