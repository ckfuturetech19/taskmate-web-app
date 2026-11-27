import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
// [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
// import api from '@/services/apiService';
import { useWorkspace } from '@/providers/WorkspaceProvider';
import { toast } from 'sonner';

export const useProjects = () => {
  const { currentWorkspace } = useWorkspace();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['projects', currentWorkspace?.id],
    queryFn: async () => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.get('/team-tasks/projects');
      // if (response.data.success) {
      //   return response.data.data || [];
      // }
      // throw new Error(response.data.message || 'Failed to fetch projects');
      return [];
    },
    enabled: !!currentWorkspace,
  });

  const createProject = useMutation({
    mutationFn: async (_data: any) => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.post('/team-tasks/projects', data);
      // return response.data.success ? response.data.data : response.data;
      return null;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', currentWorkspace?.id] });
    },
    onError: (error: any) => {
      toast.error(error?.message || 'Failed to create project');
    },
  });

  return { ...query, createProject };
};

export const useProject = (id: string) => {
  const { currentWorkspace } = useWorkspace();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['project', id],
    queryFn: async () => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.get(`/team-tasks/projects/${id}`);
      // return response.data.success ? response.data.data : response.data;
      return null;
    },
    enabled: !!id && !!currentWorkspace,
  });

  const updateProject = useMutation({
    mutationFn: async (_data: any) => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.put(`/team-tasks/projects/${id}`, data);
      // return response.data.success ? response.data.data : response.data;
      return null;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', id] });
      queryClient.invalidateQueries({ queryKey: ['projects', currentWorkspace?.id] });
    },
  });

  const deleteProject = useMutation({
    mutationFn: async () => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.delete(`/team-tasks/projects/${id}`);
      // return response.data;
      return null;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', currentWorkspace?.id] });
    },
  });

  return { ...query, updateProject, deleteProject };
};

export const useProjectMembers = (projectId: string) => {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['project-members', projectId],
    queryFn: async () => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.get(`/team-tasks/projects/${projectId}/members`);
      // return response.data.success ? response.data.data : response.data;
      return [];
    },
    enabled: !!projectId,
  });

  const addMember = useMutation({
    mutationFn: async (_userId: string) => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.post(`/team-tasks/projects/${projectId}/members`, { userId });
      // return response.data;
      return null;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project-members', projectId] });
    },
  });

  const removeMember = useMutation({
    mutationFn: async (_userId: string) => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.delete(`/team-tasks/projects/${projectId}/members/${userId}`);
      // return response.data;
      return null;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project-members', projectId] });
    },
  });

  return { ...query, addMember, removeMember };
};
