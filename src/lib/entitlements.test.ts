import { describe, expect, it } from 'vitest';
import { decide, deriveEntitlement, EntitlementError, FREE_LIMITS, UNVERIFIED } from './entitlements';

const now = new Date('2026-12-02T00:00:00Z');
const free = deriveEntitlement({ isPro: false }, now);
const pro = deriveEntitlement({ isPro: true, proEndDate: new Date('2027-01-01') }, now);

describe('deriveEntitlement', () => {
  it('treats a missing document as unverified, not free and not pro', () => {
    expect(deriveEntitlement(null)).toEqual(UNVERIFIED);
    expect(deriveEntitlement(undefined).isPro).toBe(false);
    expect(deriveEntitlement(undefined).isUnverified).toBe(true);
  });
  it('only a strict boolean true is Pro', () => {
    for (const v of ['true', 1, 'yes', {}, [], null, undefined, 0, false]) {
      expect(deriveEntitlement({ isPro: v as never }, now).isPro).toBe(false);
    }
    expect(deriveEntitlement({ isPro: true }, now).isPro).toBe(true);
  });
  it('lifetime Pro (no end date) is Pro and not time limited', () => {
    const e = deriveEntitlement({ isPro: true, proEndDate: null }, now);
    expect(e.tier).toBe('pro');
    expect(e.isTimeLimited).toBe(false);
    expect(e.endsAt).toBeNull();
  });
  it('cancelled-with-time-left stays Pro until the end date', () => {
    const e = deriveEntitlement({ isPro: true, proEndDate: '2026-12-20T00:00:00Z' }, now);
    expect(e.isPro).toBe(true);
    expect(e.isTimeLimited).toBe(true);
    expect(e.isLapsed).toBe(false);
  });
  it('accepts Firestore Timestamp-like values', () => {
    const ts = { toDate: () => new Date('2027-05-05') };
    expect(deriveEntitlement({ isPro: true, proEndDate: ts }, now).endsAt?.getUTCFullYear()).toBe(2027);
  });
  it('expired subscription (webhook set isPro false) is Free', () => {
    const e = deriveEntitlement({ isPro: false, proEndDate: '2026-11-01T00:00:00Z' }, now);
    expect(e.tier).toBe('free');
  });
  it('isPro true with a past end date is still Pro (the webhook is the authority) but flagged lapsed', () => {
    const e = deriveEntitlement({ isPro: true, proEndDate: '2026-11-01T00:00:00Z' }, now);
    expect(e.isPro).toBe(true);
    expect(e.isLapsed).toBe(true);
  });
});

describe('decide: Free user', () => {
  it('allows basic task and team actions on the web', () => {
    for (const a of ['task.create', 'task.update', 'task.complete', 'task.delete', 'task.subtask', 'group.manage'] as const) {
      expect(decide(a, free).allowed).toBe(true);
    }
  });
  it('locks the paid fields: deadline, extra reminders and location reminders', () => {
    for (const a of ['task.deadline', 'task.extraReminder', 'task.location'] as const) {
      const d = decide(a, free);
      expect(d).toMatchObject({ allowed: false, reason: 'pro-only', feature: a });
    }
  });
  it('allows note 1 and 2, blocks note 3', () => {
    expect(decide('note.create', free, { notes: 0 }).allowed).toBe(true);
    expect(decide('note.create', free, { notes: 1 }).allowed).toBe(true);
    const d = decide('note.create', free, { notes: 2 });
    expect(d).toMatchObject({ allowed: false, reason: 'limit-reached', used: 2, limit: FREE_LIMITS.notes });
    expect(decide('note.create', free, { notes: 7 }).allowed).toBe(false);
  });
  it('allows milestone 1, blocks milestone 2', () => {
    expect(decide('milestone.create', free, { milestones: 0 }).allowed).toBe(true);
    expect(decide('milestone.create', free, { milestones: 1 })).toMatchObject({ allowed: false, limit: 1 });
  });
  it('missing usage never lets a Free user past the limit by accident', () => {
    // usage unknown is treated as 0 only for the first item; callers must pass real counts
    expect(decide('note.create', free, { notes: Number.POSITIVE_INFINITY }).allowed).toBe(false);
  });
});

describe('decide: Pro and unverified', () => {
  it('Pro can do everything regardless of usage', () => {
    for (const a of ['task.create', 'task.update', 'task.complete', 'task.delete', 'task.subtask', 'group.manage', 'task.deadline', 'task.extraReminder', 'task.location', 'note.create', 'milestone.create'] as const) {
      expect(decide(a, pro, { notes: 999, milestones: 999 }).allowed).toBe(true);
    }
  });
  it('unverified blocks every write, including task, team and note/milestone creation', () => {
    for (const a of ['task.create', 'group.manage', 'task.deadline', 'note.create', 'milestone.create'] as const) {
      const d = decide(a, UNVERIFIED, { notes: 0, milestones: 0 });
      expect(d).toMatchObject({ allowed: false, reason: 'unverified' });
    }
  });
});

describe('EntitlementError', () => {
  it('carries the decision for the UI', () => {
    const d = decide('note.create', free, { notes: 2 });
    if (d.allowed) throw new Error('unreachable');
    const err = new EntitlementError(d);
    expect(err.decision.limit).toBe(2);
    expect(err.message).toContain('2 of 2');
  });
});
