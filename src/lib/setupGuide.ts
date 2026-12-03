/**
 * The setup guide: 25 short lessons that are real tasks in the app. The checklist percent is
 * finished lessons / 25, and the points reward is 500 spread across the lessons.
 */
export type GuideGroup = 'Start here' | 'Try it' | 'Basics' | 'Organization' | 'Collaboration' | 'Reporting';

export interface GuideLesson {
  id: string;
  group: GuideGroup;
  title: string;
  tip: string;
}

export const GUIDE_LESSONS: GuideLesson[] = [
  { id: 'l01', group: 'Start here', title: 'Read the quick start', tip: 'Three minutes: capture, plan and check off.' },

  { id: 'l02', group: 'Try it', title: 'Sort tasks into folders', tip: 'Folders keep a month or a client in one place.' },
  { id: 'l03', group: 'Try it', title: 'Create a project with sub-tasks', tip: 'Split a project into sections, one sub-task each.' },
  { id: 'l04', group: 'Try it', title: 'Switch the layout', tip: 'List for quick checks, board for stages.' },
  { id: 'l05', group: 'Try it', title: 'Add tasks to a project', tip: 'Pick the project in the task details.' },
  { id: 'l06', group: 'Try it', title: 'Invite a teammate', tip: 'Share the invite code from the People tab.' },
  { id: 'l07', group: 'Try it', title: 'Make a filter', tip: 'Save a search you repeat, such as "due this week".' },
  { id: 'l08', group: 'Try it', title: 'Install the apps', tip: 'The Android app syncs with the web in real time.' },
  { id: 'l09', group: 'Try it', title: 'Complete a task', tip: 'Tick the circle; it moves to Completed.' },

  { id: 'l10', group: 'Basics', title: 'Set a due date', tip: 'Type "tomorrow at 5pm" in Quick add.' },
  { id: 'l11', group: 'Basics', title: 'Pick a priority', tip: 'Type p1 for high, p2 medium, p3 low, p4 none.' },
  { id: 'l12', group: 'Basics', title: 'Add a label', tip: 'Type @ and a word, such as @desk.' },
  { id: 'l13', group: 'Basics', title: 'Repeat a task', tip: 'Type "every Monday" or "daily".' },

  { id: 'l14', group: 'Organization', title: 'Group work with labels', tip: 'Labels cut across projects.' },
  { id: 'l15', group: 'Organization', title: 'Star important tasks', tip: 'Starred tasks appear at the top of Today.' },
  { id: 'l16', group: 'Organization', title: 'Move tasks between projects', tip: 'Drag a task, or change its project.' },
  { id: 'l17', group: 'Organization', title: 'Search your tasks', tip: 'Search matches titles and labels.' },
  { id: 'l18', group: 'Organization', title: 'Use Quick add shortcuts', tip: 'Enter adds, Esc clears.' },
  { id: 'l19', group: 'Organization', title: 'Archive a finished project', tip: 'Archived projects leave your lists but keep their history.' },

  { id: 'l20', group: 'Collaboration', title: 'Assign a task to someone', tip: 'Team tasks can be assigned to members.' },
  { id: 'l21', group: 'Collaboration', title: 'Leave a comment', tip: 'Mention the task, not the person, so it stays in context.' },
  { id: 'l22', group: 'Collaboration', title: 'Share a project', tip: 'Anyone in the team sees the shared project.' },
  { id: 'l23', group: 'Collaboration', title: 'Check the activity', tip: 'Recent changes to the team show here.' },

  { id: 'l24', group: 'Reporting', title: 'Look at your productivity', tip: 'Completed tasks and streaks are on the Insights page.' },
  { id: 'l25', group: 'Reporting', title: 'Set a daily goal', tip: 'Five tasks a day is a good start.' },
];

export const GUIDE_TOTAL = GUIDE_LESSONS.length; // 25
export const CHECKLIST_POINTS = 500;

export const GUIDE_GROUPS: GuideGroup[] = ['Start here', 'Try it', 'Basics', 'Organization', 'Collaboration', 'Reporting'];

/** How far along the setup guide is. Unknown ids are ignored and repeats count once. */
export function guideProgress(done: readonly string[]) {
  const known = new Set(GUIDE_LESSONS.map((l) => l.id));
  const count = new Set(done.filter((id) => known.has(id))).size;
  return {
    done: count,
    total: GUIDE_TOTAL,
    percent: Math.round((count / GUIDE_TOTAL) * 100),
    points: Math.round((count / GUIDE_TOTAL) * CHECKLIST_POINTS),
  };
}
