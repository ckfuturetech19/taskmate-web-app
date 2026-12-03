import { describe, expect, it } from 'vitest';
import { assignedNotice, clipText, completedNotice, newlyAssigned, NOTIFICATION_BODY_MAX, NOTIFICATION_TITLE_MAX, taskLink, unreadCount } from './notifications';

describe('who is told about an assignment', () => {
  it('tells only people newly added, never the person who made the change', () => {
    expect(newlyAssigned(['a'], ['a', 'b', 'c'], 'c')).toEqual(['b']);
    expect(newlyAssigned([], ['a', 'b'], 'a')).toEqual(['b']);
  });

  it('tells nobody when assignees are only removed or unchanged', () => {
    expect(newlyAssigned(['a', 'b'], ['a'], 'z')).toEqual([]);
    expect(newlyAssigned(['a'], ['a'], 'z')).toEqual([]);
  });

  it('ignores repeats and blank ids', () => {
    expect(newlyAssigned([], ['b', 'b', '', 'c'], 'z')).toEqual(['b', 'c']);
  });
});

describe('notification text and links', () => {
  it('keeps titles and bodies inside their limits', () => {
    const notice = assignedNotice('x'.repeat(900), 'A'.repeat(300));
    expect(notice.title.length).toBeLessThanOrEqual(NOTIFICATION_TITLE_MAX);
    expect(notice.body.length).toBeLessThanOrEqual(NOTIFICATION_BODY_MAX);
  });

  it('collapses whitespace and trims', () => {
    expect(clipText('  one \n two\t three  ', 50)).toBe('one two three');
  });

  it('says who did what', () => {
    expect(assignedNotice('Write the spec', 'Mira').title).toBe('Mira assigned you a task');
    expect(assignedNotice('Write the spec', '').title).toBe('Someone assigned you a task');
    expect(completedNotice('Write the spec', 'Mira').title).toBe('Mira completed a task you created');
  });

  it('builds an in-app link to the task', () => {
    expect(taskLink('org1', 'p1', 't9')).toBe('/orgs/org1/projects/p1?task=t9');
  });
});

describe('unread count', () => {
  it('counts the items not yet read', () => {
    expect(unreadCount([{ read: false }, { read: true }, { read: false }])).toBe(2);
    expect(unreadCount([])).toBe(0);
  });
});
