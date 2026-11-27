// [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
// import api from './apiService';

export interface NoteMember {
  id: string;
  userId: string;
  user: {
    displayName: string;
    avatar?: string;
  };
}

export interface Note {
  id: string;
  title: string;
  content: string;
  ownerId: string;
  isGroup: boolean;
  inviteCode: string | null;
  reminder: string | null;
  reminderUtc: string | null;
  createdAt: string;
  updatedAt: string;
  members?: NoteMember[];
  _count?: {
    members: number;
  };
}

export const NoteService = {
  getNotes: async (): Promise<{ data: Note[] }> => {
    // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
    // const res = await api.get<Note[]>('/notes');
    // const rawData = res.data as any;
    // if (rawData && typeof rawData === 'object' && 'notes' in rawData) {
    //   res.data = rawData.notes;
    // }
    // return res;
    return { data: [] };
  },
  createNote: async (_data: { title: string; isGroup?: boolean; reminder?: string; reminderUtc?: string }): Promise<{ data: Note }> => {
    // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
    // const res = await api.post<Note>('/notes', data);
    // const rawData = res.data as any;
    // if (rawData && typeof rawData === 'object' && 'note' in rawData) {
    //   res.data = rawData.note;
    // }
    // return res;
    return { data: null as unknown as Note };
  },
  updateNote: async (_id: string, _data: { title?: string; content?: string; reminder?: string | null; reminderUtc?: string | null }): Promise<{ data: Note }> => {
    // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
    // const res = await api.put<Note>(`/notes/${id}`, data);
    // const rawData = res.data as any;
    // if (rawData && typeof rawData === 'object' && 'note' in rawData) {
    //   res.data = rawData.note;
    // }
    // return res;
    return { data: null as unknown as Note };
  },
  joinNote: async (_inviteCode: string): Promise<{ data: Note }> => {
    // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
    // const res = await api.post<Note>('/notes/join', { inviteCode });
    // const rawData = res.data as any;
    // if (rawData && typeof rawData === 'object' && 'note' in rawData) {
    //   res.data = rawData.note;
    // }
    // return res;
    return { data: null as unknown as Note };
  },
  deleteNote: async (_id: string): Promise<{ data: null }> => {
    // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
    // return api.delete(`/notes/${id}`);
    return { data: null };
  },
};
