/** Keyboard shortcuts the calendar handles, grouped for the "?" dialog. Keep in step with useCalendarKeys. */

export interface ShortcutRow {
  action: string;
  keys: string;
}

export interface ShortcutGroup {
  title: string;
  rows: ShortcutRow[];
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'Move around',
    rows: [
      { action: 'Previous period', keys: 'P or K' },
      { action: 'Next period', keys: 'N or J' },
      { action: 'Today', keys: 'T' },
      { action: 'Go to date', keys: 'G' },
    ],
  },
  {
    title: 'Views',
    rows: [
      { action: 'Day', keys: 'D or 1' },
      { action: 'Week', keys: 'W or 2' },
      { action: 'Month', keys: 'M or 3' },
      { action: 'Custom', keys: 'X or 4' },
      { action: 'Schedule', keys: 'A or 5' },
      { action: 'Year', keys: 'Y or 6' },
    ],
  },
  {
    title: 'Events',
    rows: [
      { action: 'Create event (quick)', keys: 'C' },
      { action: 'Create event (full editor)', keys: 'Shift+C' },
      { action: 'Edit selected event', keys: 'E' },
      { action: 'Delete selected event', keys: 'Backspace or Delete' },
      { action: 'Undo', keys: 'Z or Ctrl+Z' },
      { action: 'Save in quick create', keys: 'Ctrl+Enter' },
    ],
  },
  {
    title: 'Screens',
    rows: [
      { action: 'Search', keys: '/' },
      { action: 'Settings', keys: 'S' },
      { action: 'Print', keys: 'Ctrl+P' },
      { action: 'Keyboard shortcuts', keys: '? or Ctrl+/' },
      { action: 'Close a dialog or menu', keys: 'Esc' },
    ],
  },
];

/** Keeps the groups and rows that contain every word typed in the search box. */
export function filterShortcutGroups(groups: ShortcutGroup[], query: string): ShortcutGroup[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return groups;
  return groups
    .map((g) => ({
      title: g.title,
      rows: g.rows.filter((r) => {
        const hay = `${g.title} ${r.action} ${r.keys}`.toLowerCase();
        return words.every((w) => hay.includes(w));
      }),
    }))
    .filter((g) => g.rows.length > 0);
}
