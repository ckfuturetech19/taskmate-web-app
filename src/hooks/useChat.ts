import { useEffect, useState } from 'react';
import { getDownloadURL, ref as storageRef } from 'firebase/storage';
import { storage } from '@/lib/firebase';
import * as chat from '@/data/orgsChat';
import type { ChatMessage, Room, RoomPerson } from '@/data/orgsChat';
import { useDataContext, useLive, type Live } from './useOrgs';

const NO_ROOMS: Room[] = [];
const NO_PEOPLE: RoomPerson[] = [];
const NO_MESSAGES: ChatMessage[] = [];

/**
 * The rooms the signed-in person holds a seat in, in one organization. Two steps: the seats say which rooms, then each
 * room is followed on its own. A room that disappears (removed, deleted) leaves the list.
 */
export function useMyRooms(orgId: string): Live<Room[]> {
  const c = useDataContext();
  const [state, setState] = useState<Live<Room[]>>({ data: NO_ROOMS, loading: true, error: null });

  useEffect(() => {
    if (!c || !orgId) {
      setState({ data: NO_ROOMS, loading: false, error: null });
      return;
    }
    const rooms = new Map<string, Room>();
    const follows = new Map<string, () => void>();
    const emit = (loading: boolean) => setState({ data: [...rooms.values()], loading, error: null });

    const stopSeats = chat.subscribeMySeats(
      c,
      orgId,
      (roomIds) => {
        const wanted = new Set(roomIds);
        for (const [id, stop] of follows) {
          if (wanted.has(id)) continue;
          stop();
          follows.delete(id);
          rooms.delete(id);
        }
        for (const id of wanted) {
          if (follows.has(id)) continue;
          follows.set(
            id,
            chat.subscribeRoom(c, orgId, id, (room) => {
              if (room) rooms.set(id, room);
              else rooms.delete(id);
              emit(false);
            }),
          );
        }
        emit(false);
      },
      (error) => setState({ data: NO_ROOMS, loading: false, error }),
    );
    return () => {
      stopSeats();
      for (const stop of follows.values()) stop();
    };
  }, [c?.uid, orgId]); // eslint-disable-line react-hooks/exhaustive-deps

  return state;
}

/** One room, or null once it is gone or the person no longer holds a seat in it. */
export function useRoom(orgId: string, roomId: string): Live<Room | null> {
  const c = useDataContext();
  return useLive<Room | null>(null, c && roomId ? (ok) => chat.subscribeRoom(c, orgId, roomId, ok) : null, `room:${c?.uid ?? ''}:${orgId}:${roomId}`);
}

export function useRoomPeople(orgId: string, roomId: string): Live<RoomPerson[]> {
  const c = useDataContext();
  return useLive(NO_PEOPLE, c && roomId ? (ok, bad) => chat.subscribeRoomPeople(c, orgId, roomId, ok, bad) : null, `room-people:${c?.uid ?? ''}:${orgId}:${roomId}`);
}

/** The latest `max` messages of a room, oldest first. Raise `max` to read further back. */
export function useRoomMessages(orgId: string, roomId: string, max: number): Live<ChatMessage[]> {
  const c = useDataContext();
  return useLive(NO_MESSAGES, c && roomId ? (ok, bad) => chat.subscribeMessages(c, orgId, roomId, max, ok, bad) : null, `room-messages:${c?.uid ?? ''}:${orgId}:${roomId}:${max}`);
}

/* ------------------------------------------------------------------ files */

const urlCache = new Map<string, Promise<string>>();

/**
 * The download link of a chat file. Storage decides whether the person may have it (a seat in the room), so a
 * refused read shows as `failed` rather than a link. Links are kept for the session.
 */
export function useFileUrl(path: string): { url: string | null; failed: boolean } {
  const [state, setState] = useState<{ url: string | null; failed: boolean }>({ url: null, failed: false });
  useEffect(() => {
    let alive = true;
    setState({ url: null, failed: false });
    let pending = urlCache.get(path);
    if (!pending) {
      pending = getDownloadURL(storageRef(storage, path));
      urlCache.set(path, pending);
    }
    pending.then(
      (url) => { if (alive) setState({ url, failed: false }); },
      () => {
        urlCache.delete(path);
        if (alive) setState({ url: null, failed: true });
      },
    );
    return () => { alive = false; };
  }, [path]);
  return state;
}
