import React, { createContext, useContext, useState, ReactNode, useEffect, useMemo, useCallback } from 'react';
// [LEGACY API / SOCKET - COMMENTED OUT FOR FIREBASE MIGRATION]
// import api from '@/services/apiService';
// import { socketService } from '@/services/socketService';
import { Task, Group } from '@/types/task';
import { useAuth } from './AuthContext';
import { useTaskData } from '@/hooks/useTaskData';
import { useGroupTasks } from '@/hooks/useGroupTasks';
import { useTaskOperations } from '@/hooks/useTaskOperations';
import { useRecurrence } from '@/hooks/useRecurrence';
import { deduplicateTasks } from '@/lib/taskUtils';
import { useMyGroups } from '@/hooks/useGroups';
import * as groupsRepo from '@/data/groupsRepo';
import { db } from '@/lib/firebase';

interface Category {
  id: string;
  name: string;
  color?: string;
  icon?: string;
}

const DEFAULT_CATEGORIES: Category[] = [
  { id: 'work', name: 'Work', color: '#8B65C8', icon: '💼' },
  { id: 'personal', name: 'Personal', color: '#F0607A', icon: '👤' },
  { id: 'shopping', name: 'Shopping', color: '#00C9A7', icon: '🛒' },
  { id: 'health', name: 'Health', color: '#EF4444', icon: '❤️' },
  { id: 'study', name: 'Study', color: '#3B82F6', icon: '📚' },
  { id: 'finance', name: 'Finance', color: '#F59E0B', icon: '💰' },
];

interface TaskContextType {
  tasks: Task[];
  /** true until the first Firestore snapshot arrives */
  tasksLoading: boolean;
  /** true while the list is served from the local cache (offline) */
  tasksOffline: boolean;
  tasksError: Error | null;
  groups: Group[];
  categories: Category[];
  addTask: (task: Omit<Task, 'id' | 'createdAt' | 'userId' | 'completed'>) => Promise<void>;
  updateTask: (id: string, updates: Partial<Task>) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  toggleTaskComplete: (id: string) => Promise<void>;
  createGroup: (name: string) => Promise<Group>;
  joinGroup: (inviteCode: string) => Promise<boolean>;
  leaveGroup: (groupId: string) => Promise<void>;
  getGroupTasks: (groupId: string) => Task[];
  getPersonalTasks: () => Task[];
  refreshData: () => Promise<void>;
}

const TaskContext = createContext<TaskContextType | undefined>(undefined);

export const useTaskContext = () => {
  const context = useContext(TaskContext);
  if (!context) {
    throw new Error('useTaskContext must be used within a TaskProvider');
  }
  return context;
};

export const TaskProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const { groups: myGroups } = useMyGroups();
  const groups = useMemo<Group[]>(() => myGroups.map((g) => ({ id: g.id, name: g.name, description: g.description, inviteCode: g.joinCode, code: g.joinCode, ownerId: g.ownerId, members: [], createdAt: g.createdAt })), [myGroups]);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);

  const { tasks: personalTasks, isLoading: tasksLoading, isOffline: tasksOffline, error: tasksError, refresh: refreshPersonal } = useTaskData(user?.id || null);
  const { groupTasks } = useGroupTasks(user?.id || null, groups);
  const { addTask: addTaskOp, updateTask: updateTaskOp, deleteTask: deleteTaskOp } = useTaskOperations();
  useRecurrence(addTaskOp);

  const tasks = useMemo(() => {
    const personal = Array.isArray(personalTasks) ? personalTasks : [];
    const groupList = Array.isArray(groupTasks) ? groupTasks : [];
    const all = [...personal, ...groupList];
    return deduplicateTasks(all.filter(t => t && !t.isDeleted));
  }, [personalTasks, groupTasks]);

  const fetchCategories = useCallback(async () => {
    setCategories(DEFAULT_CATEGORIES);

    // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
    // try {
    //   const response = await api.get('/categories');
    //   ...
    // } catch (error) {
    //   console.error('Error fetching categories:', error);
    // }
  }, []);

  const refreshData = useCallback(async () => {
    await Promise.all([fetchCategories(), refreshPersonal()]);
  }, [fetchCategories, refreshPersonal]);

  useEffect(() => {
    if (user) {
      refreshData();

      // [LEGACY SOCKET - COMMENTED OUT FOR FIREBASE MIGRATION]
      // socketService.joinUserRoom(user.id);
      // socketService.on('group-updated', fetchGroups);
      // socketService.on('categories-updated', fetchCategories);
      //
      // return () => {
      //   socketService.off('group-updated', fetchGroups);
      //   socketService.off('categories-updated', fetchCategories);
      // };
    }
  }, [user, refreshData, fetchCategories]);

  const ctx = () => ({ db, uid: user!.id });

  const addTask = async (taskData: any) => {
    if (taskData.groupId) {
      await groupsRepo.createGroupTask(ctx(), taskData.groupId, taskData);
      return;
    }
    await addTaskOp(taskData);
    await refreshPersonal();
  };

  const updateTask = async (id: string, updates: Partial<Task>) => {
    const task = tasks.find(t => t.id === id);
    if (!task) return;
    if (task.groupId) {
      await groupsRepo.updateGroupTask(ctx(), task.groupId, id, updates);
      return;
    }
    await updateTaskOp(id, updates, task);
    await refreshPersonal();
  };

  const deleteTask = async (id: string) => {
    const task = tasks.find(t => t.id === id);
    if (!task) return;
    if (task.groupId) {
      await groupsRepo.deleteGroupTask(ctx(), task.groupId, id);
      return;
    }
    await deleteTaskOp(task);
    await refreshPersonal();
  };

  const toggleTaskComplete = async (id: string) => {
    const task = tasks.find(t => t.id === id);
    if (!task) return;

    const updates: Partial<Task> = { isCompleted: !task.isCompleted };
    if (!task.isCompleted) {
      updates.lastCompletedDate = new Date().toISOString();
    }
    await updateTask(id, updates);
  };

  const createGroup = async (name: string): Promise<Group> => {
    const id = await groupsRepo.createGroup(ctx(), { name }, myGroups.filter((g) => g.ownerId === user!.id).length);
    return { id, name, inviteCode: '', ownerId: user!.id, members: [], createdAt: new Date().toISOString() };
  };

  const joinGroup = async (inviteCode: string): Promise<boolean> => {
    await groupsRepo.joinGroup(ctx(), inviteCode);
    return true;
  };

  const leaveGroup = async (groupId: string): Promise<void> => {
    await groupsRepo.leaveGroup(ctx(), groupId);
  };

  const getGroupTasks = (groupId: string) => tasks.filter(t => t.groupId === groupId);
  const getPersonalTasks = () => tasks.filter(t => !t.groupId);

  return (
    <TaskContext.Provider value={{
      tasks,
      tasksLoading,
      tasksOffline,
      tasksError,
      groups,
      categories,
      addTask,
      updateTask,
      deleteTask,
      toggleTaskComplete,
      createGroup,
      joinGroup,
      leaveGroup,
      getGroupTasks,
      getPersonalTasks,
      refreshData,
    }}>
      {children}
    </TaskContext.Provider>
  );
};
