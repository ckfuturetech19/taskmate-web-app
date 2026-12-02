# Responsive & functional QA

## Phase 3: authenticated app

**Method.** Local emulator build, Chrome with real viewport emulation (touch + mobile UA up to 430px). Script: `docs/authenticated-responsive-sweep.js`. Two sessions (Free and Pro) x 7 routes (Dashboard, Tasks, Notes, Milestones, Focus, Insights, Settings) x 8 widths (360, 375, 390, 430, 768, 1024, 1280, 1440) in dark, plus light at 390 and 1280: **140 page captures** in `docs/screenshots/phase3-sweep/` (results in `sweep-free.json` / `sweep-pro.json`), plus the key flows at 1280 in `docs/screenshots/phase3/` and the Free upgrade gate at 390.

| Check | Result |
|---|---|
| Horizontal overflow (140 captures) | **None** |
| Exactly one `h1` per page | **140 / 140** |
| Console / page errors | **None** (analytics 400s from the fake emulator API key are excluded) |
| Images without `alt` | 0 |
| Unlabelled buttons/links | 2 on Settings found, **fixed** (re-run of the suite after the fix is the functional run; the sweep was not repeated) |
| Phone navigation | Left drawer from a menu button; sidebar from 1024px |
| Top bar at 360px | Title, compact actions, plan badge, theme, account fit on one row (after fix) |
| Upgrade gate on a phone | Bottom sheet, buttons stacked and full width |

Reviewed screenshots: dashboard (390 dark, 1280 light), Free tasks, Free and Pro gates, milestone gate, Pro task editor. Defects seen and fixed: squeezed title on phones, pink focus ring, gradient create button.

**Limits.** Small touch targets (<32px) remain on a few header/icon buttons and inline links (counts in the JSON); the sweep did not re-run after the final icon-only button change, which was covered by the functional suite only; Chrome only; no real devices; the legacy Focus, Settings and unlisted workspace pages keep their internal layouts (checked for overflow and errors, not redesigned).

---

# Phase 2 record (public site)

## Phase 2 results (latest)

### Method

- Chrome via `puppeteer-core` with **real viewport emulation** (widths up to 430 use `isMobile` + touch), against the **production build** (`vite preview`).
- Widths: **360, 375, 390, 430, 768, 1024, 1280, 1440**.
- Routes (9): `/`, `/about`, `/contact`, `/privacy`, `/terms`, `/auth` (sign in), `/auth?mode=signup`, `/auth?mode=forgot`, and a non-existent route (404). 9 x 8 = **72 combinations**.
- Per page: full scroll (to trigger reveals), then horizontal overflow, `h1` count, images without `alt`, small interactive targets, console errors, failed requests, and a full-page screenshot.
- Files: `docs/screenshots/after/` (72 PNGs), raw results `docs/qa-report.json`, script `docs/responsive-qa.js`.

### Results

| Check | Result |
|---|---|
| Horizontal overflow, 72 combinations | **None** |
| Exactly one `h1` per page | **Pass** (72/72) |
| Images missing `alt` | **0** |
| Console errors / failed requests | **None**, except the 404 page's own intentional `console.error("404 Error: ...")` |
| Small targets (< 32 px in one dimension) | landing up to 22, About/Contact/Privacy/Terms 12, auth 4 to 5, 404 0 (mostly inline text links and chips; see notes) |

### Functional tests: 31 / 31 passed (`docs/functional-tests.js`)

Hero capture, multi-task split, chips, empty state, tour tabs and keyboard navigation, recurring demo, focus timer, goal countdown, FAQ, theme toggle, no dead `#` links, store/sign-in links, nav scroll, mobile menu open/close/Escape/link scroll, Contact labels and honeypot, page loads, no console errors.

The contact form was **not submitted** (it would write to the production database).

### Authentication tests: 38 / 38 passed (`docs/auth-flow-tests.js`)

Run against the **Firebase Auth emulator** (`127.0.0.1:9099`) with throwaway accounts. No real credentials were typed anywhere.

| Area | Checked |
|---|---|
| Rendering | sign-in view has heading, form, Google, forgot and sign-up links; one `h1`; inputs labelled with autocomplete; page is `noindex` |
| Validation | empty submit shows field errors and focuses the first invalid field; `aria-invalid` + described error; malformed email rejected before any request; password under 6 characters rejected; strength meter updates; show/hide toggle |
| Sign up | switches view via `?mode=signup`; missing name asked for; terms and privacy links shown; account created and redirected to `/dashboard`; session hint stored; user exists in the emulator with display name; duplicate email shows a clear message |
| Sign in | unknown account and wrong password give clear errors with recovery actions; success returns to the originally requested page (`/tasks`) |
| Redirects and session | signed-in visitor on `/` and on `/auth` is redirected away; protected route sends a signed-out user to `/auth` with a notice; logout returns to the landing page, clears the hint and re-protects the dashboard |
| Forgot password | view loads; empty and malformed emails rejected; request shows the sent state; Firebase generated a reset code; resend is on a cooldown; reset with the code works (emulator equivalent of the hosted page), old password stops working, new one signs in |
| Google | emulator popup flow completes and redirects (not real Google OAuth) |
| Console | no unexpected console or page errors during all flows |

Not covered: real Google OAuth, real email delivery, Firestore profile creation (the Firestore emulator needs Java 21; this machine has 17).

## Issues found during QA and fixed

| Issue | Cause | Fix |
|---|---|---|
| Mobile menu link did not scroll to the section | Native hash jump cancelled by the collapsing menu | `LandingNav.goTo`: close menu, then `scrollIntoView` |
| Nav wrapped at 360 px | Not enough width | `whitespace-nowrap`, "Start" label under 400 px |
| Smooth scroll to `#faq` landed wrong on phones | `content-visibility: auto` guessed section heights | removed `content-visibility` |
| Sign-out hung offline | push-token delete awaited with no timeout | 3 s timeout in `AuthContext.signOut` |
| Accessibility defects (list structure, button contrast 4.38:1, footer contrast) | Phase 1 markup/colours | fixed; Lighthouse accessibility 100 |
| Hydration flash of wrong theme/images | Theme-specific render at hydration | dark during hydration, theme images after mount |
| Hero text slow to appear | entrance animation blocked by busy main thread | no hero animation |

Earlier 390/360 screenshots that looked clipped were a headless-Chrome minimum-window artefact; real emulation shows no overflow.

## Remaining notes

- Small-target counts are mostly inline text links, chips and footer links. WCAG 2.2 AA requires 24 px; not measured element by element.
- Tour tabs scroll horizontally on phones with no fade hint.
- Screenshots are dark by default; light theme was checked on a subset in Phase 1 and via computed contrast in Phase 2, not a full 72-page light set.
- Chrome only. iOS Safari, Samsung Internet and Firefox were not tested.

---

## Phase 1 record

Phase 1 ran widths 1440, 1280, 768, 390, 360 on 29 combinations with the same checks (no overflow, one `h1`, no missing alt, no console errors) plus a light-theme pass; the fixes listed there (menu scroll, nav wrap, phone image crop, Privacy/Terms layout, light-theme contrast) are carried in the table above and FINAL-CHANGELOG.md.
