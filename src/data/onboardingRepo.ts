/**
 * Onboarding data: the answers saved on user_profiles/{uid} (each one saved as it is given), and the
 * team steps, which reuse the groups repo so they keep the same limits and the same Android-compatible documents.
 */
import { arrayRemove, arrayUnion, collection, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, type Unsubscribe } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { STARTER_TEAM_TASKS, type OnboardingPath } from '@/lib/onboarding';
import { createGroup, createGroupTask, MAX_OWNED_GROUPS } from './groupsRepo';

export interface OnboardingAnswers {
  onboardingStep: string;
  onboardingPath: OnboardingPath | null;
  onboardingDone: boolean;
  onboardingCompletedAt: string;
  currentTool: string;
  referral: string;
  trialInterest: OnboardingPath;
  teamName: string;
  teamSize: string;
  workStyle: string;
  teamGroupId: string;
  teamSeeded: boolean;
  photoRemoved: boolean;
  /** Setup-guide lessons marked done (ids from lib/setupGuide). */
  guideDone: string[];
  /** The checklist card was closed; it stays closed after a reload. */
  checklistClosed: boolean;
  /** Nudge keys the user dismissed; they stay dismissed after a reload. */
  dismissedNudges: string[];
  /** Tasks a day the user aims for (1–50). Missing means the default of 5. */
  dailyGoal: number;
  /** Which lists show in the Calendar's All tasks, by list id. Missing means shown. Synced to the account. */
  taskListsShown: Record<string, boolean>;
  /** Sort mode for each Calendar task card (a list id, or "starred"). Synced to the account. */
  taskSorts: Record<string, string>;
}

export function subscribeOnboarding(uid: string, onData: (answers: Partial<OnboardingAnswers>) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    doc(db, 'user_profiles', uid),
    (snap) => onData(snap.exists() ? (snap.data() as Partial<OnboardingAnswers>) : {}),
    (e) => onError(e),
  );
}

export async function saveOnboarding(uid: string, patch: Partial<OnboardingAnswers>): Promise<void> {
  await setDoc(doc(db, 'user_profiles', uid), { ...patch, updatedAt: serverTimestamp() }, { merge: true });
}

/** Creates the team the first time, and renames it when the user goes back and edits the name. Returns its id. */
export async function saveTeam(uid: string, ownerName: string, name: string, existingGroupId: string): Promise<string> {
  const clean = name.trim();
  if (existingGroupId) {
    await updateDoc(doc(db, 'groups', existingGroupId), { name: clean });
    return existingGroupId;
  }
  const owned = await getDocs(query(collection(db, 'groups'), where('ownerId', '==', uid)));
  if (owned.size >= MAX_OWNED_GROUPS) throw new Error(`You can own up to ${MAX_OWNED_GROUPS} teams.`);
  return createGroup({ db, uid }, { name: clean, ownerName }, owned.size);
}

/** Writes the first sample tasks for the work style. Best effort: a refused write does not stop onboarding. */
export async function seedTeamTasks(uid: string, groupId: string, workStyle: string): Promise<void> {
  const titles = STARTER_TEAM_TASKS[workStyle] ?? STARTER_TEAM_TASKS.both;
  for (const title of titles) {
    await createGroupTask({ db, uid }, groupId, { title, priorityLevel: 'none' });
  }
}

export async function readJoinCode(groupId: string): Promise<string> {
  const snap = await getDoc(doc(db, 'groups', groupId));
  return snap.exists() && typeof snap.data().joinCode === 'string' ? snap.data().joinCode : '';
}

/** Marks a setup-guide lesson done or not done. The checklist and its percent are read from this list. */
export async function setGuideLesson(uid: string, lessonId: string, done: boolean): Promise<void> {
  await setDoc(doc(db, 'user_profiles', uid), { guideDone: done ? arrayUnion(lessonId) : arrayRemove(lessonId), updatedAt: serverTimestamp() }, { merge: true });
}

/**
 * Ticks a guide lesson because the user has just done what it teaches (for example saved a due date).
 * Silent and idempotent: a lesson already ticked stays ticked, and a failed write leaves it for the user to tick.
 */
export function markLessonLearned(uid: string, lessonId: string): void {
  if (!uid) return;
  void setGuideLesson(uid, lessonId, true).catch(() => {
    /* the lesson stays open; the user can tick it by hand */
  });
}

export async function setChecklistClosed(uid: string, closed: boolean): Promise<void> {
  await setDoc(doc(db, 'user_profiles', uid), { checklistClosed: closed, updatedAt: serverTimestamp() }, { merge: true });
}

/** Saves the daily goal for the productivity popup. The caller checks the range (1–50). */
export async function setDailyGoal(uid: string, goal: number): Promise<void> {
  await setDoc(doc(db, 'user_profiles', uid), { dailyGoal: goal, updatedAt: serverTimestamp() }, { merge: true });
}

export async function dismissNudge(uid: string, key: string): Promise<void> {
  await setDoc(doc(db, 'user_profiles', uid), { dismissedNudges: arrayUnion(key), updatedAt: serverTimestamp() }, { merge: true });
}

/** Stores the invite list and the auto-join choice on the team. Nothing is emailed yet. */
export async function saveInvites(groupId: string, emails: string[], autoJoinDomain: boolean): Promise<void> {
  await updateDoc(doc(db, 'groups', groupId), { invitedEmails: emails, autoJoinDomain });
}
