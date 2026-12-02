import { getDocs, query, where, orderBy, collection } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import * as repos from '@/data/repos';
import { noteFromDoc, type NoteDoc } from '@/data/model';

export interface NoteMember {
  id: string;
  userId: string;
  user: { displayName: string; avatar?: string };
}

export type Note = NoteDoc & { members?: NoteMember[]; _count?: { members: number } };

const ctx = () => {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('You need to be signed in.');
  return { db, uid };
};

/**
 * Notes live in the top-level `notes` collection (same as the mobile app).
 * createNote enforces the Free limit (2) via the data layer; update/delete stay open
 * to Free users because they only touch notes the user already owns.
 */
export const NoteService = {
  getNotes: async (): Promise<{ data: Note[] }> => {
    const { uid } = ctx();
    const snap = await getDocs(
      query(collection(db, 'notes'), where('ownerId', '==', uid), where('isArchived', '==', false), orderBy('createdAt', 'desc')),
    );
    return { data: snap.docs.map((d) => noteFromDoc(d.id, d.data())) };
  },
  createNote: async (data: { title: string; content?: string }): Promise<{ data: Note }> => ({
    data: await repos.createNote(ctx(), data),
  }),
  updateNote: async (id: string, data: { title?: string; content?: string; isPinned?: boolean }): Promise<{ data: null }> => {
    await repos.updateNote(ctx(), id, data);
    return { data: null };
  },
  deleteNote: async (id: string): Promise<{ data: null }> => {
    await repos.deleteNote(ctx(), id);
    return { data: null };
  },
};
