import { describe, expect, it } from 'vitest';
import {
  CHAT_FILE_MAX_BYTES,
  MESSAGE_MAX,
  canManageRoom,
  canStartRoom,
  chatFileProblem,
  chatStoragePath,
  groupRooms,
  messageProblem,
  previewOf,
  reactionChange,
  reactionCounts,
  roleFitsRoom,
  roomNameProblem,
  storageSafeName,
} from './orgChat';

const png = { name: 'plan.png', size: 2048, type: 'image/png' };

describe('who holds a seat in a room', () => {
  it('leadership rooms take owners, admins, HR and managers only', () => {
    expect(['owner', 'admin', 'hr', 'manager'].every((r) => roleFitsRoom('leadership', r))).toBe(true);
    expect(roleFitsRoom('leadership', 'member')).toBe(false);
    expect(roleFitsRoom('leadership', 'guest')).toBe(false);
  });

  it('organization rooms take staff, not guests', () => {
    expect(roleFitsRoom('org', 'member')).toBe(true);
    expect(roleFitsRoom('org', 'guest')).toBe(false);
  });

  it('project rooms take anyone with a role in the organization', () => {
    expect(roleFitsRoom('project', 'guest')).toBe(true);
    expect(roleFitsRoom('project', '')).toBe(false);
  });

  it('only owners and admins start leadership rooms', () => {
    expect(canStartRoom('leadership', 'owner')).toBe(true);
    expect(canStartRoom('leadership', 'admin')).toBe(true);
    expect(canStartRoom('leadership', 'manager')).toBe(false);
  });

  it('a room is managed by its owner, or by an owner or admin of the organization', () => {
    const room = { ownerId: 'u1' };
    expect(canManageRoom(room, 'u1', 'member')).toBe(true);
    expect(canManageRoom(room, 'u2', 'admin')).toBe(true);
    expect(canManageRoom(room, 'u2', 'manager')).toBe(false);
  });
});

describe('room names', () => {
  it('needs a name of up to 80 characters', () => {
    expect(roomNameProblem('   ')).toMatch(/name/);
    expect(roomNameProblem('x'.repeat(81))).toMatch(/80/);
    expect(roomNameProblem('  Launch  ')).toBeNull();
  });
});

describe('files in chat', () => {
  it('accepts images, PDFs and plain text up to 10 MB', () => {
    expect(chatFileProblem(png)).toBeNull();
    expect(chatFileProblem({ name: 'a.pdf', size: 10, type: 'application/pdf' })).toBeNull();
    expect(chatFileProblem({ name: 'a.txt', size: 10, type: 'text/plain' })).toBeNull();
    expect(chatFileProblem({ name: 'a.png', size: CHAT_FILE_MAX_BYTES, type: 'image/png' })).toBeNull();
  });

  it('refuses empty files, files over the limit, and types the rules do not allow', () => {
    expect(chatFileProblem({ ...png, size: 0 })).toMatch(/empty/);
    expect(chatFileProblem({ ...png, size: CHAT_FILE_MAX_BYTES + 1 })).toMatch(/10 MB/);
    expect(chatFileProblem({ name: 'a.svg', size: 10, type: 'image/svg+xml' })).toMatch(/not allowed/);
    expect(chatFileProblem({ name: 'a.docx', size: 10, type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })).toMatch(/not allowed/);
    expect(chatFileProblem({ name: '  ', size: 10, type: 'image/png' })).toMatch(/name/);
  });

  it('a message needs text or a file, and up to 4000 characters and 10 files', () => {
    expect(messageProblem('   ', [])).toMatch(/Write a message/);
    expect(messageProblem('', [png])).toBeNull();
    expect(messageProblem('x'.repeat(MESSAGE_MAX + 1), [])).toMatch(/4000/);
    expect(messageProblem('hi', Array.from({ length: 11 }, () => png))).toMatch(/10 files/);
    expect(messageProblem('hi', [{ ...png, type: 'application/zip' }])).toMatch(/not allowed/);
  });

  it('keeps storage paths inside the room and strips characters that are unsafe in a path', () => {
    expect(storageSafeName('../../etc/pass\nwd.txt')).toBe('.._.._etc_pass_wd.txt');
    expect(storageSafeName('   ')).toBe('file');
    expect(storageSafeName('x'.repeat(200))).toHaveLength(100);
    expect(chatStoragePath('o1', 'r1', 'm1', 'a1', 'plan/v2.png')).toBe('organizations/o1/rooms/r1/m1/a1-plan_v2.png');
  });
});

describe('room list previews and reactions', () => {
  it('previews the text, or the file name, in one line', () => {
    expect(previewOf('  hello\n there ', [])).toBe('hello there');
    expect(previewOf('', [{ name: 'plan.pdf' }])).toBe('File: plan.pdf');
    expect(previewOf('', [{ name: 'a' }, { name: 'b' }])).toBe('2 files');
    expect(previewOf('x'.repeat(300), [])).toHaveLength(140);
  });

  it('picking the reaction you already have removes it; any other pick sets it', () => {
    expect(reactionChange(undefined, '👍')).toBe('👍');
    expect(reactionChange('👍', '👍')).toBeNull();
    expect(reactionChange('👍', '🎉')).toBe('🎉');
  });

  it('counts reactions per emoji, most used first, and marks your own', () => {
    const counts = reactionCounts({ a: '👍', b: '🎉', c: '👍', d: 7 }, 'b');
    expect(counts).toEqual([
      { emoji: '👍', count: 2, mine: false },
      { emoji: '🎉', count: 1, mine: true },
    ]);
    expect(reactionCounts({}, 'a')).toEqual([]);
  });
});

describe('grouping the room list', () => {
  it('lists organization rooms, then project rooms, then leadership rooms, each sorted by name', () => {
    const groups = groupRooms([
      { kind: 'leadership' as const, name: 'Board' },
      { kind: 'project' as const, name: 'Zeta' },
      { kind: 'org' as const, name: 'Everyone' },
      { kind: 'project' as const, name: 'Alpha' },
    ]);
    expect(groups.map((g) => g.label)).toEqual(['Organization', 'Projects', 'Leadership']);
    expect(groups[1].rooms.map((r) => r.name)).toEqual(['Alpha', 'Zeta']);
  });
});
