# Authentication audit (Phase 3 re-verification)

The sign-in UI was redesigned in Phase 2 (see WEBSITE-IMPLEMENTATION.md). Phase 3 re-traced the code paths and added subscription restoration. Tests ran against the **Firebase Auth emulator** with throwaway accounts (`free@taskmate.test`, `pro@taskmate.test`, password in `scripts/seed-emulator.mjs`, emulator only). The owner's real credentials were never typed by Claude.

## Code paths (`contexts/AuthContext.tsx`, `pages/Auth.tsx`)

| Flow | Implementation | Verified |
|---|---|---|
| Login | `signInWithEmailAndPassword`; errors through `formatFirebaseError`, mapped to actionable messages by `explain()` | Emulator, 38 Phase-2 tests + Phase 3 logins |
| Registration | `createUserWithEmailAndPassword`, display name, then `setDoc(users/{uid}, {isPro:false, isAdmin:false, ...})` (rules reject `isPro:true`) | Emulator (Auth); Firestore doc creation covered by rules tests |
| Google sign-in | `signInWithPopup`; creates the user document if missing | Emulator popup only. **Real Google OAuth not verified** |
| Forgot password | `sendPasswordResetEmail(auth, email.trim())`, client email validation, sent view with 30 s resend cooldown | Emulator generates the reset code. **Real email delivery not verified** |
| Reset link | Handled by Firebase's hosted action page (no custom `ActionCodeSettings`, no in-app `/reset-password` route). Expired / invalid / used links are reported by that hosted page | Emulator: code applied, old password rejected, new one works. Hosted-page wording not verified |
| Email verification | **Does not exist** in the app (no `sendEmailVerification`, no gate) | n/a |
| Logout | Push-token cleanup capped at 3 s, then `signOut`; session hint cleared; protected routes re-lock | Emulator |
| Session persistence | Firebase default (IndexedDB); reload keeps the session | Emulator |
| Protected routes | `ProtectedRoute` redirects to `/auth` with `state.from`; returns after sign-in | Emulator |
| Subscription restoration after login | `EntitlementProvider` subscribes to `users/{uid}`; badge, gates and limits follow immediately; works after reload and sign-in on another browser | Phase 3 browser tests (Free and Pro) |

## Findings

1. **No email-verification step**, so anyone can register with an email they do not own. Product decision; adding it changes the sign-up journey.
2. **Reset emails use Firebase's default hosted page.** To keep users in TaskMate, add a custom action URL in the Firebase console and an in-app handler (`verifyPasswordResetCode`, `confirmPasswordReset`). Not done: it changes production Firebase configuration.
3. Production domain must be in Firebase Auth **Authorized domains** for popup sign-in and reset links.
4. The `AuthContext` user object still carries `isPro` copied at sign-in; nothing authoritative reads it any more (the entitlement listener does). Safe to remove later.
5. Sign-in on production requires the owner's real account; verifying real reset emails and real Google OAuth needs them (see "Not verified").

## Not verified (needs credentials or external services)

Real Google OAuth consent, real password-reset email delivery and the hosted reset page, email deliverability, Firestore profile creation on the production project, production authorized-domain setting.
