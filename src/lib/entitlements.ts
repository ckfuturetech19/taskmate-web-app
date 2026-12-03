/**
 * Entitlements: the single place that decides what a user may do on the web.
 *
 * Source of truth: `users/{uid}.isPro` in Firestore. That field is written ONLY by the
 * RevenueCat webhook Cloud Function (Firestore rules reject client writes to isPro,
 * proStartDate, proEndDate, proPlanType, ...). The Flutter app trusts the same field.
 *
 * Nothing in here reads local/session storage or React state that a user can edit:
 * callers must pass the user document they read from Firestore.
 */

export const FREE_LIMITS = {
  /** Notes a Free user may have (mobile app enforces the same limit client-side). */
  notes: 2,
  /** Milestones a Free user may have (mobile app enforces the same limit client-side). */
  milestones: 1,
} as const;

export type Tier = 'pro' | 'free' | 'unverified';

export interface UserSubscriptionDoc {
  isPro?: unknown;
  proStartDate?: unknown;
  proEndDate?: unknown;
  proPlanType?: unknown;
  proStore?: unknown;
}

export interface Entitlement {
  /** 'unverified' = the user document has not been (or could not be) read. */
  tier: Tier;
  isPro: boolean;
  /** True while we cannot tell whether the user is Free or Pro. */
  isUnverified: boolean;
  planType: string | null;
  startedAt: Date | null;
  /** When paid access ends. null for lifetime / unknown. */
  endsAt: Date | null;
  /** isPro is true but proEndDate is in the past: the expiry webhook is late. Informational only. */
  isLapsed: boolean;
  /** isPro is true and an end date is set in the future (cancelled-with-time-left or renewing). */
  isTimeLimited: boolean;
}

/**
 * What a user may do. Basic task and team actions are open to Free on the web; the paid
 * fields below are the only things Pro adds there (they are shown locked to Free users).
 */
export type RestrictedAction =
  | 'task.create'
  | 'task.update'
  | 'task.complete'
  | 'task.delete'
  | 'task.subtask'
  | 'group.manage'
  /** Setting a deadline on a task (Pro). */
  | 'task.deadline'
  /** Extra reminders beyond the one reminder every task has (Pro). UI lock only: the web stores no extra reminders. */
  | 'task.extraReminder'
  /** Location reminders (Pro). UI lock only: the web has no location reminders. */
  | 'task.location'
  | 'note.create'
  | 'milestone.create';

/** Usage counts the limit checks need. */
export interface Usage {
  notes?: number;
  milestones?: number;
}

/**
 * Result of a permission check. (A flat shape rather than a discriminated union:
 * this project builds with strictNullChecks off, where union narrowing on `allowed` does not work.)
 */
export interface Decision {
  allowed: boolean;
  reason?: 'pro-only' | 'limit-reached' | 'unverified';
  feature?: RestrictedAction;
  used?: number;
  limit?: number;
}

export type DeniedDecision = Decision & { allowed: false; reason: 'pro-only' | 'limit-reached' | 'unverified'; feature: RestrictedAction };

function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  // Firestore Timestamp (has toDate) without importing firebase here
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: unknown }).toDate === 'function') {
    try {
      const d = (value as { toDate: () => Date }).toDate();
      return Number.isNaN(d.getTime()) ? null : d;
    } catch {
      return null;
    }
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export const UNVERIFIED: Entitlement = {
  tier: 'unverified',
  isPro: false,
  isUnverified: true,
  planType: null,
  startedAt: null,
  endsAt: null,
  isLapsed: false,
  isTimeLimited: false,
};

/**
 * Derive the entitlement from the Firestore user document.
 * - `null`/`undefined` doc  => unverified (never silently Free, never Pro)
 * - `isPro === true`        => Pro. Only the strict boolean counts ("true" strings, 1, etc. do not).
 * - anything else           => Free
 */
export function deriveEntitlement(doc: UserSubscriptionDoc | null | undefined, now: Date = new Date()): Entitlement {
  if (!doc || typeof doc !== 'object') return UNVERIFIED;
  const isPro = doc.isPro === true;
  const endsAt = toDate(doc.proEndDate);
  const startedAt = toDate(doc.proStartDate);
  const lapsed = isPro && endsAt !== null && endsAt.getTime() < now.getTime();
  return {
    tier: isPro ? 'pro' : 'free',
    isPro,
    isUnverified: false,
    planType: typeof doc.proPlanType === 'string' ? doc.proPlanType : null,
    startedAt,
    endsAt,
    isLapsed: lapsed,
    isTimeLimited: isPro && endsAt !== null && !lapsed,
  };
}

/**
 * Decide whether `action` is allowed. Pure function: easy to test, used by UI and data layer.
 * Pro => everything allowed. Unverified => nothing that writes is allowed.
 */
export function decide(action: RestrictedAction, ent: Entitlement, usage: Usage = {}): Decision {
  if (ent.isUnverified) return { allowed: false, reason: 'unverified', feature: action };
  if (ent.isPro) return { allowed: true };

  switch (action) {
    case 'note.create': {
      const used = usage.notes ?? 0;
      return used < FREE_LIMITS.notes
        ? { allowed: true }
        : { allowed: false, reason: 'limit-reached', feature: action, used, limit: FREE_LIMITS.notes };
    }
    case 'milestone.create': {
      const used = usage.milestones ?? 0;
      return used < FREE_LIMITS.milestones
        ? { allowed: true }
        : { allowed: false, reason: 'limit-reached', feature: action, used, limit: FREE_LIMITS.milestones };
    }
    case 'task.create':
    case 'task.update':
    case 'task.complete':
    case 'task.delete':
    case 'task.subtask':
    case 'group.manage':
      // Free users can create, edit, complete and delete tasks and teams on the web.
      return { allowed: true };
    default:
      // Paid fields (deadline, extra reminders, location) and anything not listed above fail closed.
      return { allowed: false, reason: 'pro-only', feature: action };
  }
}

/** Error thrown by the data layer when an action is refused. UI turns it into an upgrade gate. */
export class EntitlementError extends Error {
  readonly decision: DeniedDecision;
  constructor(decision: Decision) {
    super(
      decision.reason === 'unverified'
        ? 'Your subscription could not be verified. Check your connection and try again.'
        : decision.reason === 'limit-reached'
          ? `Free limit reached (${decision.used} of ${decision.limit}).`
          : 'This action is part of TaskMate Pro.',
    );
    this.name = 'EntitlementError';
    this.decision = decision as DeniedDecision;
  }
}
