# Phase 3 final implementation report

**Nothing was deployed. No Firestore rules, indexes, Cloud Functions or production data were changed.** Production was used read-only through the owner's signed-in browser session.

## Outcome

| Requirement | Status |
|---|---|
| Authenticated app audited, written up | Done: AUTHENTICATED-APP-AUDIT.md |
| Real data on the web (it was stubbed out) | **Done** for tasks, notes, milestones, plan. Verified with the owner's real data (read-only) |
| Free: view mobile-created tasks | Done, tested |
| Free: no task create/edit/complete/delete/subtask on web | Done in the data layer (server-verified plan) and UI; **not enforceable by Firestore rules** (documented) |
| Free: 2 notes, 1 milestone | Done, tested incl. concurrency; hard server-side guarantee not possible with rules |
| Pro: full functionality | Done, tested (tasks, subtasks, notes, milestones). Recurring *templates* are mobile-only |
| Contextual upgrade gates, reusable component | Done (`UpgradeGate`), keyboard accessible, bottom sheet on phones |
| Upgrade button -> real flow | Goes to Google Play / pricing section. **No web checkout exists; a purchase was not verified end to end** |
| Dashboard redesign, real data only, empty states | Done |
| Notes workspace (autosave, save status, search) | Done |
| Milestones workspace (progress from real dates) | Done |
| Insights from real tasks | Done (rewritten; analytics service is a legacy stub) |
| Mobile navigation | Done (drawer); the old phone-blocking overlay removed |
| Auth and recovery audit | Done: AUTHENTICATION-AUDIT.md. Real Google OAuth and real reset email **not verified** |
| Tests | 14 unit, 15 emulator/rules, 33 browser, plus a live plan-change test: all passing |
| Visual QA 8 widths x Free/Pro x themes | 140 captures, no overflow, one `h1`, no console errors; screenshots reviewed; defects fixed |
| Docs | The 10 requested files (below) |

## What changed (files)

**New:** `src/lib/entitlements.ts` (+test), `src/data/{model,guard,repos}.ts` (+`repos.emu.test.ts`), `src/contexts/EntitlementContext.tsx`, `src/components/premium/UpgradeGate.tsx`, `src/components/app/kit.tsx`, `src/hooks/useLiveData.ts`, `scripts/seed-emulator.mjs`, `scripts/emu-test.mjs`, `docs/*.js` (test scripts).

**Rewritten:** `components/app/AppLayout.tsx` (shell), `pages/{Dashboard,Tasks,Notes,Milestones,Analytics}.tsx`, `hooks/{useTaskData,useTaskOperations}.ts`, `services/{noteService,milestoneService}.ts`, `contexts/PremiumContext.tsx`, `components/premium/PremiumGate.tsx`.

**Edited:** `AppShell.tsx` (providers, routes), `contexts/TaskContext.tsx` (loading/offline/error), `lib/firebase.ts` (Firestore emulator when emulator mode is on), `index.css` (focus ring), `components/tasks/TaskDialog.tsx` (button colour), `pages/{Clock,Settings,Groups,GroupDetail}.tsx` (heading levels, labels), `tsconfig.app.json` (exclude test files), `package.json` (scripts, `vitest@2.1.9`, `@firebase/rules-unit-testing`).

**Removed:** `AppSidebar`, `AppHeader`, `MobileBlockOverlay`, `NotificationBell`, `NotesSidebar`, `JoinNoteDialog`, `NoteCard`, `NoteDetail`, `MilestoneDetail`.

## Test results

See TASKS-NOTES-MILESTONES-QA.md, RESPONSIVE-QA.md, FIREBASE-SECURITY-AUDIT.md. TypeScript: 8 errors, all pre-existing in files not touched (groups, workspace, `TaskDialog` member helpers, `PremiumGate` variant types were fixed). Production build passes and still pre-renders the landing page.

## Security limitations (read these)

1. Firestore rules cannot separate web from mobile writes; Free users can write their own tasks by bypassing the web app, exactly as they can in the Android app. Closing this needs a callable function + App Check or a platform claim (mobile change).
2. Rules cannot count documents; note/milestone limits are verified by the web data layer and by the mobile app's own client checks.
3. `admins/{id}` is readable by any signed-in user (existing rule).

## Decisions needed from the owner

1. ~~Focus page gate~~ Resolved: removed; only Task Pomodoro is locked (see the Focus section below).
2. Email verification on sign-up (none today).
3. Custom password-reset action URL / in-app reset page (changes Firebase console config).
4. Whether to pursue server-side enforcement (security gaps 1 and 2).
5. Whether to rebuild or retire the legacy groups/team/workspace/notification features (currently hidden).

## Pending production actions

- None for this change set. When deploying the web app: confirm the production domain is in Firebase Auth authorized domains; sign in with a real Free and a real Pro account and walk the checklist in FINAL-CHANGELOG.md; confirm a real Android purchase flips the web to Pro.

## Known limitations

