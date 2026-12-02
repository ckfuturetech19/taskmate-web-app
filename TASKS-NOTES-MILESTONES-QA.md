# Tasks, notes and milestones: QA results

Environment: local Firebase **emulators** (Auth :9099, Firestore :8085 running the production `firestore.rules`), dev build on :5191, Chrome via puppeteer, throwaway accounts. Seed: `npm run seed:emulator` (Free account with a phone-style task set, 1 note, 1 milestone; Pro account with the same tasks). Production was used **read-only** (the owner's signed-in session) to confirm that real mobile-created tasks, notes and a milestone load on the new pages; no production data was written.

## Automated suites

| Suite | File | Result |
|---|---|---|
| Entitlement unit tests | `src/lib/entitlements.test.ts` (`npm test`) | 14 / 14 |
| Emulator integration + rules | `src/data/repos.emu.test.ts` (`npm run test:emu`) | 15 / 15 |
| Browser Free + Pro flows | `docs/e2e-free-pro-tests.js` | 33 / 33 |
| Live plan change in an open session | `docs/live-plan-change-test.js` | Pass: Free -> Pro -> Free with no reload |

## Free user (browser)

| # | Check | Result |
|---|---|---|
| 1 | Can log in, reaches dashboard | Pass |
| 2 | Sees every mobile-created task (incl. completed under Completed) | Pass |
| 3 | No task control is an interactive checkbox; "Add task" carries a Pro tag | Pass |
| 4 | Add task opens the contextual gate (Explore Pro, Get Pro on Android, Escape closes) | Pass |
| 5 | Task detail shows description, due date, subtasks; no Edit/Delete | Pass |
| 6 | Create / update / complete / delete from the browser console (data layer) | All refused (`EntitlementError`) |
| 7 | Setting `isPro` in `localStorage` | No effect (server re-read) |
| 8 | Notes: sees phone note, creates the 2nd, 3rd shows "2 of 2 notes used" | Pass |
| 9 | 6 parallel note creations after the limit | 0 created, count stays 2 |
| 10 | Milestones: sees phone milestone with progress; 2nd shows "1 of 1 milestone used" | Pass |
| 11 | No console or page errors | Pass |

Direct task writes to Firestore by a Free user with their own token are **not** blocked by rules (see FIREBASE-SECURITY-AUDIT.md, gap 1). That is the documented architectural limit, not a passing test.

## Pro user (browser)

Login; Pro badge, no Free panel; tasks are interactive; no Pro tag on Add task; complete a task; open the editor (no paywall); create "E2E Pro task" and see it; detail shows Edit/Delete; delete it; subtasks via the data layer; 3 notes and 2 milestones created with no limit; New note opens the editor; no console errors. All pass.

## Data-layer tests (emulator)

Free: view and map mobile task (int priority -> `high`, `isCompleted` subtasks); all five task mutations refused and the mobile task unchanged; notes 2 allowed / 3rd refused with usage 2 of 2; 10 simultaneous creates leave exactly 2; two clients racing never exceed 2; edit and delete own note, delete frees a slot; milestones 1 allowed, 4 simultaneous creates leave 1. Pro: full lifecycle, correct document shape (`priorityLevel: 2`, `userId`, `isDeleted`), soft delete. Unverified (no user document): task, note and milestone creation refused.

## Defects found by testing, fixed

| Defect | Fix |
|---|---|
| Clicking "New note" before the plan loaded showed "couldn't confirm your plan" | Create buttons disabled until the plan is known |
| New notes showed "Jan 1" until the server answered | Snapshots read with `serverTimestamps: 'estimate'` |
| "New note" kept spinning on a slow connection although the note existed | 4 s acknowledgement grace; errors still propagate |
| Phone top bar squeezed the page title to one letter | Action buttons icon-only below 640px |
| Pink global focus ring | Accent-coloured ring |
| 2 unlabelled buttons and a switch on Settings | Labelled |
| Pages had two `h1`s | One `h1` in the top bar |

## Notes workspace behaviour

Autosave after 900 ms of inactivity with a status line (Saved / Unsaved changes / Saving / Not saved + Retry); pending edits are flushed on navigation and a browser prompt appears if the tab closes with unsaved work; remote changes (from the phone) update the open note only while there are no local edits, so typing is never overwritten. Plain/markdown notes from the phone are shown as paragraphs; saving writes HTML, which the Android app already converts (`html_converter.dart`). Markdown syntax characters therefore remain visible as text when edited on the web.

## Not tested

Real Firestore (production) writes; real multi-device races; offline edit then reconnect (listener fallback only observed); note collaboration (participants), AI note insights and joining shared notes (legacy, removed from the web UI); iOS/Android browsers; screen readers.
