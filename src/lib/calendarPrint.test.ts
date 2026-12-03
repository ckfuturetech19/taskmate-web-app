import { describe, expect, it } from 'vitest';
import { buildPrintHtml, escapeHtml, groupRowsByDay, type PrintSpec } from './calendarPrint';

const spec = (over: Partial<PrintSpec> = {}): PrintSpec => ({
  heading: 'My calendar',
  rangeLabel: 'Dec 10 – Dec 11, 2026',
  rows: [
    { day: '2026-12-10', time: '9:00 AM – 10:00 AM', title: 'Planning', location: 'Room 4', color: '#7B2FBE' },
    { day: '2026-12-10', time: 'All day', title: 'Holiday', location: '', color: '#1a73e8' },
    { day: '2026-12-11', time: '1:00 PM', title: 'Review', location: '', color: '#0f9d58' },
  ],
  landscape: false,
  fontPt: 11,
  colour: true,
  ...over,
});

describe('escapeHtml', () => {
  it('escapes markup characters in titles', () => {
    expect(escapeHtml(`<img src=x onerror="alert('x')">&`)).toBe('&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt;&amp;');
  });
});

describe('groupRowsByDay', () => {
  it('keeps the order and starts a new group when the day changes', () => {
    const groups = groupRowsByDay(spec().rows);
    expect(groups.map((g) => [g.day, g.rows.length])).toEqual([
      ['2026-12-10', 2],
      ['2026-12-11', 1],
    ]);
  });
});

describe('buildPrintHtml', () => {
  it('escapes user text so a title cannot inject markup', () => {
    const html = buildPrintHtml(spec({ rows: [{ day: '2026-12-10', time: 'All day', title: '<script>x</script>', location: '', color: '#000' }] }));
    expect(html).not.toContain('<script>x</script>');
    expect(html).toContain('&lt;script&gt;x&lt;/script&gt;');
  });

  it('uses the item colour in colour mode and black in black and white mode', () => {
    expect(buildPrintHtml(spec({ colour: true }))).toContain('background:#7B2FBE');
    const bw = buildPrintHtml(spec({ colour: false }));
    expect(bw).not.toContain('#7B2FBE');
    expect(bw).toContain('background:#000');
  });

  it('sets page orientation and font size', () => {
    const html = buildPrintHtml(spec({ landscape: true, fontPt: 13 }));
    expect(html).toContain('size: landscape');
    expect(html).toContain('font-size: 13pt');
  });

  it('says so when there is nothing to print', () => {
    expect(buildPrintHtml(spec({ rows: [] }))).toContain('Nothing is scheduled in this range.');
  });
});
