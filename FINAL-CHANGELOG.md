# Final changelog: TaskMate website

Two phases are recorded here. **Phase 2 (performance, authentication, product experience) is first.** Nothing from Phase 2 has been deployed.

---

# Phase 2: performance, authentication redesign, product experience

## Summary

The public site now loads without Firebase, ships 86 KB of JavaScript instead of 647 KB, and paints a pre-rendered landing page. The sign-in, sign-up and password-reset screens were redesigned without touching the existing Firebase Auth logic. The product tour gained two real features (Voice & AI, Calendar).

| Mobile (Slow 4G, 4x CPU) | Before | After |
|---|---|---|
| Lighthouse performance | 39 | 86 |
| LCP | 7,626 ms | 1,063 ms |
| CLS | 0 | 0 |
| TBT | 1,353 ms | 529 ms |
| JS / total transferred | 647 KB / 1,139 KB | 86 KB / 240 KB |
| Requests | 31 | 9 |

Desktop: performance 78 to 99, LCP 2,205 ms to 812 ms. Accessibility 90 to 100. Details and method: PERFORMANCE-AUDIT.md.

## Changed

- **Public / app split:** `App.tsx` (public routes, theme + router only) and lazy `AppShell.tsx` (all providers, auth, signed-in routes).
- **Landing pre-rendered at build time and hydrated** (`scripts/prerender.mjs`, `src/prerender-entry.tsx`, `main.tsx`).
- **Third-party deferral:** analytics on first interaction or 8 s, OneSignal after idle inside the app shell, Firebase never loaded for anonymous visitors on public pages.
- **Authentication UI:** `pages/Auth.tsx`, `components/auth/AuthShell.tsx`, `components/auth/fields.tsx`. Sign in, sign up, forgot password, link-sent with resend cooldown, session-check state, actionable errors, return-to-intended-page redirect, `noindex`.
- **Product tour:** new Voice & AI and Calendar tabs (labelled examples), feature strip updated.
- **Assets:** favicon 286 KB to 4 KB, app logo 1.7 MB to 74 KB, theme-specific hero images, phone crop.
- **CSS motion** replaces framer-motion on public pages; hero text no longer animated.
- **Accessibility:** list semantics, button and footer contrast, labelled inputs, error association.
- **Contact page:** Firebase imported at submit time; inline error state.

## Preserved

`useAuth()` API and behaviour, Firebase configuration, signed-in redirects, protected routes, all app routes and providers (now lazy), theme persistence, SEO component API. Only two intentional changes touch `AuthContext`: a session hint written on auth state change, and a 3 s cap on the push-token cleanup during sign-out (sign-out hung when Firestore was unreachable).

## Not changed

Firebase production config, credentials, security rules, Cloud Functions and backend behaviour. No deployment was performed in Phase 2.

## Tests performed

| Test | Result |
|---|---|
| Functional checks (landing, tour, nav, contact, links) | 31 / 31 |
| Auth flows against the Firebase Auth **emulator** (throwaway accounts) | 38 / 38 |
| Lighthouse, mobile and desktop, median of 5 | see table above |
| Responsive sweep, 9 routes x 8 widths (360, 375, 390, 430, 768, 1024, 1280, 1440) | see RESPONSIVE-QA.md |
| TypeScript | 12 errors, all pre-existing in files not touched in Phase 2 |
| ESLint on touched files | 0 errors |
| Production build | passes |

Test scripts are kept in `docs/` (`auth-flow-tests.js`, `functional-tests.js`, `responsive-qa.js`, `lighthouse/run-lighthouse.js`); raw Lighthouse JSON in `docs/lighthouse/`.

## New dependencies

None at runtime. Dev-only tooling used outside the project (Lighthouse, puppeteer-core, Firebase emulator via `firebase-tools`).

## Production deployment checklist

