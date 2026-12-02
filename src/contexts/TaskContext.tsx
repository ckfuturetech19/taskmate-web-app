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
  const [groups, setGroups] = useState<Group[]>([]);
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

  const fetchGroups = useCallback(async () => {
    if (!user) return;
    setGroups([]);

    // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
    // try {
    //   const response = await api.get('/groups');
    //   const data = response.data;
    //   const groupsList = Array.isArray(data)
    //     ? data
    //     : (data && typeof data === 'object' && 'groups' in data && Array.isArray((data as any).groups))
    //       ? (data as any).groups
    //       : (data && typeof data === 'object' && 'data' in data && Array.isArray((data as any).data))
    //         ? (data as any).data
    //         : [];
    //   setGroups(groupsList);
    // } catch (error) {
    //   console.error('Error fetching groups:', error);
    //   setGroups([]);
    // }
  }, [user]);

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
    await Promise.all([fetchGroups(), fetchCategories(), refreshPersonal()]);
  }, [fetchGroups, fetchCategories, refreshPersonal]);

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
  }, [user, refreshData, fetchGroups, fetchCategories]);

  const addTask = async (taskData: any) => {
    await addTaskOp(taskData);
    await refreshPersonal();
  };

  const updateTask = async (id: string, updates: Partial<Task>) => {
    const task = tasks.find(t => t.id === id);
    if (task) {
      await updateTaskOp(id, updates, task);
      await refreshPersonal();
    }
  };

  const deleteTask = async (id: string) => {
    const task = tasks.find(t => t.id === id);
    if (task) {
      await deleteTaskOp(task);
      await refreshPersonal();
    }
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

  const createGroup = async (_name: string): Promise<Group> => {
    // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
    // const response = await api.post('/groups', { name });
    // await fetchGroups();
    // return response.data;
    throw new Error('Groups backend API is disabled during Firebase migration.');
  };

  const joinGroup = async (_inviteCode: string): Promise<boolean> => {
    // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
    // try {
    //   await api.post('/groups/join', { inviteCode });
    //   await fetchGroups();
    //   return true;
    // } catch (error) {
    //   console.error('Error joining group:', error);
    //   return false;
    // }
    return false;
  };

  const leaveGroup = async (_groupId: string): Promise<void> => {
    // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
    // await api.post(`/groups/${groupId}/leave`);
    // await fetchGroups();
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
