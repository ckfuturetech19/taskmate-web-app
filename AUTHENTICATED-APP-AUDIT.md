# Authenticated app audit (Phase 3)

Scope: everything behind sign-in in `taskmate-web-app`. Method: read the code paths, then verify behaviour in a browser against the Firebase emulators (local, throwaway accounts) and, read-only, against the owner's signed-in production session.

## Headline findings

1. **The web app's data layer was disabled.** During an earlier "Firebase migration" every REST/socket call was commented out and replaced by stubs that return empty arrays or do nothing: `useTaskData`, `useTaskOperations`, `noteService`, `milestoneService`, `NotificationContext`, `analyticsService`, groups in `TaskContext`. Consequence: **no signed-in user, Free or Pro, could see a task, note or milestone on the web**, mobile-created data included. Creating or editing did nothing (and reported success).
2. **"Free = read-only" existed only as UI.** `Tasks.tsx` disabled buttons when `isPremium` was false. Nothing in the data layer checked it. The only Pro signal (`user.isPro`) was read once at sign-in, so a plan change mid-session was never seen.
3. **Notes/milestone limits were UI-only too** (`milestones.length >= 1` opened an upgrade dialog; notes had no check) and operated on stubbed services.
4. **A full-screen overlay blocked every viewport under 768px** (`MobileBlockOverlay`), so the app could not be used or tested on a phone.
5. Notifications, groups/teams, workspace and the analytics service are still legacy stubs (no working backend). Their nav entries and bell were removed rather than shipped as dead controls.
6. Visual: decorative blurred orbs and dot pattern behind the app, gradient buttons and tabs, five different card styles, two `h1`s per page, a pink global focus ring.

## Authenticated routes (from `AppShell.tsx`)

| Route | Status after Phase 3 |
|---|---|
| `/dashboard` | Rewritten, live data |
| `/tasks` | Rewritten, live data, Free read-only / Pro full |
| `/notes`, `/notes/:noteId` | Rewritten as one list+editor workspace (autosave) |
| `/milestones` | Rewritten; `/milestones/:id` redirects to it |
| `/clock` (Focus) | Kept; existing Pro gate restyled (see matrix) |
| `/analytics` (Insights) | Rewritten from real tasks only |
| `/settings` | Kept, new shell |
| `/auth` | Phase 2 redesign, unchanged |
| `/admin` | Unchanged (admin custom claim) |
| `/groups*`, `/projects*`, `/team-tasks*`, `/workspace*`, `/notifications`, `/reminders`, `/invitations` | Not in the navigation. Backed by legacy stubs. Routes left in place, **not audited or supported** |

## Where the source of truth for Free/Pro lives

- Firestore `users/{uid}.isPro` (boolean). Written **only** by the RevenueCat webhook Cloud Function (`functions/src/modules/revenuecat/webhook.ts`): `INITIAL_PURCHASE`, `RENEWAL`, `PRODUCT_CHANGE`, `RESTORE` set `isPro: true` with `proStartDate`/`proEndDate`; `EXPIRATION`, `REVOCATION`, `BILLING_ISSUE` set `isPro: false`.
- Firestore rules block client writes to `isPro`, `isAdmin`, `proStartDate`, `proEndDate`, `proPlanType`, `proPrice`, `proCurrency`, `proStore`, `proRenewalNumber`, `proTransactionId`, `aiCredits` (verified by tests).
- The Flutter app (`isProUserProvider`) and Cloud Functions (`ai/aiOperations.ts`, `middleware/auth.ts`) read the same field. The web now does too.
- Mobile enforces Free limits **client-side**: 2 notes (`notes_fab_widget.dart`, `note_form_screen.dart`) and 1 milestone (`milestone_fab_widget.dart`, `milestone_form_screen.dart`). The web numbers match.

## Data model the web now uses (mirrors Flutter datasources)

| Data | Path | Notes |
|---|---|---|
| Tasks | `users/{uid}/tasks/{id}` | `priorityLevel` int 0-3, dates ISO strings, `subtasks:[{id,title,isCompleted}]`, soft delete `isDeleted` |
| Notes | `notes/{id}` | `ownerId`, `isArchived`, `isPinned`, content is HTML (web) or markdown/plain (mobile) |
| Milestones | `users/{uid}/milestones/{id}` | `isDeleted`, `startDate`, `endDate`, `intervalType`, `notificationEnabled` |
| Plan | `users/{uid}` | one live listener |

Reads use the same queries as the mobile app (`isDeleted == false` ordered by `createdAt`; notes by `ownerId` + `isArchived == false`), so existing indexes apply. Verified: the owner's real tasks, notes and milestone load with these queries.

## Problems and what was done

| Problem | Fix |
|---|---|
| Stubbed data layer | `src/data/repos.ts` (+ `model.ts`, `guard.ts`); hooks/services rewired |
| UI-only gating | `src/lib/entitlements.ts` + server re-read in the data layer, tested against the emulator with the production rules |
| Plan read once | `EntitlementContext`: live listener on `users/{uid}` |
| Generic upgrade dialogs | `UpgradeGate` (one reusable component) |
| Phone block overlay, orbs, gradients | New shell, flat surfaces, drawer navigation |
| Dead nav entries / bell | Removed |
| Duplicate headings | One `h1` in the top bar |

## Risks and open items

- Rules cannot tell a web write from a mobile write, so **Free task mutation restrictions on the web are enforced by the web data layer, not by Firestore rules** (details in FIREBASE-SECURITY-AUDIT.md). A Free user can already create and edit tasks in the Android app, so this is a product policy, not a privilege boundary.
- Notes/milestone limits are not enforceable by rules (rules cannot count documents).
- Focus: the owner asked to remove the page gate; only the task Pomodoro is locked for Free (done, see FINAL-IMPLEMENTATION-REPORT.md).
- Task create/edit dialog (`TaskDialog.tsx`, 1,300 lines) is the pre-existing component; it was restyled minimally (button colour) and not rewritten. Recurring *templates* (a separate mobile feature) are not editable on the web; the dialog only sets the task's own `recurrenceType`.
- Group/team/workspace routes remain legacy.
