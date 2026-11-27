import { useCallback } from 'react';
// [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
// import api from '@/services/apiService';
import { Task } from '@/types/task';
import { useAuth } from '@/contexts/AuthContext';

export const useTaskOperations = () => {
  const { user } = useAuth();

  // [LEGACY API HELPERS - COMMENTED OUT FOR FIREBASE MIGRATION]
  // const getPriorityLevel = useCallback((priority: PriorityLevel): number => {
  //   if (priority === 'high') return 3;
  //   if (priority === 'medium') return 2;
  //   if (priority === 'low') return 1;
  //   return 0;
  // }, []);
  //
  // const mapRecurrence = useCallback((recurrenceType: string | undefined) => {
  //   const isRecurring = !!recurrenceType && recurrenceType !== 'none';
  //   const typeStr = isRecurring ? recurrenceType : 'none';
  //   return {
  //     isRecurring,
  //     recurrenceType: typeStr,
  //     recurringPattern: isRecurring ? typeStr : null,
  //     recurrenceFrequency: 1
  //   };
  // }, []);

  const addTask = useCallback(async (
    _taskData: Omit<Task, 'id' | 'createdAt' | 'userId'>
  ) => {
    if (!user) throw new Error('User must be logged in');
    return undefined;

    // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
    // const recurrenceFields = mapRecurrence(taskData.recurrenceType);
    // const payload = {
    //   ...taskData,
    //   ...recurrenceFields,
    //   isCompleted: taskData.isCompleted ? 1 : 0,
    //   isPriority: taskData.isPriority ? 1 : 0,
    //   isGroupTask: taskData.isGroupTask ? 1 : 0,
    //   focusTimerEnabled: taskData.focusTimerEnabled ? 1 : 0,
    //   priorityLevel: getPriorityLevel(taskData.priorityLevel || 'none'),
    //   reminder: taskData.reminder ? new Date(taskData.reminder).toISOString() : undefined,
    //   reminderUtc: taskData.reminder ? new Date(taskData.reminder).toISOString() : undefined,
    // };
    // const endpoint = taskData.groupId ? '/groups/tasks' : '/tasks';
    // const response = await api.post(endpoint, payload);
    // return response.data.id;
  }, [user]);

  const updateTask = useCallback(async (
    _id: string,
    _updates: Partial<Task>,
    _task: Task
  ) => {
    if (!user) return;

    // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
    // const endpoint = task.groupId ? `/groups/tasks/${id}` : `/tasks/${id}`;
    // await api.put(endpoint, payload);
  }, [user]);

  const deleteTask = useCallback(async (task: Task) => {
    if (!user || !task.id) return;

    // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
    // const endpoint = task.groupId ? `/groups/tasks/${task.id}` : `/tasks/${task.id}`;
    // await api.delete(endpoint);
  }, [user]);

  return {
    addTask,
    updateTask,
    deleteTask,
  };
};
