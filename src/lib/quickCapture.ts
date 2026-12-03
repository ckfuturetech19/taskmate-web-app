/**
 * Lightweight natural-language capture used by the landing page preview.
 * Runs entirely in the browser (no network, no AI cost): it understands dates,
 * times, repeats, reminders and priority in everyday sentences.
 */

export interface CapturedTask {
  title: string;
  due: Date | null;
  hasTime: boolean;
  repeat: string | null;
  reminder: string | null;
  priority: 'high' | 'medium' | 'low' | null;
  /** #project, without the # */
  project: string | null;
  /** @label words, without the @ */
  labels: string[];
  /** +assignee, without the + */
  assignee: string | null;
}

/** p1 = high, p2 = medium, p3 = low, p4 = no priority (the same scale as the Android app). */
const P_LEVEL: Record<string, CapturedTask['priority']> = { '1': 'high', '2': 'medium', '3': 'low', '4': null };

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const WEEKDAY_RE = '(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)';

const dayIndex = (word: string): number => WEEKDAYS.findIndex((d) => d.startsWith(word.slice(0, 3)));
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
};

/** Next occurrence of a weekday (strictly after today unless `includeToday`). */
const nextWeekday = (from: Date, idx: number, includeToday = false) => {
  const diff = (idx - from.getDay() + 7) % 7;
  return addDays(startOfDay(from), diff === 0 && !includeToday ? 7 : diff);
};

/** Next date with the given day-of-month (this month if still ahead, else next). */
const nextMonthDay = (from: Date, day: number) => {
  const today = startOfDay(from);
  for (let i = 0; i < 14; i++) {
    const m = new Date(today.getFullYear(), today.getMonth() + i, 1);
    const last = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    const cand = new Date(m.getFullYear(), m.getMonth(), Math.min(day, last));
    if (cand >= today) return cand;
  }
  return today;
};

