/**
 * Pure rules for appointment schedules: which starts a visitor may pick, how a title becomes a
 * public slug, and whether a schedule's settings are acceptable. No React, no Firestore.
 */
import type { BookedSpan, BookingRules } from '@/types/booking';

export const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const DURATION_CHOICES = [15, 30, 45, 60, 90, 120];
export const BUFFER_CHOICES = [0, 5, 10, 15, 30, 45, 60];

export interface OpenSlot {
  startMs: number;
  endMs: number;
  dayKey: string;
}

/** Local calendar day as 'YYYY-MM-DD'. */
export function localDayKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** 'HH:mm' to minutes after midnight, or NaN when malformed. */
export function toMinutes(hm: string): number {
  const m = /^(\d{2}):(\d{2})$/.exec(hm);
  if (!m) return Number.NaN;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return Number.NaN;
  return h * 60 + min;
}

/**
 * Every start a visitor may book from `now`, honouring minimum notice, the window, closed dates,
 * the daily maximum, and the buffer around existing confirmed bookings. Candidates are spaced
 * `duration + buffer` apart, so two bookings made from this list can never overlap.
 */
export function openSlots(rules: BookingRules, now: Date, booked: BookedSpan[]): OpenSlot[] {
  const dur = rules.durationMinutes * MINUTE;
  const buf = rules.bufferMinutes * MINUTE;
  const step = dur + buf;
  const earliest = now.getTime() + rules.minNoticeHours * HOUR;
  const latest = now.getTime() + rules.windowDays * DAY;
  const confirmed = booked.filter((b) => b.status === 'confirmed');
  const perDay = new Map<string, number>();
  for (const b of confirmed) perDay.set(b.dayKey, (perDay.get(b.dayKey) ?? 0) + 1);
  const closed = new Set(rules.closedDates);
  const out: OpenSlot[] = [];
  const first = startOfLocalDay(now);

  for (let i = 0; i <= rules.windowDays; i++) {
    const day = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i);
    const key = localDayKey(day);
    if (closed.has(key)) continue;
    const dayStart = day.getTime();
    const blocks = rules.availability
      .filter((b) => b.day === day.getDay())
      .map((b) => ({ from: toMinutes(b.start), to: toMinutes(b.end) }))
      .filter((b) => Number.isFinite(b.from) && Number.isFinite(b.to) && b.to > b.from)
      .sort((a, b) => a.from - b.from);

    for (const blk of blocks) {
      const blockEnd = dayStart + blk.to * MINUTE;
      for (let t = dayStart + blk.from * MINUTE; t + dur <= blockEnd; t += step) {
        if ((perDay.get(key) ?? 0) >= rules.dailyMax) break;
        if (t < earliest || t > latest) continue;
        const clashesBooked = confirmed.some((b) => t < b.endMs + buf && b.startMs < t + dur + buf);
        const clashesOpen = out.some((s) => t < s.endMs + buf && s.startMs < t + dur + buf);
        if (clashesBooked || clashesOpen) continue;
        out.push({ startMs: t, endMs: t + dur, dayKey: key });
        perDay.set(key, (perDay.get(key) ?? 0) + 1);
      }
    }
  }
  return out;
}

/** Stable document id for a slot: one per (page, start). Used to stop double bookings. */
export function slotId(slug: string, startMs: number): string {
  return `${slug}_${startMs}`;
}

/** Public URL slug: readable title plus a random suffix, so two pages with one title do not collide. */
export function makeSlug(title: string, random: () => number = Math.random): string {
  const base = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  const suffix = Math.floor(random() * 36 ** 6)
    .toString(36)
    .padStart(6, '0');
  return base ? `${base}-${suffix}` : `booking-${suffix}`;
}

/** Null when the settings are usable; otherwise the first problem, in words a person can act on. */
export function validateRules(r: BookingRules): string | null {
  if (!DURATION_CHOICES.includes(r.durationMinutes)) return 'Choose a duration from the list.';
  if (!BUFFER_CHOICES.includes(r.bufferMinutes)) return 'Choose a buffer from the list.';
  if (!Number.isFinite(r.minNoticeHours) || r.minNoticeHours < 0 || r.minNoticeHours > 720) return 'Minimum notice must be between 0 and 720 hours.';
  if (!Number.isInteger(r.windowDays) || r.windowDays < 1 || r.windowDays > 60) return 'Scheduling window must be 1 to 60 days.';
  if (!Number.isInteger(r.dailyMax) || r.dailyMax < 1 || r.dailyMax > 50) return 'Daily maximum must be 1 to 50 bookings.';
  if (r.availability.length === 0) return 'Add at least one hour of availability.';
  for (const b of r.availability) {
    const from = toMinutes(b.start);
    const to = toMinutes(b.end);
    if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return 'Each availability block needs an end time after its start time.';
  }
  for (const d of r.closedDates) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return 'Closed dates must look like 2026-12-25.';
  }
  return null;
}
