// Priority levels matching Flutter model
export type PriorityLevel = 'none' | 'low' | 'medium' | 'high';
// Recurrence types matching Flutter model
export type RecurrenceType = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

// Recurrence model (simplified for now)
export interface Recurrence {
  type: RecurrenceType;
  interval?: number; // How often the recurrence repeats (e.g., every 2 weeks)
  daysOfWeek?: number[]; // For weekly recurrences, which days (0=Sun, 6=Sat)
  repeatCount?: number; // How many times to repeat
  skipDays?: number[]; // Days to skip
  startDate?: string; // ISO string
  endDate?: string; // ISO string
  isPaused?: boolean;
}

export interface SubTask {
  id: string;
  title: string;
  completed: boolean;
}

/** A named list of tasks (users/{uid}/task_lists). Tasks without a listId belong to the default list. */
export interface TaskList {
  id: string;
  name: string;
  order: number;
  createdAt: string;
}

export interface Task {
  id?: string;
  userId?: string;
  title: string;
  description?: string;
  dueDate?: string; // ISO string
  durationMinutes?: number; // length of the event on the calendar (default 30)
  reminder?: string; // ISO string
  reminderUtc?: string; // ISO string
  isCompleted?: boolean;
  isCompletedToday?: boolean;
  lastCompletedDate?: string;
  isPriority?: boolean;
  priorityLevel?: PriorityLevel;
  categoryId?: string;
  recurrenceFrequency?: number;
  recurrenceType?: RecurrenceType;
  isRecurring?: boolean;
  recurrence?: Recurrence;
  lastCompleted?: string;
  nextDueDate?: string;
  completedCount?: number;
  isPaused?: boolean;
  timeWindowStart?: string;
  timeWindowEnd?: string;
  isRecurrenceOrigin?: boolean;
  position?: number;
  createdAt: string;
  updatedAt?: string;
  subtasks?: SubTask[];
  color?: string;
  colorIndex?: number;
  repeat?: string;
  tags?: string[];
  // Tasks mode: list membership (missing = the default list), star and deadline
  listId?: string;
  starred?: boolean;
  deadline?: string; // ISO string
  isDeleted?: boolean;
  deletedAt?: string;
  // Focus timer fields
  focusTimerEnabled?: boolean;
  focusDurationMinutes?: number;
  focusTimerStartTime?: string;
  focusTimerIsRunning?: boolean;
  focusTimerRemainingSeconds?: number;
  // Group task fields
  isGroupTask?: boolean;
  groupId?: string;
  groupMembers?: string[];
  /** The member a team task is assigned to (the field the Android app and the rules use). */
  assignedToId?: string;
  groupOwnerId?: string;
  // Calendar integration fields
  isFromSystemCalendar?: boolean;
  systemCalendarId?: string;
  systemEventId?: string;
}

export interface GroupMemberProfile {
  id: string;
  name?: string;
  email?: string;
  photoURL?: string;
}

export interface Group {
  id: string;
  name: string;
  description?: string;
  inviteCode: string;
  code?: string; // Alias for inviteCode (matching Flutter)
  createdBy?: string;
  ownerId: string;
  members: GroupMemberProfile[];
  createdAt: string;
}

export type NotificationType = 'task_assigned' | 'task_completed' | 'task_updated' | 'group_joined' | 'group_task_added' | 'member_left' | 'group_task_updated' | 'group_task_deleted';

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  groupId?: string;
  groupName?: string;
  taskId?: string;
  taskTitle?: string;
  fromUserId?: string;
  fromUserName?: string;
  isRead: boolean;
  createdAt: string;
}
