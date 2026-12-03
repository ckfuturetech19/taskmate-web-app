import { describe, expect, it } from 'vitest';
import { parseCapture, removeToken, tokenize } from './quickCapture';
import { capturedToTask } from './captureToTask';

const now = new Date(2026, 11, 2, 10, 0, 0); // Wed 2 Dec 2026 10:00

describe('Quick Add: p1-p4 priority tokens', () => {
  it('p1 is high, p2 medium, p3 low, p4 none', () => {
    expect(parseCapture('File the form p1', now)[0].priority).toBe('high');
    expect(parseCapture('File the form p2', now)[0].priority).toBe('medium');
    expect(parseCapture('File the form p3', now)[0].priority).toBe('low');
    expect(parseCapture('File the form p4', now)[0].priority).toBeNull();
  });
  it('an explicit p token wins over a priority word', () => {
    expect(parseCapture('Pay rent urgent p3', now)[0].priority).toBe('low');
  });
  it('the token leaves the title', () => {
    expect(parseCapture('Review doc p1', now)[0].title).toBe('Review doc');
  });
});

describe('Quick Add: the acceptance sentence', () => {
  it('"review doc tomorrow at 5pm p1" -> title, tomorrow 17:00, high priority, reminder at the time', () => {
    const [c] = parseCapture('review doc tomorrow at 5pm p1', now);
    expect(c.title.toLowerCase()).toBe('review doc');
    expect(c.due!.getFullYear()).toBe(2026);
    expect(c.due!.getMonth()).toBe(11);
    expect(c.due!.getDate()).toBe(3);
    expect(c.due!.getHours()).toBe(17);
    expect(c.due!.getMinutes()).toBe(0);
    expect(c.priority).toBe('high');
    expect(c.reminder).toBe('At the time');
    const t = capturedToTask(c, { allowReminder: true });
    expect(t.priorityLevel).toBe('high');
    expect(t.reminder).toBeTruthy();
  });
});

describe('Quick Add: #project, @label and +assignee', () => {
  it('reads one project, any labels and one assignee, and removes them from the title', () => {
    const [c] = parseCapture('#work @desk @home +maya Pay rent', now);
    expect(c.project).toBe('work');
    expect(c.labels).toEqual(['desk', 'home']);
    expect(c.assignee).toBe('maya');
    expect(c.title).toBe('Pay rent');
  });
  it('an email address is not a label', () => {
    const [c] = parseCapture('Send the invoice to billing@example.com', now);
    expect(c.labels).toEqual([]);
    expect(c.title).toMatch(/billing@example\.com/);
  });
  it('labels become task tags', () => {
    const [c] = parseCapture('Buy milk @errands', now);
    expect(capturedToTask(c, { allowReminder: true }).tags).toEqual(['errands']);
    const [plain] = parseCapture('Buy milk', now);
    expect(capturedToTask(plain, { allowReminder: true }).tags).toBeUndefined();
  });
});

describe('Quick Add: highlighting and chips', () => {
  it('tokenize splits the line into plain text and typed tokens', () => {
    const kinds = tokenize('Review doc p1 #work @desk +maya').filter((s) => s.kind).map((s) => [s.kind, s.text]);
    expect(kinds).toEqual([
      ['priority', 'p1'],
      ['project', '#work'],
      ['label', '@desk'],
      ['assignee', '+maya'],
    ]);
  });
  it('tokenize keeps the line exactly as typed', () => {
    const line = 'Review doc tomorrow at 5pm p1 #work';
    expect(tokenize(line).map((s) => s.text).join('')).toBe(line);
  });
  it('removeToken takes out one token and tidies the spaces', () => {
    expect(removeToken('Review doc p1 #work', '#work')).toBe('Review doc p1');
    expect(removeToken('Review doc p1 #work', 'p1')).toBe('Review doc #work');
  });
  it('a word that is not a token is not highlighted', () => {
    expect(tokenize('p10 is not a priority').filter((s) => s.kind)).toEqual([]);
  });
});
