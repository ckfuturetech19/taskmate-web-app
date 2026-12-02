# Subscription gating: how it works

## Layers

1. **`src/lib/entitlements.ts`** (pure functions, 14 unit tests)
   - `deriveEntitlement(userDoc)` -> `pro | free | unverified`. Only the strict boolean `isPro === true` is Pro (`"true"`, `1`, objects are Free). Missing/unreadable document -> `unverified`.
   - `decide(action, entitlement, usage)` -> allowed or `{reason: 'pro-only' | 'limit-reached' | 'unverified', used, limit}`.
   - `FREE_LIMITS = { notes: 2, milestones: 1 }`, matching the Android app.
   - `EntitlementError` carries the decision so the UI can show the right gate.
2. **`EntitlementContext`**: one `onSnapshot` on `users/{uid}`. UI uses it for badges, disabled/enabled states and pre-checks. Errors -> `unverified` (never guess). Replaces the old one-time `user.isPro` copy; `PremiumContext` now derives from it, so existing `usePremium()` callers still work.
3. **Data layer (`src/data/repos.ts` + `guard.ts`)**: authoritative on the web.
   - `requireAllowed()` reads `users/{uid}` with `getDocFromServer` (bypasses the cache), so edited local state, `localStorage` or React devtools cannot grant access. Failure -> unverified -> refused.
   - Notes and milestones: per-user lock (serialises parallel calls in a tab), fresh server-side `count()`, write, then recount; if two devices raced past the limit the just-created document is removed and the call is refused (compensating check).
   - Writes use a 4 s acknowledgement grace so slow/offline networks do not freeze the UI; permission errors still propagate.
4. **Firestore rules**: ownership and privileged-field protection (see FIREBASE-SECURITY-AUDIT.md).

## Upgrade gate (`components/premium/UpgradeGate.tsx`)

One reusable component + provider (`useUpgradeGate()`): `openGate(request)`, `gateFor(action, decision)`, `handleError(err)`.

| Request | Copy | Usage meter |
|---|---|---|
| `task` (create/edit/complete/delete/subtask) | "Creating tasks on the web is part of Pro" + reassurance that tasks stay visible and can be managed in the Android app | no |
| `note-limit` | "You have used both Free notes" | "2 of 2 notes used" |
| `milestone-limit` | "You have used your Free milestone" | "1 of 1 milestone used" |
| `unverified` | "We couldn't confirm your plan", no upsell | no |
| `feature` | feature name + description (Focus, header badge) | no |

Behaviour: Radix dialog (focus trap, Escape, labelled title/description), bottom-anchored on phones, `role="progressbar"` for usage. Actions: **Not now**, **Explore Pro** (`/#pricing`), **Get Pro on Android** (Google Play listing, new tab). It opens only after an attempt, never on page load; the Tasks page shows one dismissible inline note per session.

## The purchase flow

There is **no checkout on the web**. Pro is bought in the Android app through Google Play / RevenueCat; the RevenueCat webhook then sets `isPro`. The gate therefore links to the Play listing and the public pricing section, and says so. No success state is faked: the UI changes only when `users/{uid}.isPro` changes (the Pro badge, enabled controls and removal of Free limits all follow the live listener).

**Not verified:** an end-to-end purchase (needs a Google Play test purchase and a live RevenueCat webhook). The webhook code was read; the web reaction to `isPro` flipping was verified by changing the field in the emulator.

## Adding a new gated feature

1. Add an action to `RestrictedAction` and a branch in `decide()`.
2. Call `requireAllowed(ctx, action)` in the repository function.
3. In the UI use `can(action)`; on refusal call `gateFor(action, decision)`; wrap writes with `handleError(err)`.
4. Add a case to `entitlements.test.ts` and `repos.emu.test.ts`.
