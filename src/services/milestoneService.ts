import { auth, db } from '@/lib/firebase';
import * as repos from '@/data/repos';
import { milestoneProgress, type MilestoneDoc } from '@/data/model';

export type Milestone = MilestoneDoc & {
  /** Derived from startDate/endDate only. null when there is no end date. */
  progressPercentage?: number | null;
  daysCompleted?: number;
  remainingDays?: number | null;
};

const ctx = () => {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('You need to be signed in.');
  return { db, uid };
};

export const withProgress = (m: MilestoneDoc): Milestone => {
  const p = milestoneProgress(m);
  return { ...m, progressPercentage: p.percent, daysCompleted: p.daysElapsed, remainingDays: p.daysRemaining };
};

export const MilestoneService = {
  getMilestone: async (id: string): Promise<{ data: Milestone | null }> => {
    const m = await repos.getMilestone(ctx(), id);
    return { data: m ? withProgress(m) : null };
  },
  createMilestone: async (data: repos.MilestoneInput): Promise<{ data: Milestone }> => ({
    data: withProgress(await repos.createMilestone(ctx(), data)),
  }),
  updateMilestone: async (id: string, data: Partial<repos.MilestoneInput> & { isActive?: boolean }): Promise<{ data: null }> => {
    await repos.updateMilestone(ctx(), id, data);
    return { data: null };
  },
  deleteMilestone: async (id: string): Promise<{ data: null }> => {
    await repos.deleteMilestone(ctx(), id);
    return { data: null };
  },
};
