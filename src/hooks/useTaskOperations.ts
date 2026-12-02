import { useCallback } from 'react';
import { db } from '@/lib/firebase';
import { Task } from '@/types/task';
import { useAuth } from '@/contexts/AuthContext';
import * as repos from '@/data/repos';

/**
 * Task mutations. Every call goes through the data layer, which re-reads users/{uid}.isPro
 * from the server and throws EntitlementError for Free / unverified users.
 */
export const useTaskOperations = () => {
  const { user } = useAuth();

  const addTask = useCallback(
    async (taskData: Omit<Task, 'id' | 'createdAt' | 'userId'>) => {
      if (!user) throw new Error('User must be logged in');
      return repos.createTask({ db, uid: user.id }, taskData);
    },
    [user],
  );

  const updateTask = useCallback(
    async (id: string, updates: Partial<Task>, _task?: Task) => {
      if (!user) return;
      await repos.updateTask({ db, uid: user.id }, id, updates);
    },
    [user],
  );

  const deleteTask = useCallback(
    async (task: Task) => {
      if (!user || !task.id) return;
      await repos.deleteTask({ db, uid: user.id }, task.id);
    },
    [user],
  );

  return { addTask, updateTask, deleteTask };
};
