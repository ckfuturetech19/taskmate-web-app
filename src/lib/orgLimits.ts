/**
 * Free-plan limits of an organization. They mirror functions/src/modules/orgs/orgPlanLimits.ts and the security rules
 * (firestore.rules, storage.rules). Change them in all of those places together. The server enforces every limit;
 * these numbers only shape what the screen says.
 */
export const FREE_SEAT_LIMIT = 5;
export const FREE_INVITE_EMAILS_PER_MONTH = 20;
export const FREE_ATTACHMENT_BYTES = 5 * 1024 * 1024;
export const PRO_ATTACHMENT_BYTES = 10 * 1024 * 1024;

/** The largest task file for a plan: 5 MB on Free, 10 MB on Org Pro. */
export const attachmentLimitBytes = (pro: boolean): number => (pro ? PRO_ATTACHMENT_BYTES : FREE_ATTACHMENT_BYTES);
