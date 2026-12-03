/**
 * Notification inbox: user_notifications/{uid}/items/{id} (rules in ../taskmate/firestore.rules).
 * Teammates in an organization write an item to the inbox of a person in that organization; only that person
 * reads, marks read and deletes it. Items are never edited except for their read flag.
 */
import { collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, updateDoc, writeBatch, type Unsubscribe, type WriteBatch } from 'firebase/firestore';
import type { DataContext } from './guard';
import { toIso } from './model';
import { clipText, NOTIFICATION_BODY_MAX, NOTIFICATION_LINK_MAX, NOTIFICATION_TITLE_MAX, type NotificationType, NOTIFICATION_TYPES } from '../lib/notifications';

export interface AppNotification {
  id: string;
  orgId: string;
  type: NotificationType;
  title: string;
  body: string;
  link: string;
  actorId: string;
  read: boolean;
  createdAt: string;
}

const NOTIFICATION_LIMIT = 50;
const BATCH_LIMIT = 400;

const inbox = (c: DataContext, uid: string) => collection(c.db, 'user_notifications', uid, 'items');

const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** The newest notifications for the signed-in person. */
export function subscribeNotifications(c: DataContext, onData: (items: AppNotification[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    query(inbox(c, c.uid), orderBy('createdAt', 'desc'), limit(NOTIFICATION_LIMIT)),
    (snap) =>
      onData(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            orgId: str(data.orgId),
            type: (NOTIFICATION_TYPES as readonly string[]).includes(str(data.type)) ? (data.type as NotificationType) : 'task.assigned',
            title: str(data.title),
            body: str(data.body),
            link: str(data.link),
            actorId: str(data.actorId),
            read: data.read === true,
            createdAt: toIso(data.createdAt) ?? '',
          };
        }),
      ),
    onError,
  );
}

export async function markNotificationRead(c: DataContext, id: string): Promise<void> {
  await updateDoc(doc(inbox(c, c.uid), id), { read: true });
}

export async function markAllNotificationsRead(c: DataContext, ids: string[]): Promise<void> {
  for (let i = 0; i < ids.length; i += BATCH_LIMIT) {
    const batch = writeBatch(c.db);
    ids.slice(i, i + BATCH_LIMIT).forEach((id) => batch.update(doc(inbox(c, c.uid), id), { read: true }));
    await batch.commit();
  }
}

/**
 * Writes one notification to each recipient's inbox. The sender must be staff in `orgId` and each recipient
 * must be a member of it; the rules refuse anything else. Nobody is sent a notification for their own action.
 */
export async function notifyPeople(
  c: DataContext,
  recipients: string[],
  note: { orgId: string; type: NotificationType; title: string; body: string; link: string },
): Promise<number> {
  const targets = [...new Set(recipients)].filter((uid) => uid && uid !== c.uid);
  const values = {
    orgId: note.orgId,
    type: note.type,
    title: clipText(note.title, NOTIFICATION_TITLE_MAX),
    body: clipText(note.body, NOTIFICATION_BODY_MAX),
    link: clipText(note.link, NOTIFICATION_LINK_MAX),
    actorId: c.uid,
    read: false,
  };
  let sent = 0;
  for (let i = 0; i < targets.length; i += BATCH_LIMIT) {
    const batch: WriteBatch = writeBatch(c.db);
    for (const uid of targets.slice(i, i + BATCH_LIMIT)) {
      batch.set(doc(inbox(c, uid)), { ...values, createdAt: serverTimestamp() });
      sent += 1;
    }
    await batch.commit();
  }
  return sent;
}
