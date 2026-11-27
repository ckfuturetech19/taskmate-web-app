import { useState, useEffect, useCallback } from 'react';
// [LEGACY API / SOCKET - COMMENTED OUT FOR FIREBASE MIGRATION]
// import api from '@/services/apiService';
// import { socketService } from '@/services/socketService';
import { Task, Group } from '@/types/task';

export const useGroupTasks = (userId: string | null, groups: Group[]) => {
  const [groupTasks, setGroupTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const fetchAllGroupTasks = useCallback(async () => {
    setGroupTasks([]);
    setError(null);
    setIsLoading(false);

    // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
    // if (!userId || !Array.isArray(groups) || groups.length === 0) {
    //   setGroupTasks([]);
    //   setIsLoading(false);
    //   return;
    // }
    //
    // try {
    //   const allTasks: Task[] = [];
    //   await Promise.all(
    //     groups.map(async (group) => {
    //       try {
    //         const response = await api.get(`/groups/${group.id}/tasks`);
    //         if (Array.isArray(response.data)) {
    //           allTasks.push(...response.data);
    //         } else if (response.data && typeof response.data === 'object' && Array.isArray(response.data.tasks)) {
    //           allTasks.push(...response.data.tasks);
    //         }
    //       } catch (err) {
    //         console.error(`Error fetching tasks for group ${group.id}:`, err);
    //       }
    //     })
    //   );
    //   setGroupTasks(allTasks);
    //   setError(null);
    // } catch (err) {
    //   console.error('Error fetching group tasks:', err);
    //   setError(err as Error);
    // } finally {
    //   setIsLoading(false);
    // }
  }, [userId, groups]);

  useEffect(() => {
    fetchAllGroupTasks();

    // [LEGACY SOCKET - COMMENTED OUT FOR FIREBASE MIGRATION]
    // if (userId && Array.isArray(groups) && groups.length > 0) {
    //   groups.forEach(group => socketService.joinGroupRoom(group.id));
    //   const handleGroupUpdate = () => fetchAllGroupTasks();
    //   socketService.on('task-added', handleGroupUpdate);
    //   socketService.on('task-updated', handleGroupUpdate);
    //   socketService.on('task-deleted', handleGroupUpdate);
    //   socketService.joinUserRoom(userId);
    //   return () => {
    //     socketService.off('task-added', handleGroupUpdate);
    //     socketService.off('task-updated', handleGroupUpdate);
    //     socketService.off('task-deleted', handleGroupUpdate);
    //   };
    // }
  }, [userId, groups, fetchAllGroupTasks]);

  return { groupTasks, isLoading, error, refresh: fetchAllGroupTasks };
};
