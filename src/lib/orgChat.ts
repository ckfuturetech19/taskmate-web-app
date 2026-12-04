/**
 * Chat rooms in an organization: who may hold a seat in which room, what a message may contain, how files are
 * named in Storage, and how reactions change. Pure functions, so the limits can be unit tested.
 *
 * The same limits are enforced by ../taskmate/firestore.rules and ../taskmate/storage.rules. These checks only
 * give the person a clear message before anything is sent; the rules are what actually protects the data.
 */

export const ROOM_KINDS = ['org', 'project', 'leadership'] as const;
export type RoomKind = (typeof ROOM_KINDS)[number];

export const ROOM_KIND_LABEL: Record<RoomKind, string> = {
  org: 'Organization',
  project: 'Projects',
  leadership: 'Leadership',
};

export const ROOM_NAME_MAX = 80;
export const MESSAGE_MAX = 4000;
export const MESSAGE_FILES_MAX = 10;
export const PREVIEW_MAX = 140;
export const CHAT_FILE_MAX_BYTES = 10 * 1024 * 1024;

/** File types a chat message may carry, by content type. Matches storage.rules for rooms. */
export const CHAT_FILE_TYPES: Record<string, string> = {
  'image/png': 'PNG image',
  'image/jpeg': 'JPEG image',
  'image/gif': 'GIF image',
  'image/webp': 'WebP image',
  'application/pdf': 'PDF',
  'text/plain': 'Text',
};

/** The reactions offered on a message. One reaction per person per message: choosing another one replaces it. */
export const REACTIONS = ['👍', '❤️', '😂', '🎉', '😮', '😢'] as const;
export const REACTION_MAX = 16;

/** The organization roles that may hold a seat in a room of each kind (mirrors roleFitsRoom in firestore.rules). */
export function roleFitsRoom(kind: RoomKind, role: string): boolean {
  if (kind === 'leadership') return ['owner', 'admin', 'hr', 'manager'].includes(role);
  if (kind === 'org') return ['owner', 'admin', 'hr', 'manager', 'member'].includes(role);
  return role !== '';
}

/** Who may start a room of this kind. Leadership rooms are for owners and admins; a project room needs a seat in the organization. */
export function canStartRoom(kind: RoomKind, role: string): boolean {
  if (kind === 'leadership') return role === 'owner' || role === 'admin';
  if (kind === 'org') return ['owner', 'admin', 'hr', 'manager', 'member'].includes(role);
  return role !== '';
}

/** The room's owner, and owners and admins of the organization, may rename, hand over and delete a room. */
export function canManageRoom(room: { ownerId: string }, uid: string, orgRole: string): boolean {
  return room.ownerId === uid || orgRole === 'owner' || orgRole === 'admin';
}

/** Why a room cannot be named this way, or null when it can. */
export function roomNameProblem(raw: string): string | null {
  const name = raw.trim();
  if (!name) return 'Give the room a name.';
  if (name.length > ROOM_NAME_MAX) return `Room names can be ${ROOM_NAME_MAX} characters at most.`;
  return null;
}

/** Why a file cannot be attached to a message, or null when it can. */
export function chatFileProblem(file: { name: string; size: number; type: string }): string | null {
  if (!file.name.trim()) return 'The file needs a name.';
  if (!(file.size > 0)) return 'The file is empty.';
  if (file.size > CHAT_FILE_MAX_BYTES) return `Files can be up to ${CHAT_FILE_MAX_BYTES / (1024 * 1024)} MB.`;
  if (!Object.prototype.hasOwnProperty.call(CHAT_FILE_TYPES, file.type)) {
    return 'That file type is not allowed in chat. Use an image, a PDF or plain text.';
  }
  return null;
}

/** Why a message cannot be sent, or null when it can. A message needs text, a file, or both. */
export function messageProblem(body: string, files: Array<{ name: string; size: number; type: string }>): string | null {
  const text = body.trim();
  if (!text && files.length === 0) return 'Write a message or attach a file.';
  if (text.length > MESSAGE_MAX) return `Messages can be ${MESSAGE_MAX} characters at most.`;
  if (files.length > MESSAGE_FILES_MAX) return `Attach ${MESSAGE_FILES_MAX} files at most.`;
  for (const f of files) {
    const problem = chatFileProblem(f);
    if (problem) return problem;
  }
  return null;
}

/** A file name safe to use in a storage path: no slashes or control characters, at most 100 characters. */
export function storageSafeName(name: string): string {
  // eslint-disable-next-line no-control-regex
  const cleaned = name.replace(/[\\/\u0000-\u001f]/g, '_').replace(/\s+/g, ' ').trim();
  return (cleaned || 'file').slice(0, 100);
}

/** Where a chat file is stored: under its room and message, so the rules can check the room. */
export function chatStoragePath(orgId: string, roomId: string, messageId: string, fileId: string, name: string): string {
  return `organizations/${orgId}/rooms/${roomId}/${messageId}/${fileId}-${storageSafeName(name)}`;
}

/** The line the room list shows for the last message. */
export function previewOf(body: string, files: Array<{ name: string }>): string {
  const text = body.trim().replace(/\s+/g, ' ');
  const line = text || (files.length === 1 ? `File: ${files[0].name}` : `${files.length} files`);
  return line.slice(0, PREVIEW_MAX);
}

/**
 * The value to store for a reaction after the person picks `emoji`: picking the reaction they already have
 * removes it (null), any other pick sets it.
 */
export function reactionChange(current: string | undefined, emoji: string): string | null {
  return current === emoji ? null : emoji;
}

/** Reaction counts for one message, most used first. `mine` marks the reaction this person has set. */
export function reactionCounts(reactions: Record<string, unknown>, uid: string): Array<{ emoji: string; count: number; mine: boolean }> {
  const counts = new Map<string, number>();
  for (const value of Object.values(reactions ?? {})) {
    if (typeof value !== 'string' || value === '') continue;
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  const mine = typeof reactions?.[uid] === 'string' ? (reactions[uid] as string) : null;
  return [...counts]
    .map(([emoji, count]) => ({ emoji, count, mine: mine === emoji }))
    .sort((a, b) => b.count - a.count || a.emoji.localeCompare(b.emoji));
}

/** Rooms grouped for the list, in the order the app shows the kinds. Empty groups are left out. */
export function groupRooms<T extends { kind: RoomKind; name: string }>(rooms: T[]): Array<{ kind: RoomKind; label: string; rooms: T[] }> {
  return ROOM_KINDS.map((kind) => ({
    kind,
    label: ROOM_KIND_LABEL[kind],
    rooms: rooms.filter((r) => r.kind === kind).sort((a, b) => a.name.localeCompare(b.name)),
  })).filter((group) => group.rooms.length > 0);
}
