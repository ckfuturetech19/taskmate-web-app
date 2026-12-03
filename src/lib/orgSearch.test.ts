import { describe, expect, it } from 'vitest';
import { buildSearchEntries, searchEntries, searchTerms, type SearchEntry } from './orgSearch';

const entry = (over: Partial<SearchEntry>): SearchEntry => ({ kind: 'project', id: 'x', title: 'X', detail: '', href: '/x', ...over });

describe('search terms', () => {
  it('are lower case, without accents, one per word', () => {
    expect(searchTerms('  Café   PLAN ')).toEqual(['cafe', 'plan']);
    expect(searchTerms('   ')).toEqual([]);
  });
});

describe('searching entries', () => {
  const entries = [
    entry({ id: 'a', title: 'Launch plan', detail: 'Ops' }),
    entry({ id: 'b', title: 'Plan the launch', detail: 'Marketing' }),
    entry({ id: 'c', title: 'Budget review', detail: 'Launch team' }),
  ];

  it('returns nothing for an empty query', () => {
    expect(searchEntries(entries, '   ')).toEqual([]);
  });

  it('needs every word, in the title or the detail', () => {
    expect(searchEntries(entries, 'launch ops').map((e) => e.id)).toEqual(['a']);
    expect(searchEntries(entries, 'launch').map((e) => e.id)).toEqual(['a', 'b', 'c']);
  });

  it('puts titles that start with the first word first', () => {
    expect(searchEntries(entries, 'plan').map((e) => e.id)).toEqual(['b', 'a']);
  });

  it('orders ties by kind, pages first, then by title', () => {
    const tie = [entry({ id: 't', kind: 'task', title: 'Notes' }), entry({ id: 'p', kind: 'page', title: 'Notes', href: '/n' })];
    expect(searchEntries(tie, 'notes').map((e) => e.id)).toEqual(['p', 't']);
  });

  it('stops at the limit', () => {
    const many = Array.from({ length: 20 }, (_, i) => entry({ id: String(i), title: `Item ${i}` }));
    expect(searchEntries(many, 'item', 5)).toHaveLength(5);
  });
});

describe('the entries an organization offers', () => {
  it('link projects, tasks (to the task on its project), teams and people, and name what they sit in', () => {
    const entries = buildSearchEntries({
      orgId: 'o1',
      pages: [{ label: 'Leave', href: '/orgs/o1/leave' }],
      projects: [{ id: 'p1', name: 'Launch', status: 'on_hold' }],
      tasks: [{ id: 't1', projectId: 'p1', title: 'Write notes', status: 'in_progress' }],
      teams: [{ id: 'tm1', name: 'Design', description: '' }],
      people: [{ uid: 'u1', name: 'Mei', role: 'member' }],
    });
    const byKey = Object.fromEntries(entries.map((e) => [`${e.kind}:${e.id}`, e]));
    expect(byKey['page:/orgs/o1/leave']?.href).toBe('/orgs/o1/leave');
    expect(byKey['project:p1']).toMatchObject({ href: '/orgs/o1/projects/p1', detail: 'on hold' });
    expect(byKey['task:t1']).toMatchObject({ href: '/orgs/o1/projects/p1?task=t1', detail: 'Launch · in progress' });
    expect(byKey['team:tm1']?.href).toBe('/orgs/o1/teams/tm1');
    expect(byKey['person:u1']).toMatchObject({ href: '/orgs/o1/people', detail: 'member' });
  });
});
