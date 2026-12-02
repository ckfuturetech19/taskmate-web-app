# Website redesign audit

Audit of the existing TaskMate AI website (live: https://taskmateapp.site/, local: `taskmate-web-app`) before the redesign. Every item below was verified in the code or in a browser, not assumed.

## Process notes

- **Skills:** the brief lists `frontend-design`, `design-taste-frontend`, `ui-ux-pro-max`, `landing`, `uiux`, `impeccable`, `animate`, `emil-design-eng`, `copy`, `a11y`. **None of them are installed** in this environment (the only enabled claude.ai skill is Google Workspace). The work therefore used direct design judgment, with Emil Kowalski's animation principles applied from memory (fast ease-out, subtle press feedback, no motion without purpose).
- **Baseline screenshots:** `docs/screenshots/before/` (live site, 1440/1280/768/390/360). The 390 and 360 baselines were captured with headless Chrome, which cannot go narrower than about 500px, so those two files are laid out at ~500px and cropped. They are **not** valid mobile references. All "after" mobile screenshots use true viewport emulation.

## Existing product: what the site is

- Vite + React 18 + TypeScript + Tailwind + shadcn/ui + framer-motion, Firebase (Auth, Firestore, Messaging, Analytics), OneSignal.
- Routes (`src/App.tsx`): public `/`, `/auth`, `/contact`, `/privacy`, `/terms`, `/about`; signed-in app routes (`/dashboard`, `/tasks`, `/analytics`, `/groups`, `/notes`, `/milestones`, `/projects`, `/team-tasks`, `/clock`, `/settings`, `/notifications`, `/reminders`, `/invitations`, `/workspace/*`, `/admin`); `*` → NotFound.
- Real, verified product capabilities (from the Flutter and web code): tasks with dates, priority, subtasks and categories; reminders; recurring tasks (daily/weekly/monthly/yearly/custom); notes and shared notes; group tasks with invite codes; focus timer and analytics; life milestones; achievements; voice-to-task (Android); home screen widgets (Android); device calendar sync (including Google Calendar); 6 languages (ar, en, es, fr, pt, ru); light/dark and colour themes (premium themes are Pro).
- Real free vs Pro limits in the Android app (from code): 1 life milestone, 2 notes, limited AI Coach chats, ads shown, premium themes locked. Pro is Monthly / Yearly / Lifetime via RevenueCat/Google Play; **prices are not stored on the site**.
- Real availability: Android (Google Play), Web app, Windows installer, **no iOS app**.

## Problems found (original site)

### Fabricated or untrue claims (highest priority)

| # | Where | Problem |
|---|---|---|
| 1 | `DifferentSection` stat strip | Hard-coded "1200+ Active Users", "User Rating", "Languages" counters. On the live site they render as **"0+ / 0.0★ / 0 / ₹0"** because the count-up never completes. Invented numbers. |
| 2 | `TestimonialsSection` | Named testimonials (e.g. "Rahul Sharma, Product Designer, Bangalore") with no evidence they are real. |
| 3 | `SEO.tsx` JSON-LD | `aggregateRating` **4.8 from 2,450 ratings**, fabricated. Also violates Google's structured-data rules (risk of a manual action). `operatingSystem` listed **iOS**, which does not exist. |
| 4 | `faqData.ts` | "Web … versions are in active development" (the web app exists); "Team plan" (no such plan); "local neural models" (the app uses cloud AI, Google Gemini); "unlimited tasks, voice input" on the free plan (voice/AI is credit-limited); "offline-first" (not verified). |
| 5 | `PricingSection` | "Up to 50 tasks/day", "Priority Node Support", "Save over 30% annually", "Advanced Voice Support" gating: none verifiable in code; real limits differ. |
| 6 | `About.tsx`, `Privacy.tsx`, SEO descriptions | "Local intelligence models", voice transcription and suggestions "processed locally / on device". The app sends AI requests to a cloud provider. **The Privacy Policy body still contains this claim and needs the owner's/legal review** (see FINAL-CHANGELOG). |
| 7 | `Contact.tsx` | Promised a reply "within 24 hours" (unverifiable). |
| 8 | Hero badge | "AI-Powered Task Intelligence · v1.7.0": stale version string. |

### Broken functionality

| # | Problem |
|---|---|
| 9 | **Contact form never worked for visitors.** It wrote to a `feedback` collection. Firestore rules have no rule for `feedback` (only `feedbacks`, signed-in users only), so every anonymous submit hit permission-denied and showed the "email us instead" fallback. |
| 10 | Footer links to `#`: three social icons, "Security", "Status", "Cookies" went nowhere. |
| 11 | `index.html` loaded Microsoft Clarity with the placeholder id `CLARITY_PROJECT_ID`, so **every page load made a failing request (HTTP 400)** and logged a console error. |
| 12 | `index.html` has `google-site-verification` = `GSC_VERIFICATION_TOKEN` (placeholder). Left untouched (credential); needs the real token. |
| 13 | Windows installer URL `https://downloads.taskmateapp.site/TaskMate%20Setup%201.0.0.exe`: host resolves but the connection **times out** on 80/443 from the test machine. Needs the owner's check. Link kept, not removed. |

### Visual / UX

- Generic "AI SaaS" look: 8xl all-caps headline cycling words, gradient on headline + CTA + stats + icons, glassmorphism everywhere, floating draggable widgets, orbit animation ("Transform your workflow with perfect harmony"), a sandbox "playground", a 12-card feature grid of identical tiles, integrations orbit.
- Emoji used as icons (🤖 💻 🍎 🌐).
- Inner pages (About, Privacy, Terms) hard-coded to a dark background while the nav/footer follow the light/dark theme, so light theme produced a mismatched page. Contact had **no navigation or footer** at all.
- Custom cursor, Lenis smooth-scroll hijack, global animated background: accessibility and performance cost, no user value.
- No scroll-reveal consistency; mixed radii (`rounded-[3rem]` cards next to pills).

### Technical

- Four 1.4 MB PNG screenshots in the hero (5.7 MB), plus a 1.7 MB `logo.png` used as favicon, apple-touch icon, nav logo and the social-share image.
- Single 2.3 MB JavaScript bundle (every app route eagerly imported, including charts, editor, PDF export) downloaded for the landing page.
- Google Fonts loaded via CSS `@import` (chained, render-blocking) including an unused family (Plus Jakarta Sans).
- `robots.txt` allowed the signed-in app routes; sitemap fine.
- `og:image` was the 1.7 MB logo (not 1200×630).

## What was verified as fine (kept)

Routes and auth flow, Firebase/analytics/OneSignal initialisation, theme context (default dark, persisted), SEO component per-route canonical/OG logic, sitemap structure, account deletion (exists in Settings and the Android app), Google Play link (HTTP 200).

## Not verified / out of scope

- No Lighthouse run (tool not available); lab metrics were gathered with Chrome DevTools Protocol instead (see PERFORMANCE-AUDIT).
- No real product numbers (user counts, ratings) are published: the only authoritative source (the admin panel) shows ~230 registered users, which is not a marketing-grade metric, so none were added.
- Genuine fresh screenshots of the signed-in web/Android apps could not be captured because that requires signing in with real accounts. Existing real screenshots were reused (see DESIGN-SYSTEM → imagery). **Plan:** capture new screenshots from a demo account (web: 1600×900 dark+light of Dashboard, Tasks, Notes, Clock, Milestones; Android: 1080×2400 of Tasks, Add task, Recurring, Notes, Focus, Milestones) and drop them into `src/assets/marketing/`.


---

# Phase 2 addendum: performance, authentication, product storytelling

## Authentication: problems found in the old `/auth` page

- It used the full marketing look (animated blobs, framer-motion) and a heavy page for a short task.
- Errors were generic toasts; the user could not tell "wrong password" from "network down" or "popup blocked".
- No resend or cooldown after "send reset link"; no clear confirmation screen; no loading state while the session was being restored (signed-in users briefly saw the form).
- Redirect after sign-in always went to `/dashboard`, discarding the page the user was trying to reach.
- The page was indexable and listed in the sitemap although it has no content for search.
- Sign-in, sign-up and forgot-password states were not addressable in the URL (`?mode=` was not supported).

What was **verified fine and kept**: the `useAuth()` API (`signInWithEmail`, `signUpWithEmail`, `signInWithGoogle`, `resetPassword`), Firebase project config, redirect for signed-in users, protected routes.

## Performance: findings (reproduced with Lighthouse, mobile profile = Slow 4G + 4x CPU)

Baseline mobile score **39**, LCP **7.6 s**, 31 requests, 1.1 MB. Causes: Firebase/Auth/gtag/gapi loaded on public pages (about 330 KB), a 286 KB favicon, the OneSignal tag on every page, one 288 KB gz JS entry containing the dashboard providers, and a client-rendered landing page. Full table and fixes: PERFORMANCE-AUDIT.md.

## Product storytelling: gaps found

The tour covered tasks, repeat dates, focus timer, goals and sharing, but not **Voice & AI** or **Calendar**, two real Android features. They were added as labelled examples ("Example · Android app", not live demos). Only features that exist in the app are described, with the AI limits stated (free accounts get a few credits, Pro is unlimited).

## Not verified in Phase 2

- Real Google OAuth, real email delivery (reset), Firestore profile sync after sign-up. Tests ran against the Firebase Auth **emulator** with throwaway accounts; the owner's real credentials were never typed into any form.
- Safari, Firefox and real devices.
