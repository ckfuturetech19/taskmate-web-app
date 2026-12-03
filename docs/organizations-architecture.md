# Organizations: architecture

This describes the organization features of the web app as built in Phase 2: where each part lives, how data flows, what the rules enforce, and what is still a known limit. The security rules are in `taskmate/firestore.rules` and `taskmate/storage.rules`; the web code is in `taskmate-web-app/src`.

## Layers

Each feature follows the same path, so a change in one place is easy to find:

1. **Rules**: `taskmate/firestore.rules` and `taskmate/storage.rules`. They decide who may read and write, and check the shape and limits of every write. The client's own checks are for usability only.
2. **Data layer**: `src/data/orgs*.ts`. Firestore reads and writes, transactions and batches. No React here. Most data files have an `*.emu.test.ts` that runs their calls against the emulator with the production rules.
3. **Hooks**: `src/hooks/useOrgs.ts` and `src/hooks/useProjectProgress.ts`. Live subscriptions through `useLive`. A subscription is rebuilt from its `key`, which lists everything it depends on.
4. **Pure logic**: `src/lib/org*.ts`, each with a `*.test.ts`. Date keys, minute arithmetic, leave rules, budgets, search. No Firebase imports.
5. **Pages**: `src/components/orgs/*.tsx`. `OrgShell.tsx` loads the organization and the signed-in person's role, builds the context (`orgContext.ts`), shows the tabs their role may open, and routes to the pages.

Role checks are repeated at each layer on purpose. A page hides a tab the person cannot use; the rules refuse the write even if the page is bypassed.

## Firestore layout

Under `organizations/{orgId}`:

| Path | What it holds | Who writes |
| --- | --- | --- |
| `members/{uid}` | Role: owner, admin, manager, member or guest | Owners and admins (rules check the role change) |
| `invites`, join codes | Invitations and join codes | Owners and admins |
| `departments`, `teams` | Department tree (`parentId`) and teams | Owners and admins |
| `designations`, `branches`, `counters`, `employeeCodes` | HR reference data and code allocation (`EMP-0001` style) | Owners and admins |
| `employees/{uid}` (+ `documents/{docId}`) | Employee record: department, reporting manager, status, documents | Owners and admins; a person reads their own |
| `leaveTypes`, `leaveBalances`, `leaveRequests`, `leaveAbsences` | Leave policy, balances (`${year}_${typeId}_${uid}`), requests, approved absences | Requests by the person; decisions by approvers |
| `attendance/{uid}_{YYYY-MM-DD}` | One clock-in and one clock-out per person per day | The person, for their own record only |
| `allocations/{projectId}_{uid}_{weekStart}` | Minutes planned for one person on one project in one week | Project managers |
| `projects/{projectId}` | Project fields, including `budgetMinutes` (optional) | Project managers |
| `projects/{p}/milestones`, `sections`, `tasks/{t}` (+ `subtasks`, `comments`, `attachments`, `timeEntries`) | The work | Staff, and assignees for their own tasks |
| `activity/{id}` | The activity feed | Recorded as people change projects, tasks and membership |

Outside an organization: `org_invites` (invitations by code) and `users/{uid}` (the personal app).

## Feature notes

**Onboarding and plan.** A person without a `user_profiles/{uid}` document with `onboardingDone` is sent through onboarding. A missing `users/{uid}` document shows "Plan unverified" in the header.

**Storage attachments.** Task files live in Storage. The Storage rules read Firestore (`firestore.exists` and `firestore.get`) to check that the person is a member who can see the task. Employee documents use the same checks, and the rules refuse to replace a file that is already in place (tested in `orgsHrStorage.emu.test.ts`).

**Notifications and invitations.** The notification bell and invitation alerts read the signed-in person's notifications; invitations are created by owners and admins.

**Recurring tasks.** A task may carry a `repeat` rule. Finishing it creates the next occurrence once; `nextOccurrenceId` makes a second attempt a no-op.

**Employees and documents.** Employee records have one record per member, a code handed out once and never changed, and documents in Storage with the same checks as task files.

**Leave.** A request reserves its days as `pending` in the same transaction that checks the balance. Approving moves them to `used` and writes the absence; rejecting or withdrawing releases them. Absences are written only on approval, so the team calendar shows approved leave only. The approver is an owner or admin, or the person's reporting manager (read from the employee record).

**Attendance.** The record id is `{uid}_{YYYY-MM-DD}`. Clock-in and clock-out times are the server's (`request.time`); a clock-out can be written once, and nothing else on an open record can change. Owners, admins and the person's reporting manager read the record. Only owners and admins delete one, to correct it. Guests cannot clock in; neither can someone who is no longer a member, even with a leftover employee record.

**Planning and budgets.** `allocations` hold one value per person, project and week; setting zero removes the record. Project managers write them; the person, the project's managers, owners and admins read them. A budget is `budgetMinutes` on the project (blank means none). "Logged" is the sum of the tasks' `actualMinutes` on that project.

**Timesheet.** Shows clocked time (from attendance) and planned time (from allocations) side by side. The two are not reconciled, because time entries are stored under each task without the organization id, so they cannot be read for a whole organization or a whole week.

**Plan page.** Lists the projects the signed-in person may manage (managers, owners and admins manage all; a member manages the projects they own or manage). Owners and admins also see a table of every project for the week.

**Dashboard.** The overview shows project and task figures, plus a "this week" row: clocked time this week, people out today, projects over budget, and leave waiting for approval (approvers only). Over-budget counts come from the per-project task listeners that already drive the progress bars.

**Search.** The search box in the organization header searches what the person can already read: pages their role opens, projects they can see, tasks in those projects (loaded when they start typing), teams and people. It does not query the server for anything new, and it matches every word typed, in the title or the detail.

**My Work.** Lists the tasks assigned to you, or created by you, across every organization you belong to. Tasks from organizations you have left are filtered out even if a stale assignment remains.

## Limits the rules do not enforce

These are known and accepted for now. They are listed so a reviewer can weigh them:

1. **Attendance date labels.** The rules cannot check that the `date` in the record id matches the server's day. A person could clock in under a different date label on their own record. The record is still theirs and still stamped with the server time.
2. **Allocation weeks.** The rules do not check that `weekStart` is a Monday. The app writes only Mondays.
3. **Leave balances.** Owners and admins can change a person's balance directly. Approvals do not lock it.
4. **Manager queues.** A manager's leave queue is read in chunks of 30 people (the Firestore `in` limit), so a manager with more than 30 reports sees the queue in several listeners.
5. **Missing documents.** Some rules read `resource.data` of a document that does not exist. A refused read then reports an evaluation error, not "does not exist". The client treats these as refusals.
6. **Time entries.** `timeEntries` have no organization id and there is no collection-group rule, so organization-wide time reports cannot be enforced yet.
7. **Search is client-side.** It searches only what the page loads. For large organizations this will need a server-side index.

## Tests

- Unit: `npm test` (the `src/lib` tests, including `orgAttendance`, `orgPlan`, `orgLeave`, `orgSearch`).
- Rules and data, against the emulator: `npm run test:emu` (main suites) and `npm run test:emu:hr-storage` (employee-file Storage). See [emulators.md](emulators.md) for the setup.
- Browser: each feature was checked by hand in the browser against the local emulator, as a local test owner.
