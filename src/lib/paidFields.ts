/**
 * The task fields that are Pro on the web. A Free user sees them locked; the locked-field dialog and
 * the general upgrade dialog both read their copy from here.
 */
export type PaidField = 'deadline' | 'extraReminder' | 'location';

/** Copy for each paid field. `example` is the one concrete case the locked-field dialog shows. */
export const FIELD_COPY: Record<PaidField, { title: string; body: string; example: string }> = {
  deadline: {
    title: 'Deadlines are part of Pro',
    body: 'A deadline is the day a task must be finished by. It is separate from the due date, so you can start early and still see when it really ends.',
    example: 'Start the tax return on Monday, and set its deadline to 15 April, the day it must be filed.',
  },
  extraReminder: {
    title: 'Extra reminders are part of Pro',
    body: 'Get more than one reminder for a task, so one alert does not have to do all the work.',
    example: 'A reminder the day before a dentist visit, and another an hour before it.',
  },
  location: {
    title: 'Location reminders are part of Pro',
    body: 'Get reminded when you are near a place, so the task comes up when you can act on it.',
    example: 'Remind me to buy milk when I am near the supermarket.',
  },
};
