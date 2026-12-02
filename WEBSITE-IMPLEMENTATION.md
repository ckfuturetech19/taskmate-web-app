# Website implementation

## Landing page narrative

`src/pages/Landing.tsx` → `LandingNav` + `components/landing/LandingPage.tsx` + `Footer`.

| # | Section | File | Purpose |
|---|---|---|---|
| 1 | Navigation | `LandingNav.tsx` | Clear anchors, theme toggle, primary CTA |
| 2 | Hero | `HeroSection.tsx`, `HeroCapture.tsx` | What it is, why it helps, what to do next; live capture demo; real product shot |
| 3 | Made for real life | `UseCasesSection.tsx` | Bills/renewals, study & work deadlines, home & family (3 real use-cases with example sentences) |
| 4 | Product tour | `ProductTour.tsx` | 5 accessible tabs: Tasks (real screenshot), Repeats (live demo), Notes & groups, Focus timer (working timer), Goals (countdown demo) + "also included" strip (voice, calendar sync, widgets, 6 languages/themes) |
| 5 | How it works | `HowItWorksSection.tsx` | Capture → Get reminded → Finish |
| 6 | Platforms | `PlatformsSection.tsx` | Android / Web / Windows available, iOS "Not yet", with real links |
| 7 | Pricing | `PricingSection.tsx` | Verified Free vs Pro table + Monthly/Yearly/Lifetime, price shown in Google Play at checkout |
| 8 | FAQ | `FAQSection.tsx` + `lib/faqData.ts` | 7 truthful answers; same data feeds FAQPage JSON-LD |
| 9 | Final CTA | `CTASection.tsx` | One sentence, two actions |
| 10 | Footer | `Footer.tsx` | Real links only |

Sections combined/removed vs the brief: *credibility & verified metrics* removed (no verifiable numbers exist, see audit), *separate AI / voice / calendar / notes / focus / goals sections* merged into one tabbed tour plus the "also included" strip, *integrations* merged into Platforms.

## Hero capture demo (`HeroCapture.tsx`, `lib/quickCapture.ts`)

A browser-side natural-language parser (no network, no cost) that reads dates, times, repeats, reminders and priority from everyday sentences, splits several tasks on `;`/new lines, and renders task cards. It is **labelled as a preview that runs on the device**; it is not presented as AI. Optional microphone input uses the Web Speech API where supported (hidden elsewhere).

Supported: `today/tomorrow/day after tomorrow/tonight`, `in N minutes|hours|days|weeks`, weekday names (`by Friday`, `next Monday`), `20 December` / `December 20`, `on the 15th`, `at 5pm / 10:30am / 17:00`, `morning/afternoon/evening/noon`, `every day/week/month/year`, `every 5th`, `every Monday`, `remind me N days|hours|minutes before`, `urgent/asap/high priority/low priority`.

Tested with 10 representative sentences (daily/weekly/monthly/yearly repeats, month-end clamping, IST/New York offsets, day rollover). "Add these, it is free" stores the text in `sessionStorage['taskmate_pending_capture']` and goes to `/auth`. **The web app does not yet consume that value** (see FINAL-CHANGELOG → next steps).

## Inner pages

- `About.tsx` rewritten (accurate copy, editorial layout, CTAs).
- `Contact.tsx` rewritten: nav + footer added, labelled accessible form, length limits, honeypot spam trap, success state, working Firestore path (see below).
- `Privacy.tsx`, `Terms.tsx`: layout/typography/theme only; **legal text untouched** except the Privacy meta description.
- Shared: theme-aware wrapper (`mk` + Tailwind `dark:`), same nav/footer, same heading style.

### Contact form data path

Writes to a new `contact_messages` collection. `taskmate/firestore.rules` now has a rule allowing **create** only for exactly `{name,email,message,source,createdAt}` with string length limits and `createdAt == request.time`; read/update/delete admin only. **The rule is written but not deployed** — until deployed the form shows the existing fallback ("email us directly"). Admin panel has no inbox view for these yet.

## Performance work

See PERFORMANCE-AUDIT.md. Route-level `React.lazy` for every page except `Index` and `NotFound` (`App.tsx`), `Suspense` with the existing `LoadingPage`.

## Files

**Created:** `components/landing/{primitives,LandingPage,UseCasesSection,ProductTour,PlatformsSection,HeroCapture}.tsx`, `lib/quickCapture.ts`, `assets/marketing/*` (7 WebP), `public/{og-image.png,logo-512.png}`, `docs/…`