1. Run `npm run build` (it now also prerenders) and confirm `dist/index.html` contains `<template id="static-landing">`.
2. Confirm the host rewrite `/* -> /index.html` (Netlify config already has it) so `/auth` and app routes still work.
3. **Do not set `VITE_USE_AUTH_EMULATOR` in production.** Without it the emulator code path is inert.
4. Deploy, then sign in with a real account yourself, in both a fresh browser and one with an existing session. Check: redirect to `/dashboard`, sign-out, a protected URL while signed out (should land on `/auth` and return afterwards).
5. Check **password reset** with a real mailbox, including the Firebase-hosted reset page and the sender/template wording.
6. Check **Google sign-in** on the production domain (authorised domain and OAuth consent screen).
7. Check a new sign-up creates the Firestore user profile as before.
8. Verify analytics events still arrive (deferred to first interaction or 8 s) and that OneSignal initialises inside the app.
9. Re-run `docs/lighthouse/run-lighthouse.js` against the live URL; compare with PERFORMANCE-AUDIT.md.
10. Replace placeholders in `index.html`: `GSC_VERIFICATION_TOKEN` and the Clarity id (tag currently commented out).
11. Submit the updated `sitemap.xml` in Search Console.
12. Verify the Windows download link (`downloads.taskmateapp.site` timed out during testing).
13. Review the Privacy Policy sentences about on-device AI processing (AI requests go to a cloud model).
14. Smoke-test on a real iPhone (Safari) and a real Android phone.

## Remaining limitations

- Mobile TBT is 529 ms (target for "good" is under 200 ms), so the mobile score is 86, not 90+. Next step: hydrate below-the-fold sections lazily.
- There is no email-verification flow in the app, so none was added to the UI. Password reset completes on Firebase's hosted page.
- Real Google OAuth, real email delivery and Firestore profile creation were not exercised (emulator only). The owner's real credentials were not entered anywhere.
- Returning-user redirect on `/` depends on a local session hint; if site data is cleared the user sees the landing page once and is redirected after signing in.
- Visitors who leave a public page before interacting or 8 s are not counted by analytics.
- `taskmate_pending_capture` (text typed in the landing demo) is still not turned into tasks after sign-up.
- Safari, Firefox and real-device testing not done; lab data only, no field data.
- The signed-in app was not re-profiled; its first-load JS is still large.

---

# Phase 1: website redesign

## Summary

The landing page and public pages were rebuilt around one idea, **"Say it once. TaskMate remembers."**, with a live capture demo, real product imagery, working feature demos, honest pricing and FAQ, and a consistent light/dark design system. Fabricated claims were removed, the contact form was fixed, the app was split by route, and images were cut from about 7.4 MB to 0.3 MB.

## Changed

**Landing:** two-column hero with live natural-language capture, use-cases, tabbed product tour with working demos (repeat dates, focus timer, goal countdown), how-it-works, platforms, verified Free vs Pro table, truthful FAQ, final CTA, real-links footer, accessible mobile menu.

**Inner pages:** About rewritten; Contact rebuilt (accessible form, honeypot, Firestore path); Privacy and Terms restyled (text unchanged); all theme-aware.

**Removed (untrue or harmful):** fake stat counters, invented testimonials, fabricated 4.8 rating in structured data, iOS listing, false FAQ answers, unverifiable pricing claims, "reply within 24 hours", dead `#` links, custom cursor, smooth-scroll hijack, animated background, emoji icons, the `lenis` dependency.

**Technical:** route-level code splitting, WebP images with dimensions, non-blocking fonts, 1200x630 social card, robots rules for the signed-in app, updated sitemap, disabled the failing Clarity tag, Firestore rule for `contact_messages` (since deployed with the owner's approval), admin-panel Contact Messages inbox (added at the owner's request).

## Remaining items carried over

- Product images are existing real screenshots; fresh ones from a demo account would be better.
- The hero capture demo is a rule-based parser, not the AI.
- Real social proof (store rating, genuine reviews) only when it exists.
- Per-page OG images and regional-language variants.
