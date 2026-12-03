/** Appointment schedules ("booking pages"). Times are 'HH:mm' on the viewer's clock; dates are 'YYYY-MM-DD'. */
export type WeekdayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface AvailabilityBlock {
  day: WeekdayIndex;
  start: string;
  end: string;
}

/** Everything a visitor's slot list depends on. Stored on the owner's schedule and mirrored to the public page. */
export interface BookingRules {
  durationMinutes: number;
  /** Gap kept free after each booking, so two bookings never sit inside each other's buffer. */
  bufferMinutes: number;
  /** Earliest bookable start, counted from now. */
  minNoticeHours: number;
  /** How far ahead visitors may book (1 to 60 days). */
  windowDays: number;
  /** Most bookings a single day may take. */
  dailyMax: number;
  availability: AvailabilityBlock[];
  closedDates: string[];
}

export interface BookingSchedule extends BookingRules {
  id: string;
  title: string;
  slug: string;
  active: boolean;
  createdAt: string;
  updatedAt?: string;
}

/** A booked start as seen by the public page: no names, no emails. */
export interface BookedSpan {
  startMs: number;
  endMs: number;
  status: 'confirmed' | 'cancelled';
  dayKey: string;
}

export interface BookingRequest {
  id: string;
  slug: string;
  ownerUid: string;
  scheduleTitle: string;
  startMs: number;
  endMs: number;
  visitorName: string;
  visitorEmail: string;
  status: 'confirmed' | 'cancelled';
}

export const BOOKING_DEFAULTS: BookingRules = {
  durationMinutes: 60,
  bufferMinutes: 30,
  minNoticeHours: 4,
  windowDays: 60,
  dailyMax: 4,
  availability: [1, 2, 3, 4, 5].map((d) => ({ day: d as WeekdayIndex, start: '09:00', end: '17:00' })),
  closedDates: [],
};