**Rewritten:** `LandingNav`, `HeroSection`, `HowItWorksSection`, `PricingSection`, `FAQSection`, `CTASection`, `Footer`, `pages/{About,Contact}.tsx`, `lib/faqData.ts`

**Edited:** `pages/{Landing,Privacy,Terms}.tsx`, `App.tsx`, `components/SEO.tsx`, `index.html`, `index.css`, `tailwind.config.ts`, `public/{robots.txt,sitemap.xml}`, `taskmate/firestore.rules`

**Deleted:** `CinematicLanding`, `DifferentSection`, `TestimonialsSection`, `FloatingWorkspace`, `InteractivePlayground`, `SemanticOverview`, `IntegrationsSection`, `FeaturesSection`, `CustomCursor`, `GlobalBackground`, `SplitText`, `OnboardingSlides` (unused). All remain in git history.

## Dependencies

- **Removed:** `lenis` (smooth-scroll hijack, no user value, accessibility cost).
- **Added:** none in the project. (`puppeteer-core` was installed only in a scratch folder for QA.)
- Animation stays on the existing `framer-motion`; icons on the existing `lucide-react`.

## Functionality preserved

Auth flow and redirects (`/auth`, logged-in users redirected from `/`), Firebase init, analytics providers, OneSignal, service worker handler, theme persistence, all signed-in routes (now lazy), account/settings pages, SEO component API, sitemap routes.


---

# Phase 2 implementation

## Public / app split

- `src/App.tsx`: `ThemeProvider > BrowserRouter`; eager `Index` at `/`; lazy `/about`, `/contact`, `/privacy`, `/terms`; everything else (`/*`) lazy-loads `src/AppShell.tsx`.
- `src/AppShell.tsx`: all providers (React Query, Auth, Workspace, Premium, Notification, Task, Analytics, Tooltip), toasters, service-worker handler, OneSignal (after idle), `/auth`, protected routes, 404.
- `lib/prefetch.ts` warms the shell on pointer-enter, focus or touch of sign-in CTAs.
- `lib/sessionHint.ts`: `AuthContext` stores `taskmate_session_hint`, so a returning signed-in visitor on `/` is redirected after Firebase is lazily loaded (`hooks/useRedirectSignedIn.ts`). Anonymous visitors never load Firebase.
- `lib/publicAnalytics.ts` (only `firebase/app` + `analytics`) loads on first interaction or after 8 s (`lib/idle.ts`).

## Prerender and hydration

`npm run build` = `vite build && node scripts/prerender.mjs`. The script SSR-builds `src/prerender-entry.tsx`, renders the landing page and injects it into `dist/index.html` inside `<template id="static-landing">`. An inline script clones it into `#root` only when `location.pathname === "/"`. `main.tsx` uses `hydrateRoot` if `#root` has children, else `createRoot`. `ThemeProvider` starts `dark` while `window.__hydrating` is set, then restores the saved theme; theme-specific images and the microphone button render after mount to avoid hydration mismatches. `<html class="mk-public">` (inline script + route effect) removes the app's fixed body gradient on public pages.

## Authentication (`pages/Auth.tsx`)

- Modes by `?mode=signin|signup|forgot`; switching keeps the user on the same route.
- Redirect after sign-in: a safe `location.state.from` (internal paths only, never `/auth`), else `/dashboard`. `ProtectedRoute` passes `{ from, reason: 'protected' }`.
- `explain()` maps the error strings thrown by `AuthContext` (`formatFirebaseError`) to a title and a hint; unknown errors keep their original text.
- Client validation (email format, password length, matching confirmation) runs before any network call.
- `AuthContext` was **not** changed except for the session hint and a 3 s cap on the FCM-token delete during sign-out (sign-out hung when Firestore was unreachable).
- `SEO` gained a `noIndex` prop; `/auth` is `noindex,nofollow` and removed from the sitemap.
- Local test harness: `VITE_USE_AUTH_EMULATOR=true` (see `.env.auth-emulator`, `npm run dev:auth-emulator`) points Firebase Auth at `127.0.0.1:9099`. It has no effect unless that variable is set at build time.

## Landing additions

Tour tabs now: Tasks, Voice & AI, Repeats, Calendar, Share, Focus, Goals. The Voice and Calendar panels are labelled examples of what the Android app produces.

## Contact form

Firebase is imported dynamically at submit time, so the page itself loads no Firebase. An inline error state replaces toasts.