function parseOne(raw: string, now: Date): CapturedTask | null {
  let text = ' ' + raw.trim() + ' ';
  if (text.trim().length < 2) return null;

  const take = (re: RegExp): RegExpMatchArray | null => {
    const m = text.match(re);
    if (m) text = text.replace(re, ' ');
    return m;
  };

  // #project, @label and +assignee are single words: they are lifted out of the sentence first
  const takeTokens = (prefix: string): string[] => {
    const found: string[] = [];
    const re = new RegExp(`(?:^|\\s)${prefix}([\\p{L}\\p{N}_-]+)(?=[\\s,.;!?]|$)`, 'u');
    let hit: RegExpMatchArray | null;
    while ((hit = text.match(re))) {
      found.push(hit[1]);
      text = text.replace(hit[0], ' ');
    }
    return found;
  };
  const projects = takeTokens('#');
  const labels = takeTokens('@');
  const assignees = takeTokens('\\+');

  let priority: CapturedTask['priority'] = null;
  if (take(/\b(urgent(ly)?|asap|high[- ]priority|important|critical)\b/i)) priority = 'high';
  else if (take(/\blow[- ]priority\b/i)) priority = 'low';
  // an explicit p1-p4 token wins over the words above
  const pToken = take(/(?:^|\s)p([1-4])(?=[\s,.;!?]|$)/i);
  if (pToken) priority = P_LEVEL[pToken[1]];

  // reminder: "remind me 2 days before", "remind me 30 minutes before"
  let reminder: string | null = null;
  const rem = take(/\bremind(?:\s+me)?\s+(\d+)\s*(days?|hours?|hrs?|minutes?|mins?)\s+before\b/i);
  if (rem) {
    const n = parseInt(rem[1], 10);
    const unit = rem[2].toLowerCase();
    const label = unit.startsWith('d') ? 'day' : unit.startsWith('h') ? 'hour' : 'minute';
    reminder = `${n} ${label}${n > 1 ? 's' : ''} before`;
  }
  take(/\bremind(?:\s+me)?(?:\s+(?:to|about))?\b/i);

  // repeat
  let repeat: string | null = null;
  let monthDayFromRepeat: number | null = null;
  let weekdayFromRepeat: number | null = null;
  let m: RegExpMatchArray | null;
  if ((m = take(/\bevery\s+(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(?:the\s+)?month\b/i)) || (m = take(/\bevery\s+(\d{1,2})(?:st|nd|rd|th)\b/i))) {
    monthDayFromRepeat = parseInt(m[1], 10);
    repeat = `Monthly on the ${ordinal(monthDayFromRepeat)}`;
  } else if ((m = take(new RegExp(`\\bevery\\s+${WEEKDAY_RE}\\b`, 'i')))) {
    weekdayFromRepeat = dayIndex(m[1].toLowerCase());
    repeat = `Every ${cap(WEEKDAYS[weekdayFromRepeat])}`;
  } else if (take(/\b(every\s+day|daily|everyday)\b/i)) repeat = 'Daily';
  else if (take(/\b(every\s+week|weekly)\b/i)) repeat = 'Weekly';
  else if (take(/\b(every\s+month|monthly)\b/i)) repeat = 'Monthly';
  else if (take(/\b(every\s+year|yearly|annually)\b/i)) repeat = 'Yearly';

  // time of day
  let hour: number | null = null;
  let minute = 0;
  if ((m = take(/\b(?:at|by|before|around)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i))) {
    hour = parseInt(m[1], 10) % 12;
    if (m[3].toLowerCase() === 'pm') hour += 12;
    minute = m[2] ? parseInt(m[2], 10) : 0;
  } else if ((m = take(/\b(?:at|by)\s+(\d{1,2}):(\d{2})\b/i))) {
    hour = parseInt(m[1], 10);
    minute = parseInt(m[2], 10);
  } else if (take(/\bnoon\b/i)) hour = 12;
  else if (take(/\bmidnight\b/i)) {
    hour = 23;
    minute = 59;
  }
  else if (take(/\btonight\b/i)) hour = 20;
  else if (take(/\b(this\s+)?morning\b/i)) hour = 9;
  else if (take(/\b(this\s+)?afternoon\b/i)) hour = 15;
  else if (take(/\b(this\s+)?evening\b/i)) hour = 18;
  else if (take(/\b(at\s+)?night\b/i)) hour = 21;

  // date
  let date: Date | null = null;
  const today = startOfDay(now);
  if (take(/\bday after tomorrow\b/i)) date = addDays(today, 2);
  else if (take(/\btomorrow\b/i) || take(/\btmrw\b/i)) date = addDays(today, 1);
  else if (take(/\btoday\b/i) || (hour !== null && /tonight/i.test(raw))) date = today;
  else if ((m = take(/\bin\s+(\d+)\s*(days?|weeks?|hours?|hrs?|minutes?|mins?)\b/i))) {
    const n = parseInt(m[1], 10);
    const u = m[2].toLowerCase();
    if (u.startsWith('w')) date = addDays(today, n * 7);
    else if (u.startsWith('d')) date = addDays(today, n);
    else {
      const t = new Date(now.getTime() + n * (u.startsWith('h') ? 3600000 : 60000));
      date = startOfDay(t);
      hour = t.getHours();
      minute = t.getMinutes();
    }
  } else if ((m = take(new RegExp(`\\bnext\\s+${WEEKDAY_RE}\\b`, 'i')))) {
    date = nextWeekday(now, dayIndex(m[1].toLowerCase()), false);
  } else if ((m = take(new RegExp(`\\b(?:on|by|this|before)?\\s*${WEEKDAY_RE}\\b`, 'i')))) {
    date = nextWeekday(now, dayIndex(m[1].toLowerCase()), true);
  } else if ((m = take(new RegExp(`\\b(?:on|by)?\\s*(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTHS.join('|')}|${MONTHS.map((x) => x.slice(0, 3)).join('|')})\\b`, 'i')))) {
    const mi = MONTHS.findIndex((x) => x.startsWith(m![2].toLowerCase().slice(0, 3)));
    let d = new Date(now.getFullYear(), mi, parseInt(m[1], 10));
    if (d < today) d = new Date(now.getFullYear() + 1, mi, parseInt(m[1], 10));
    date = d;
  } else if ((m = take(new RegExp(`\\b(?:on|by)?\\s*(${MONTHS.join('|')}|${MONTHS.map((x) => x.slice(0, 3)).join('|')})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'i')))) {
    const mi = MONTHS.findIndex((x) => x.startsWith(m![1].toLowerCase().slice(0, 3)));
    let d = new Date(now.getFullYear(), mi, parseInt(m[2], 10));
    if (d < today) d = new Date(now.getFullYear() + 1, mi, parseInt(m[2], 10));
    date = d;
  } else if ((m = take(/\b(?:on|by)\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)\b/i))) {
    date = nextMonthDay(now, parseInt(m[1], 10));
  }

  // repeats supply a date when none was given
  if (!date && monthDayFromRepeat) date = nextMonthDay(now, monthDayFromRepeat);
  if (!date && weekdayFromRepeat !== null) date = nextWeekday(now, weekdayFromRepeat, true);
  let defaulted = false;
  if (!date && repeat) {
    date = today;
    defaulted = true;
  }
  if (!date && hour !== null) {
    date = today;
    // a time that already passed today means tomorrow
    const probe = new Date(today);
    probe.setHours(hour, minute);
    if (probe.getTime() < now.getTime()) date = addDays(today, 1);
  }

  let due: Date | null = null;
  if (date) {
    due = new Date(date);
    if (hour !== null) due.setHours(hour, minute, 0, 0);
    // a repeating task whose time already passed today starts tomorrow
    if (defaulted && due.getTime() < now.getTime()) due = addDays(due, 1);
  }

  // reminder default: at the due time when a time is known
  if (!reminder && due && hour !== null) reminder = 'At the time';

  // title
  let title = text
    .replace(/\b(by|on|at|before|around|for|to|the|in|due|remind me|me)\b(?=\s*[,.;]*\s*$)/gi, ' ')
    .replace(/^\s*(?:please\s+|pls\s+|i\s+(?:need|have|want)\s+to\s+|don'?t\s+forget\s+to\s+|remember\s+to\s+|to\s+)/i, ' ')
    .replace(/\s*[,;:.\-–]+\s*(?=[,;:.\-–]|$)/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  title = title.replace(/^[,;:.\-–\s]+|[,;:.\-–\s]+$/g, '').trim();
  if (!title) title = raw.trim();

  return {
    title: cap(title),
    due,
    hasTime: hour !== null,
    repeat,
    reminder,
    priority,
    project: projects[0] ?? null,
    labels,
    assignee: assignees[0] ?? null,
  };
}

/** Splits input into separate tasks (new lines, semicolons, "and then"). */
export function parseCapture(input: string, now: Date = new Date()): CapturedTask[] {
  return input
    .split(/\n+|;|\s+and then\s+|\.\s+(?=[A-Z])/)
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 6)
    .map((p) => parseOne(p, now))
    .filter((t): t is CapturedTask => t !== null);
}

export type TokenKind = 'priority' | 'project' | 'label' | 'assignee';

const TOKEN_RE = /(^|\s)(p[1-4]|#[\p{L}\p{N}_-]+|@[\p{L}\p{N}_-]+|\+[\p{L}\p{N}_-]+)(?=[\s,.;!?]|$)/giu;

const kindOf = (token: string): TokenKind => {
  if (token[0] === '#') return 'project';
  if (token[0] === '@') return 'label';
  if (token[0] === '+') return 'assignee';
  return 'priority';
};

/** Splits a line into plain text and Quick Add tokens, so the input can show the tokens highlighted. */
export function tokenize(input: string): Array<{ text: string; kind: TokenKind | null }> {
  const out: Array<{ text: string; kind: TokenKind | null }> = [];
  let last = 0;
  for (const m of input.matchAll(TOKEN_RE)) {
    const start = (m.index ?? 0) + m[1].length;
    if (start > last) out.push({ text: input.slice(last, start), kind: null });
    out.push({ text: m[2], kind: kindOf(m[2]) });
    last = start + m[2].length;
  }
  if (last < input.length) out.push({ text: input.slice(last), kind: null });
  return out;
}

/** The line without one token (used when its chip is removed). */
export function removeToken(input: string, token: string): string {
  let removed = false;
  return tokenize(input)
    .map((seg) => {
      if (!removed && seg.kind && seg.text === token) {
        removed = true;
        return '';
      }
      return seg.text;
    })
    .join('')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function formatDue(t: CapturedTask): string {
  if (!t.due) return 'No date';
  const d = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' }).format(t.due);
  if (!t.hasTime) return d;
  const tm = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(t.due);
  return `${d}, ${tm}`;
}
