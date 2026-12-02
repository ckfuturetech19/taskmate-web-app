# Firebase security audit (Phase 3)

Files reviewed: `taskmate/firestore.rules` (378 lines), `taskmate/firestore.indexes.json`, Cloud Functions `middleware/auth.ts`, `modules/revenuecat/webhook.ts`, `modules/ai/aiOperations.ts`, and the web/Flutter datasources. **No rules, indexes or functions were changed or deployed in Phase 3.**

## Method

Rules were tested with `@firebase/rules-unit-testing` against the **Firestore emulator running the production `firestore.rules`** (emulator v1.19.8 on Java 17). Run: start the emulator (see `scripts/emu-test.mjs`), then `npm run test:emu`.

## Verified (15 emulator tests, all passing)

| Claim | Result |
|---|---|
| A client cannot set or change `isPro`, `proEndDate`, ... on its own user document | Rejected (update and create) |
| A client cannot create an account document with `isPro: true` | Rejected |
| Manipulating local state (`localStorage`, console imports) does not grant Pro: the data layer reads the server document | Refused with `EntitlementError` |
| User A cannot read, update or create under user B's `users/{B}/tasks`, nor read B's user document | Rejected |
| A user cannot create a note owned by someone else (`ownerId != uid`) | Rejected; own note allowed |
| Signed-out requests | Rejected |
| Free: task create / update / complete / delete / subtasks | Refused by the data layer, mobile task untouched |
| Free: 3rd note, 2nd milestone; 10 parallel note creates; 4 parallel milestone creates | Exactly 2 notes / 1 milestone exist |
| Unverified (no user document) | All restricted writes refused |
| Pro: full task lifecycle, unlimited notes/milestones | Allowed |

## Architectural gaps (documented, not papered over)

1. **Rules cannot distinguish web from mobile.** Both use the same signed-in user and write the same documents. Free users are allowed by product design to create/edit tasks in the Android app, so Firestore must keep allowing owner writes to `users/{uid}/tasks`. Therefore a Free user who deliberately bypasses the web app (SDK from a console with their own token, or the REST API) **can still write their own tasks**. This grants nothing beyond what the Android app already gives them. The web restriction is a product policy enforced in the web data layer (server-verified entitlement) and UI. Closing it for real would need one of: (a) route web writes through a callable Cloud Function that checks `isPro`, plus App Check enforcement so only the web/mobile apps can write directly; (b) a platform claim set at sign-in. Both change the mobile write path and need a product decision.
2. **Rules cannot count documents.** The 2-note and 1-milestone limits are enforced by the web data layer (server `count()` + post-write verification) and, as today, client-side on mobile. Two devices racing can briefly exceed the limit; the web compensates by removing its newest document, but a direct SDK write can exceed it. A hard guarantee needs a counter maintained by a Cloud Function trigger plus a rule that reads it, or a callable for creation. Not implemented, because it would break the mobile app's direct writes.
3. **Notes are readable by participants and admins** (`notes/{id}` rules), and note creation only checks `ownerId == auth.uid` (no limit). Unchanged.
4. **Two cross-user helper rules use `get()`** (`isNoteOwner`, `isGroupOwner`): a read per evaluation; fine at this scale.
5. **`/{path=**}/tasks/{docId}` collection-group read is admin-only**: correct, no change.
6. `categories`, `app_updates`, `system_configs` are world-readable (`allow read: if true`). Intentional for config; make sure no secrets are stored there.
7. `admins/{id}` is readable by any signed-in user (`allow read: if isAuthenticated()`). Probably unintended; consider restricting. Not changed.

## Web push token

`users/{uid}.webFcmToken` (and `webFcmTokenUpdatedAt`) is written by the owner from the web app. It is not a protected field, so Free and Pro users can both write it; it cannot be used to change `isPro` (tested). Cloud Functions read it as `user.fcmToken || user.webFcmToken`.

## Other checks

- No Firebase Admin credentials or service-account files are referenced by the web app. The web uses only the public web config from `VITE_*` variables (already public by design).
- Emulator mode (`VITE_USE_AUTH_EMULATOR=true`) is off in production builds unless that variable is set; it uses a fake project id.
- Soft deletes (`isDeleted`) are used for tasks and milestones, as on mobile, so Cloud Functions and the phone see deletions.
- Hard delete is used for notes (as on mobile).

## Pending production actions

None required for the web changes. Recommended, needing an owner decision: gap 1 and gap 2 above; restricting `admins` reads.
