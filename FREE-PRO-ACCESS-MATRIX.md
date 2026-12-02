# Free / Pro access matrix (web app)

"Source" is the check that decides it. **Data layer** = `src/data/repos.ts`, which re-reads `users/{uid}.isPro` from the server before every restricted write. **Rules** = `taskmate/firestore.rules`. Every row marked tested is covered by `src/data/repos.emu.test.ts` (emulator, production rules) and/or `docs/e2e-free-pro-tests.js` (browser).

Plan states: **Pro** = `isPro === true`. **Free** = user document exists and `isPro` is not `true`. **Unverified** = user document missing or unreadable (offline, permission error, not loaded yet): reads still work, restricted writes are refused with a "could not verify your plan" message. A Free user is never treated as Pro and vice versa.

| Feature | Free | Pro | Unverified | Enforced by | Tested |
|---|---|---|---|---|---|
| Sign in / out, view dashboard | Yes | Yes | Yes | Auth | Yes |
| View task list, details, descriptions, due dates, subtasks, recurrence label, priority | Yes | Yes | Yes | Rules (owner read) | Yes |
| Search and filter tasks (client-side, no writes) | Yes | Yes | Yes | n/a | Yes |
| Mobile-created tasks visible on web | Yes | Yes | Yes | Same query as mobile | Yes |
| Create task | **No** (gate) | Yes | No | Data layer + UI | Yes |
| Edit task, change date/priority/recurrence | **No** | Yes | No | Data layer + UI | Yes |
| Complete / uncomplete task | **No** | Yes | No | Data layer + UI | Yes |
| Delete task (soft delete) | **No** | Yes | No | Data layer + UI | Yes |
| Add / toggle subtasks | **No** | Yes | No | Data layer + UI | Yes |
| Bulk task operations | Not offered | Not offered | | | |
| View notes | Yes | Yes | Yes | Rules | Yes |
| Create note | **2 total**, 3rd blocked (gate shows "2 of 2") | Unlimited | No | Data layer (server count + post-write check) + UI | Yes, incl. 10 parallel creates |
| Edit / delete own notes | Yes | Yes | Yes | Rules (owner) | Yes |
| View milestones and progress | Yes | Yes | Yes | Rules | Yes |
| Create milestone | **1 total**, 2nd blocked | Unlimited | No | Data layer + UI | Yes, incl. 4 parallel creates |
| Edit / delete own milestones, toggle reminders | Yes | Yes | Yes | Rules (owner) | Yes |
| View groups, members, shared tasks | Yes | Yes | Yes | Rules (member read) | Yes |
| Create / join / leave / delete group | **No** (gate) | Yes | No | Data layer + UI | Yes |
| Create, edit, complete, delete shared tasks | **No** | Yes | No | Data layer + UI (same actions as personal tasks) | Yes |
| Insights (computed from your tasks) | Yes | Yes | Yes | n/a | Yes |
| Focus: Clock and Stopwatch | Yes (no data written) | Yes | Yes | n/a | Yes |
| Focus: **Task Pomodoro** (linked to a task, writes its focus state) | **Locked** (explanation + Pro gate) | Yes | No | UI lock + data layer (`task.update`, server-verified) | Yes |
| Picture-in-Picture mini window (Clock, Stopwatch, Pomodoro) | Yes | Yes | Yes | n/a | Partly (see FINAL-IMPLEMENTATION-REPORT.md) |
| AI features, premium themes, ad-free | Mobile only | Mobile only | | Cloud Functions check `isPro` | n/a |
| Admin panel | Admin claim only | Admin claim only | | Custom claim in rules | n/a |

## Rules

- Counting uses the same definition as the mobile app: notes where `ownerId == uid` and `isArchived == false`; milestones under `users/{uid}/milestones` where `isDeleted == false`. Deleting frees a slot (as on mobile).
- A Pro user who later becomes Free keeps all existing notes, milestones and tasks (visible, deletable, editable notes/milestones), but cannot add beyond the Free limits and gets the read-only task view. Nothing is deleted or hidden.
- Cancelled-with-time-left: RevenueCat keeps `isPro: true` until the `EXPIRATION` event, so access continues to the paid end date. `proEndDate` is shown on the Pro badge.
- If `isPro` is `true` but `proEndDate` is already past (webhook late), the user is still Pro (the webhook is the authority) and the entitlement is flagged `isLapsed` for diagnostics only.
- Plan changes apply live: the UI listens to `users/{uid}`; the data layer re-reads on every restricted write.

## Notes on specific rows

- **Focus** (owner decision applied): the page-level Pro gate was removed. Clock and Stopwatch work for everyone. Only the task-linked Pomodoro is Pro, because starting it writes to the task (`focusTimerIsRunning`, `focusTimerStartTime`, `focusTimerRemainingSeconds`, the same fields the Android app uses), which is a task mutation.
- **Task mutations on the mobile app are unaffected.** Free users keep full task editing in the Android app; the web restriction is a web product policy.
