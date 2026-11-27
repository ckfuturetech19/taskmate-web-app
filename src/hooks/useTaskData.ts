import { useState, useEffect, useCallback } from 'react';
// [LEGACY API / SOCKET - COMMENTED OUT FOR FIREBASE MIGRATION]
// import api from '@/services/apiService';
// import { socketService } from '@/services/socketService';
import { Task } from '@/types/task';

export const useTaskData = (userId: string | null) => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const fetchTasks = useCallback(async () => {
    if (!userId) return;
    setTasks([]);
    setError(null);
    setIsLoading(false);

    // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
    // try {
    //   const response = await api.get('/tasks');
    //   if (Array.isArray(response.data)) {
    //     setTasks(response.data);
    //   } else if (response.data && typeof response.data === 'object' && Array.isArray(response.data.tasks)) {
    //     setTasks(response.data.tasks);
    //   } else {
    //     console.error('API /tasks did not return an array:', response.data);
    //     setTasks([]);
    //   }
    //   setError(null);
    // } catch (err: any) {
    //   console.error('Error fetching tasks:', err);
    //   setError(err);
    // } finally {
    //   setIsLoading(false);
    // }
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      setTasks([]);
      setIsLoading(false);
      return;
    }

    fetchTasks();

    // [LEGACY SOCKET - COMMENTED OUT FOR FIREBASE MIGRATION]
    // socketService.initialize();
    // socketService.joinUserRoom(userId);
    //
    // const handleUpdate = () => {
    //   fetchTasks();
    // };
    //
    // socketService.on('task-added', handleUpdate);
    // socketService.on('task-updated', handleUpdate);
    // socketService.on('task-deleted', handleUpdate);
    //
    // return () => {
    //   socketService.off('task-added', handleUpdate);
    //   socketService.off('task-updated', handleUpdate);
    //   socketService.off('task-deleted', handleUpdate);
    // };
  }, [userId, fetchTasks]);

  return { tasks, isLoading, error, refresh: fetchTasks };
};