Task create/edit uses the old `TaskDialog`; Focus, Settings and legacy pages not redesigned; no authenticated-route Lighthouse numbers; no pagination for very large task lists; reduced-motion not audited in the app shell; Chrome only; the final responsive sweep was not re-run after the last small fixes (covered by the functional suite and a 360px spot check).

## Documents

AUTHENTICATED-APP-AUDIT.md, AUTHENTICATED-DESIGN-SYSTEM.md, FREE-PRO-ACCESS-MATRIX.md, SUBSCRIPTION-GATING.md, AUTHENTICATION-AUDIT.md, FIREBASE-SECURITY-AUDIT.md, TASKS-NOTES-MILESTONES-QA.md, RESPONSIVE-QA.md (updated), PERFORMANCE-AUDIT.md (updated), FINAL-IMPLEMENTATION-REPORT.md.


## Focus update (follow-up request)

**Request:** remove the Focus page gate, lock only the task Pomodoro for Free, add Picture-in-Picture, and make sure the Pomodoro syncs properly with tasks. Keep it basic.

**Done**
- Page gate removed. **Clock and Stopwatch work for Free and Pro.** **Pomodoro is locked for Free** (tab shows a lock, panel explains it, button opens the Pro gate). For Pro it is enforced again in the data layer.
- **Timers live in an app-level `FocusProvider`** (`src/contexts/FocusContext.tsx`) and are timestamp-based (`src/lib/focusTimer.ts`, unit tested), so they do not drift when the tab is in the background and **keep running while you open other pages**. A small timer chip appears in the top bar and the tab title shows the countdown.
- **Pomodoro <-> task sync** (same fields as the Android app): starting a session writes `focusTimerIsRunning`, `focusTimerStartTime`, `focusTimerRemainingSeconds` on the task; pause, finish and reset clear them; session length is the task's `focusDurationMinutes` (else 25 min); 5-minute break after.
- **Bug fixed:** the old page marked the task **completed** whenever a Pomodoro ended. A finished session now never completes the task; there is an explicit "Mark task done" button.
- **Phone conflict:** if the Android app is already running a timer on that task, the web refuses to start it and says so. Stale flags (start + remaining already in the past) are ignored so a closed app can never block the web timer.
- "Today" numbers were hard-coded zeros; now real, counted from completed sessions **in this browser** (the web has no server-side focus statistics).
- **Picture-in-Picture** for all three modes: the Document Picture-in-Picture window with working Start/Pause/Reset/Lap buttons where the browser supports it; otherwise a video-based PiP that shows the time (no buttons). PiP stays open across pages. If the window cannot be created, the code falls back automatically and shows a message only if both fail.
- Also fixed a Vite dev-only flake (`optimizeDeps.include` in `vite.config.ts`).

**Tests:** 20 unit (6 new for the timers), 24 browser tests (`docs/focus-tests.js`; Free: no page paywall, Stopwatch runs/pauses/resets and keeps counting across pages, Pomodoro locked with gate; Pro: task list, session length from task, start writes task flags, pause clears, finish -> Break, **task not completed**, today count, phone-conflict block, keeps running across pages, reset releases the task), plus the earlier 33 browser flows, all passing.

**Limits (honest)**
- PiP could not be fully shown here: headless Chrome and the Claude browser pane block popup windows. In the pane the Document PiP window was refused, and the video-PiP fallback did activate (`pictureInPictureElement` set, then closed cleanly). The Document PiP window itself (with buttons) was not seen open; open it once in normal Chrome/Edge to confirm.
- Writing the focus flags needs the tab to stay open: if the tab is closed mid-session a best-effort cleanup runs on page hide, otherwise the task keeps the running flag until it goes stale (start + remaining time). The Android app was not run against these writes.
- Focus minutes are not written to the app's server-side stats (that repository was not inspected for the web).
- Pomodoro is task-based only (no free-form Pomodoro), as in the original page.


## Loader and notification update (follow-up request)

### Lottie loader
- The bouncing logo, blurred blobs and gradient bar were replaced by a **custom Lottie animation made for TaskMate**: a ring and check mark that draw themselves, hold, then erase (3 s loop, 30 fps, 3.4 KB JSON). Source: `src/assets/lottie/taskmate-loader.json`; component `components/loader/TaskMateLoader.tsx`; page `components/LoadingPage.tsx` (loader + "Loading TaskMate", nothing else).
- It was drawn by hand rather than downloaded from LottieFiles (no account/licence needed, and it is recoloured per theme: `#7a54b8` light, `#b79cff` dark). Honours `prefers-reduced-motion` (shows the finished check, no motion).
- `lottie-web` (light build, 47 KB gzip) is a **separate lazy chunk**, loaded only when the loader shows; the public landing entry bundle is unchanged (85 KB gzip). A CSS ring shows for the first moments until the chunk arrives.

