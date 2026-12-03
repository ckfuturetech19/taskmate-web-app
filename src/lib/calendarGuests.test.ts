import { describe, expect, it } from 'vitest';
import {
  eventFromDoc,
  eventToDoc,
  guestEmailKeys,
  guestEmailProblem,
  guestFromRow,
  guestListProblem,
  guestRowData,
  planGuestChanges,
  type EventInput,
  type Guest,
} from './calendarEvents';

const guest = (email: string, extra: Partial<Guest> = {}): Guest => ({ id: email, name: email.split('@')[0], email, optional: false, response: 'waiting', ...extra });

const base: EventInput = {
  calendarId: 'primary',
  title: 'Review',
  description: '',
  location: '',
  videoLink: '',
  allDay: false,
  timeZone: 'UTC',
  endTimeZone: 'UTC',
  startDate: '2027-01-05',
  endDate: '2027-01-05',
  startMinutes: 540,
  endMinutes: 600,
  recurrence: null,
  color: null,
  busy: 'busy',
  visibility: 'default',
  reminders: [],
  guests: [guest('Ana@Example.com'), guest('bo@example.com')],
  guestPermissions: { modify: false, invite: true, seeList: true },
};

describe('the event document holds no guest list', () => {
  it('writes no guest fields, so a guest who can read the event cannot read who else is invited', () => {
    const doc = eventToDoc(base);
    expect(doc).not.toHaveProperty('guests');
    expect(doc).not.toHaveProperty('guestEmails');
    expect(doc).not.toHaveProperty('rsvps');
    expect(doc.guestPermissions).toEqual(base.guestPermissions);
  });

  it('ignores legacy guest fields on read, and reports the list as not loaded', () => {
    const ev = eventFromDoc('e1', {
      ...eventToDoc(base),
      guests: [{ email: 'x@example.com' }],
      guestEmails: ['x@example.com'],
      rsvps: { 'x@example.com': 'yes' },
      version: 1,
    });
    expect(ev.guests).toEqual([]);
    expect(ev.guestsLoaded).toBe(false);
    expect(ev).not.toHaveProperty('rsvps');
  });
});

describe('guest addresses', () => {
  it('keys are lower-cased and de-duplicated', () => {
    expect(guestEmailKeys([guest('Ana@Example.com'), guest(' ana@example.com '), guest('bo@example.com')])).toEqual(['ana@example.com', 'bo@example.com']);
  });

  it('accepts ordinary addresses and refuses the rest, including a slash (it would break the document path)', () => {
    expect(guestEmailProblem('ana@example.com')).toBeNull();
    expect(guestEmailProblem(' Ana@Example.com ')).toBeNull();
    expect(guestEmailProblem('ana.example.com')).not.toBeNull();
    expect(guestEmailProblem('a/b@example.com')).not.toBeNull();
    expect(guestEmailProblem('')).not.toBeNull();
  });

  it('a list is valid only when every address is', () => {
    expect(guestListProblem([guest('ana@example.com')])).toBeNull();
    expect(guestListProblem([guest('ana@example.com'), guest('nope')])).not.toBeNull();
  });
});

describe('guest rows', () => {
  it('reads a row with its reply, and treats an unknown reply as waiting', () => {
    expect(guestFromRow('ana@example.com', { id: 'k1', email: 'Ana@Example.com', name: 'Ana', optional: true, response: 'yes' })).toEqual({
      id: 'k1',
      email: 'Ana@Example.com',
      name: 'Ana',
      optional: true,
      response: 'yes',
    });
    expect(guestFromRow('bo@example.com', { response: 'definitely' }).response).toBe('waiting');
  });

  it('a new row starts as waiting; an update never carries a reply', () => {
    const created = guestRowData(guest('bo@example.com'), '2027-01-01T00:00:00.000Z', true);
    expect(created.response).toBe('waiting');
    expect(created.addedAt).toBe('2027-01-01T00:00:00.000Z');
    const updated = guestRowData(guest('bo@example.com', { name: 'Bo' }), '2027-01-02T00:00:00.000Z', false);
    expect(updated).not.toHaveProperty('response');
    expect(updated).not.toHaveProperty('addedAt');
    expect(updated.name).toBe('Bo');
  });
});

describe('planning a guest-list save', () => {
  const prior = [guest('ana@example.com'), guest('bo@example.com')];

  it('writes nothing when the list is unchanged', () => {
    expect(planGuestChanges(prior, prior)).toEqual({ upserts: [], removals: [] });
  });

  it('adds new guests and removes dropped ones', () => {
    const plan = planGuestChanges([guest('ana@example.com'), guest('cy@example.com')], prior);
    expect(plan.upserts.map((u) => [u.key, u.isNew])).toEqual([['cy@example.com', true]]);
    expect(plan.removals).toEqual(['bo@example.com']);
  });

  it('updates a changed name or optional flag as an existing row', () => {
    const plan = planGuestChanges([guest('ana@example.com', { name: 'Ana R', optional: true })], prior);
    expect(plan.upserts.map((u) => [u.key, u.isNew])).toEqual([['ana@example.com', false]]);
    expect(plan.removals).toEqual(['bo@example.com']);
  });

  it('matches guests by lower-cased address and writes each address once', () => {
    expect(planGuestChanges([guest('ANA@example.com')], [guest('ana@example.com')]).removals).toEqual([]);
    const twice = planGuestChanges([guest('cy@example.com'), guest('CY@example.com')], []);
    expect(twice.upserts).toHaveLength(1);
  });
});
