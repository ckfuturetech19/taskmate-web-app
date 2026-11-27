import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
// [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
// import api from '@/services/apiService';
import { useWorkspace } from '@/providers/WorkspaceProvider';
import { toast } from 'sonner';

export const useTasks = (projectId?: string) => {
  const { currentWorkspace } = useWorkspace();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['team-tasks', currentWorkspace?.id, projectId],
    queryFn: async () => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const url = projectId ? `/team-tasks/tasks?projectId=${projectId}` : '/team-tasks/tasks';
      // const response = await api.get(url);
      // if (response.data.success) {
      //   return response.data.data || [];
      // }
      // throw new Error(response.data.message || 'Failed to fetch tasks');
      return [];
    },
    enabled: !!currentWorkspace,
  });

  const createTask = useMutation({
    mutationFn: async (_data: any) => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.post('/team-tasks/tasks', data);
      // return response.data.success ? response.data.data : response.data;
      return null;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['team-tasks', currentWorkspace?.id] });
    },
    onError: (error: any) => {
      toast.error(error?.message || 'Failed to create task');
    },
  });

  return { ...query, createTask };
};

export const useTask = (id: string) => {
  const { currentWorkspace } = useWorkspace();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['team-task', id],
    queryFn: async () => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.get(`/team-tasks/tasks/${id}/`);
      // if (response.data.success) {
      //   return response.data.data;
      // }
      // throw new Error(response.data.message || 'Failed to fetch task');
      return null;
    },
    enabled: !!id && !!currentWorkspace,
  });

  const updateTask = useMutation({
    mutationFn: async (_data: any) => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.patch(`/team-tasks/tasks/${id}`, data);
      // return response.data.success ? response.data.data : response.data;
      return null;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['team-task', id] });
      queryClient.invalidateQueries({ queryKey: ['team-tasks', currentWorkspace?.id] });
    },
  });

  const deleteTask = useMutation({
    mutationFn: async () => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.delete(`/team-tasks/tasks/${id}`);
      // return response.data;
      return null;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['team-tasks', currentWorkspace?.id] });
    },
  });

  return { ...query, updateTask, deleteTask };
};

export const useTaskComments = (taskId: string) => {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['task-comments', taskId],
    queryFn: async () => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.get(`/team-tasks/tasks/${taskId}/comments/`);
      // if (response.data.success) {
      //   return response.data.data || [];
      // }
      // throw new Error(response.data.message || 'Failed to fetch comments');
      return [];
    },
    enabled: !!taskId,
  });

  const addComment = useMutation({
    mutationFn: async (_content: string) => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.post(`/team-tasks/tasks/${taskId}/comments/`, { content });
      // return response.data;
      return null;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['task-comments', taskId] });
    },
  });

  const deleteComment = useMutation({
    mutationFn: async (_commentId: string) => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.delete(`/team-tasks/tasks/comments/${commentId}/`);
      // return response.data;
      return null;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['task-comments', taskId] });
    },
  });

  return { ...query, addComment, deleteComment };
};

export const useTaskActivities = (taskId: string) => {
  return useQuery({
    queryKey: ['task-activities', taskId],
    queryFn: async () => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.get(`/team-tasks/tasks/${taskId}/activities/`);
      // if (response.data.success) {
      //   return response.data.data || [];
      // }
      // throw new Error(response.data.message || 'Failed to fetch activities');
      return [];
    },
    enabled: !!taskId,
  });
};