### Notification permission for reminders
- Reminders set on the web now need browser notification permission. States: **granted** (picker opens), **not asked** (short explanation + "Allow notifications"; the browser prompt appears when you press Set a reminder), **blocked** (the Set a reminder button is disabled, no picker, a notice explains how to turn notifications back on with steps for Chrome, Edge, Firefox and Safari, plus "Check again"), **unsupported** (says so and points to the Android app).
- Changes made in the browser's site settings are picked up live (Permissions API, and on window focus), so "Check again" or simply coming back works without reloading.
- A new or changed reminder cannot be **saved** without permission (guard in the task dialog); an unchanged existing reminder is kept and can still be cleared.
- Settings has a new **Notifications** card showing the status and the same help.

### FCM token: a real bug found and fixed
- **Bug:** the web app saved the token to `user_profiles/{uid}.webFcmToken`, but all reminder Cloud Functions (`reminderEngine`, `recurringEngine`, `milestoneEngine`) read **`users/{uid}.webFcmToken`**. Web notifications could therefore never be delivered.
- **Fix:** the token is now saved to `users/{uid}.webFcmToken` (+ `webFcmTokenUpdatedAt`) and cleared there on sign-out. A write failure is no longer ignored. Rules allow it (the field is not protected) and the emulator tests prove an owner can write only their own token and cannot use it to change billing fields.
- **Verified against production (read only):** your `users` document now contains `webFcmToken`; the old `user_profiles` document still holds a stale token from the old code, which nothing reads (harmless, can be deleted later).
- **Disclosure:** loading the dev build while signed in as you made the app register your browser's token, i.e. one small write to your own `users` document (`webFcmToken`, `webFcmTokenUpdatedAt`). This is what the app does on any sign-in with notifications allowed; nothing else was written to production.

### Behaviour to know about (backend, not changed)
The reminder functions use `user.fcmToken || user.webFcmToken`. A user who has the Android app (a phone token) always gets the notification on the phone, and the web token is only used when there is no phone token. So for someone with both, web notifications will not fire. Changing that means editing and deploying Cloud Functions (not done; needs your approval).

### Tests
`docs/notification-loader-tests.js` (11 browser tests: loader renders and old logo gone; blocked, undecided-denied, undecided-allowed, already-allowed, unblocked-in-settings, Settings card), emulator rules tests for the token (3 new, 18 total), plus all earlier suites re-run: 20 unit, 18 emulator, 33 Free/Pro, 24 Focus. All passing. Browser permission states were simulated by stubbing the Notification and Permissions APIs; the real browser prompt and real push delivery (a notification arriving on screen) were not tested.

### Dev-only fix
`vite.config.ts` pre-bundles the Tiptap extensions and Lottie so the dev server does not re-optimise mid-session (this caused several false test failures). No effect on production builds.


## Reliability pack (second follow-up)

**Done in the web app (ready to ship)**
- **Landing-page tasks are no longer lost.** What a visitor types into the landing demo is kept on the device (3 days) and, after sign-up or sign-in, offered at the top of Tasks and the Dashboard ("You typed 2 tasks on the website", Add / Dismiss). Nothing is added without a click, relative dates ("tomorrow") are worked out from when it was typed, and reminders are only kept when notifications are allowed. On the Free plan (no task creation on the web) the offer explains the tasks can be added in the Android app and "About Pro" opens the gate; it never silently adds or drops them.
- **Quick add bar** on Tasks (Pro): type "Pay rent every 1st at 9am urgent", see a live preview (date, repeat, priority, whether a reminder will be set), press Enter. Several tasks with ";". Free users see a locked bar that opens the Pro explanation. Saved in the same shape the Android app uses (priority index, `isRecurring`, ISO dates, colour index).
- **Lean task editor** replaces the old 1,300-line dialog on the Tasks page: title, description, due, repeat, priority, reminder (locked with help until notifications are allowed), focus session length, subtasks. It only sends the fields it manages, so **editing a task never erases phone-set fields** (category, colour, tags, group; verified). The old dialog remains only for the hidden group pages.

**Done in Cloud Functions, NOT deployed (needs your approval)**
- `reminders/reminderEngine.ts`: a reminder the user set on a task is now delivered to **every registered device** (phone token and browser token), not just the first (`utils/pushTokens.ts`, 4 tests). Semantics: sent if at least one device receives it (no retry, so no duplicate on the one that did); all tokens dead = skipped; otherwise retried as before. The daily digest, recurring summary and milestone pushes were deliberately **not** changed: sending those to more devices would only add notifications. Type-check passes; it has not been run against real FCM. Deploy with `firebase deploy --only functions:<reminder function>` after review.

**Not done in this pack (need your decision or production changes)**
- Server-side enforcement of Free limits (needs callable functions + mobile changes), email verification at sign-up, and the in-app password-reset page (needs a Firebase console action-URL change).

**Tests:** 27 unit (new: capture mapping, pending capture), 21 browser tests (`docs/reliability-tests.js`), notification tests updated for the new editor, all earlier suites re-run and passing (18 emulator/rules, 33 Free/Pro, 24 Focus, 11 notifications/loader); production build passes.
