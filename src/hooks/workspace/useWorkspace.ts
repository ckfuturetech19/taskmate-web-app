import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
// [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
// import api from '@/services/apiService';
import { useWorkspace } from '@/providers/WorkspaceProvider';
import { toast } from 'sonner';

export const useWorkspaceActions = () => {
  const queryClient = useQueryClient();

  const createWorkspace = useMutation({
    mutationFn: async (_data: { name: string; workspaceType: string; description?: string }) => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.post('/workspaces', data);
      // return response.data.success ? response.data.data : response.data;
      return null;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
    },
    onError: (error: any) => {
      toast.error(error?.message || 'Failed to create workspace');
    },
  });

  const inviteMember = useMutation({
    mutationFn: async (_payload: { workspaceId: string; email: string }) => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.post(`/workspaces/${workspaceId}/invite`, { email });
      // return response.data;
      return null;
    },
    onError: (error: any) => {
      toast.error(error?.message || 'Failed to send invitation');
    },
  });

  return { createWorkspace, inviteMember };
};

export const useWorkspaceInvitations = () => {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['workspace-invitations'],
    queryFn: async () => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.get('/workspaces/invitations/me');
      // if (response.data.success) {
      //   return response.data.data || [];
      // }
      // throw new Error(response.data.message || 'Failed to fetch invitations');
      return [];
    },
  });

  const acceptInvitation = useMutation({
    mutationFn: async (_invitationId: string) => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.post(`/workspaces/invitations/${invitationId}/accept`);
      // return response.data;
      return null;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspace-invitations'] });
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
    },
  });

  const declineInvitation = useMutation({
    mutationFn: async (_invitationId: string) => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.post(`/workspaces/invitations/${invitationId}/decline`);
      // return response.data;
      return null;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspace-invitations'] });
    },
  });

  return {
    invitations: query.data || [],
    count: (query.data as any[])?.length || 0,
    isLoading: query.isLoading,
    acceptInvitation,
    declineInvitation,
  };
};

export const useWorkspaceInvitesSent = (workspaceId: string) => {
  return useQuery({
    queryKey: ['workspace-invites-sent', workspaceId],
    queryFn: async () => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.get(`/workspaces/${workspaceId}/invitations`);
      // if (response.data.success) {
      //   return response.data.data || [];
      // }
      // throw new Error(response.data.message || 'Failed to fetch sent invites');
      return [];
    },
    enabled: !!workspaceId,
  });
};

export const useWorkspaceMembers = () => {
  const { currentWorkspace } = useWorkspace();
  const queryClient = useQueryClient();

  const membersQuery = useQuery({
    queryKey: ['workspace-members', currentWorkspace?.id],
    queryFn: async () => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.get(`/workspaces/${currentWorkspace?.id}/members`);
      // if (response.data.success) {
      //   return response.data.data || [];
      // }
      // throw new Error(response.data.message || 'Failed to fetch members');
      return [];
    },
    enabled: !!currentWorkspace,
  });

  const updateRole = useMutation({
    mutationFn: async (_payload: { userId: string; role: string }) => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.patch(`/workspaces/${currentWorkspace?.id}/members/${userId}/role`, { role });
      // return response.data;
      return null;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspace-members', currentWorkspace?.id] });
    },
    onError: (error: any) => {
      toast.error(error?.message || 'Failed to update role');
    },
  });

  const removeMember = useMutation({
    mutationFn: async (_userId: string) => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.delete(`/workspaces/${currentWorkspace?.id}/members/${userId}`);
      // return response.data;
      return null;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspace-members', currentWorkspace?.id] });
    },
    onError: (error: any) => {
      toast.error(error?.message || 'Failed to remove member');
    },
  });

  return {
    members: membersQuery.data || [],
    isLoading: membersQuery.isLoading,
    updateRole,
    removeMember,
  };
};

export const useWorkspaceStats = () => {
  const { currentWorkspace } = useWorkspace();

  return useQuery({
    queryKey: ['workspace-stats', currentWorkspace?.id],
    queryFn: async () => {
      // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
      // const response = await api.get(`/dashboard/workspaces/${currentWorkspace?.id}/stats`);
      // if (response.data.success) {
      //   return response.data.data;
      // }
      // throw new Error(response.data.message || 'Failed to fetch stats');
      return null;
    },
    enabled: !!currentWorkspace,
  });
};
