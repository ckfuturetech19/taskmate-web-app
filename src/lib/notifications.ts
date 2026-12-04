/**
 * Notifications: the rules for who is told about what, the text limits, and the links they open.
 * Pure functions, so they can be unit tested. The stored shape and its checks are in ../taskmate/firestore.rules
 * (user_notifications/{uid}/items/{id}).
 */

export const NOTIFICATION_TYPES = [
  'task.assigned',
  'task.completed',
  'member.joined',
  'invite.received',
  'invite.accepted',
  'invite.declined',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_TITLE_MAX = 120;
export const NOTIFICATION_BODY_MAX = 300;
export const NOTIFICATION_LINK_MAX = 300;

/** Cuts text to a limit and trims it. Used for every notification field so the rules never see an over-long value. */
export function clipText(text: string, max: number): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, max);
}

/** The in-app address of a task (the project page with the task open). */
export function taskLink(orgId: string, projectId: string, taskId: string): string {
  return `/orgs/${orgId}/projects/${projectId}?task=${taskId}`;
}

/**
 * The people who should hear that they were just given a task: assignees added by this change, without the
 * person making the change (nobody is told about their own action).
 */
export function newlyAssigned(before: readonly string[], after: readonly string[], actorId: string): string[] {
  const had = new Set(before);
  return [...new Set(after)].filter((uid) => uid && uid !== actorId && !had.has(uid));
}

/** Unread count for the bell. */
export function unreadCount(items: ReadonlyArray<{ read: boolean }>): number {
  return items.reduce((n, item) => (item.read ? n : n + 1), 0);
}

/** The words for a notification the person is shown. */
export function assignedNotice(taskTitle: string, actorName: string): { title: string; body: string } {
  return {
    title: clipText(`${actorName || 'Someone'} assigned you a task`, NOTIFICATION_TITLE_MAX),
    body: clipText(taskTitle, NOTIFICATION_BODY_MAX),
  };
}

export function completedNotice(taskTitle: string, actorName: string): { title: string; body: string } {
  return {
    title: clipText(`${actorName || 'Someone'} completed a task you created`, NOTIFICATION_TITLE_MAX),
    body: clipText(taskTitle, NOTIFICATION_BODY_MAX),
  };
}
