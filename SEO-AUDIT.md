# SEO audit

## Page titles and descriptions

| Route | Title | Description (summary) |
|---|---|---|
| `/` | TaskMate – Never Forget Bills, Deadlines & Chores \| Smart To-Do & Reminder App | Type or speak what's on your mind … tasks and reminders … free on Android, Web, Windows |
| `/about` | About TaskMate AI \| Tasks and reminders for real life | Task, reminder and goal app by Chirag Mali, Ahmedabad |
| `/contact` | Contact TaskMate AI \| Questions, feedback and support | Send a message or email ck.futuretech@gmail.com |
| `/privacy` | Privacy Policy - TaskMate AI | Account data, tasks, notes, calendar sync; how to delete your account |
| `/terms` | Terms of Service - TaskMate AI | (unchanged) |

Search intent targeted: *to-do app with reminders*, *recurring task reminder app*, *voice to-do app*, *daily planner app*, *shared family task list*. Keywords appear naturally in headings and copy; the meta keywords list is short and not relied on.

## Metadata

- **Canonical:** `SEO.tsx` sets a per-route canonical (`https://taskmateapp.site` + path); `index.html` keeps the home canonical.
- **Open Graph / Twitter:** titles and descriptions rewritten to match the real product. `og:image` is now a purpose-made **1200×630** card (`/og-image.png`, 59 KB; was a 1.7 MB square logo) with width/height/alt tags. Twitter card `summary_large_image`.
- `theme-color` added; favicon / apple-touch icons now the 512px optimised logo (286 KB → still used only as icon; nav uses a 2 KB WebP).

## Structured data (JSON-LD)

- **Removed** the fabricated `aggregateRating` (4.8 / 2,450). Publishing invented review data violates Google's guidelines and risks a penalty.
- `SoftwareApplication`: `operatingSystem` corrected to *Android, Windows, Web* (iOS removed), description made accurate, `downloadUrl` kept.
- `Organization`: accurate description, optimised logo URL. (`sameAs` social URLs were not changed or verified.)
- `FAQPage`: generated from the same `faqData.ts` shown on the page (answers are now truthful and match visible content).

## Crawl control

- `robots.txt`: marketing pages allowed; signed-in app routes (`/dashboard`, `/tasks`, `/notes`, `/groups`, `/milestones`, `/projects`, `/team-tasks`, `/workspace`, `/admin`, …) disallowed; sitemap declared.
- `sitemap.xml`: `/`, `/auth`, `/contact`, `/privacy`, `/terms`, `/about`; `lastmod` set to the redesign date.

## On-page

- Heading hierarchy verified in a browser: exactly one `h1` per page; sections use `h2`, cards/steps `h3`.
- Every image has descriptive `alt` (decorative icons are `aria-hidden`; logo in nav has the link's `aria-label`).
- Semantic landmarks: `header`/`nav` (labelled), `main`, `footer`; FAQ uses button + region; pricing is a real `<table>` with `<caption>`, `scope` headers.
- Internal linking: nav and footer link to sections (`/#features`, `/#how-it-works`, `/#pricing`, `/#faq`) and pages; About ↔ Contact; CTA links to `/auth` and Google Play.
- Fonts: `display=swap`, preconnect; no layout shift (measured CLS 0.000).

## Needs the owner

- `index.html` still has `google-site-verification` = `GSC_VERIFICATION_TOKEN`. Replace with the real token from Search Console.
- Microsoft Clarity is disabled (placeholder project id caused a failing request on every load). Re-enable with the real id.
- **The site is a client-rendered SPA.** Googlebot renders JS, but a pre-rendered landing page (static HTML for `/`) would be more reliable and faster for crawlers and link previews. Recommended next step.
- Per-page OG images (only the global card exists).
- Privacy Policy text claims on-device AI processing; fix for accuracy (and trust) after review.
- Not measured: actual rankings, Search Console coverage, Core Web Vitals field data (no data available here).


---

# Phase 2 addendum

- **Pre-rendered landing HTML.** The home page's text, headings, links and JSON-LD are now in the HTML the server returns, not built by JavaScript. This resolves the earlier "client-rendered SPA" gap for `/`. Other public pages are still client-rendered but small and lazy.
- **/auth is `noindex,nofollow`** and removed from `sitemap.xml`. The sitemap now lists `/`, `/about`, `/contact`, `/privacy`, `/terms`.
- **Lighthouse SEO 100** (mobile and desktop); accessibility 100; best practices 100.
- **Core Web Vitals (lab):** mobile LCP 1.06 s, CLS 0; desktop LCP 0.81 s, CLS 0. No field data.
- **Analytics trade-off:** page-view tracking on public pages is deferred to first interaction or 8 s, so visitors who leave sooner are not counted. Search Console data is unaffected.
- Still needed from the owner: Search Console token (`GSC_VERIFICATION_TOKEN`), Clarity id (tag commented out), per-page OG images, Privacy Policy wording review.
