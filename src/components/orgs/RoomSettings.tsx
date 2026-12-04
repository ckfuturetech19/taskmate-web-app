import { useEffect, useState } from 'react';
import { Crown, LogOut, Trash2, UserMinus, UserPlus } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { btnPrimary, btnSecondary, inputCls } from '@/components/app/kit';
import { toast } from '@/hooks/use-toast';
import { useDataContext } from '@/hooks/useOrgs';
import { useRoomPeople } from '@/hooks/useChat';
import * as chat from '@/data/orgsChat';
import type { Room } from '@/data/orgsChat';
import type { OrgRole } from '@/data/orgsRepo';
import { canManageRoom, ROOM_KIND_LABEL, roleFitsRoom, roomNameProblem } from '@/lib/orgChat';
import { useOrg } from './orgContext';
import { Avatar, Field, RoleBadge, select } from './shared';
import { friendly } from './format';

interface Props {
  room: Room;
  open: boolean;
  onClose: () => void;
  /** Called when the person has left the room or the room is gone. */
  onGone: () => void;
}

const dangerBtn =
  'inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 px-3 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10';
const quietBtn =
  'inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[12px] font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-white/10';

/**
 * The room's people and settings. The owner adds and removes people and can hand the room to a member; an owner or
 * admin of the organization can rename, hand over and delete the room. The rules check each of these.
 */
export default function RoomSettings({ room, open, onClose, onGone }: Props) {
  const { orgId, uid, role, members } = useOrg();
  const c = useDataContext();
  const people = useRoomPeople(orgId, room.id);
  const manage = canManageRoom(room, uid, role);
  const isOwner = room.ownerId === uid;
  const [name, setName] = useState(room.name);
  const [addUid, setAddUid] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setName(room.name);
  }, [room.name]);

  const seated = new Set(people.data.map((p) => p.uid));
  const candidates = members.filter((m) => !seated.has(m.uid) && roleFitsRoom(room.kind, m.role));

  /** Runs one change, reports it, and says whether it went through. */
  const run = async (work: () => Promise<unknown>, done: string): Promise<boolean> => {
    if (!c || busy) return false;
    setBusy(true);
    try {
      await work();
      toast({ title: done });
      return true;
    } catch (e) {
      toast({ title: 'Not done', description: friendly(e), variant: 'destructive' });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveName = () => {
    const problem = roomNameProblem(name);
    if (problem) {
      toast({ title: 'Not renamed', description: problem, variant: 'destructive' });
      return;
    }
    if (c) void run(() => chat.renameRoom(c, orgId, room.id, name), 'Room renamed');
  };

  const add = async () => {
    const m = members.find((x) => x.uid === addUid);
    if (!c || !m) return;
    if (await run(() => chat.addRoomPerson(c, orgId, room.id, { uid: m.uid, role: m.role, displayName: m.displayName }), `${m.displayName} added`)) {
      setAddUid('');
    }
  };

  const remove = (p: { uid: string; displayName: string }) => {
    if (!c || !window.confirm(`Remove ${p.displayName} from ${room.name}?`)) return;
    void run(() => chat.removeRoomPerson(c, orgId, room.id, p.uid), `${p.displayName} removed`);
  };

  const hand = (p: { uid: string; displayName: string }) => {
    if (!c || !window.confirm(`Make ${p.displayName} the owner of ${room.name}? You will no longer add or remove people.`)) return;
    void run(() => chat.transferRoom(c, orgId, room.id, p.uid), `${p.displayName} is the owner now`);
  };

  const leave = async () => {
    if (!c || !window.confirm(`Leave ${room.name}? You will no longer see its messages.`)) return;
    if (await run(() => chat.removeRoomPerson(c, orgId, room.id, uid), 'You left the room')) onGone();
  };

  const destroy = async () => {
    if (!c || !window.confirm(`Delete ${room.name}? Its messages and files are removed for everyone and cannot be restored.`)) return;
    if (await run(() => chat.deleteRoom(c, orgId, room.id), 'Room deleted')) onGone();
  };

  const me = people.data.find((p) => p.uid === uid);

  return (
    <Sheet open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{room.name}</SheetTitle>
          <SheetDescription>{ROOM_KIND_LABEL[room.kind]} room</SheetDescription>
        </SheetHeader>

        <div className="mt-5 space-y-6">
          {manage && (
            <section aria-labelledby="room-name-heading" className="space-y-2">
              <h3 id="room-name-heading" className="text-[13px] font-semibold text-slate-900 dark:text-white">Name</h3>
              <div className="flex gap-2">
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} aria-label="Room name" className={inputCls} />
                <button type="button" className={btnSecondary} onClick={saveName} disabled={busy || name.trim() === room.name}>Save</button>
              </div>
            </section>
          )}

          <section aria-labelledby="room-people-heading" className="space-y-2">
            <h3 id="room-people-heading" className="text-[13px] font-semibold text-slate-900 dark:text-white">
              People ({people.data.length})
            </h3>
            <ul className="divide-y divide-slate-100 dark:divide-white/10">
              {people.data.map((p) => {
                const owner = p.uid === room.ownerId;
                return (
                  <li key={p.uid} className="flex flex-wrap items-center gap-3 py-2.5">
                    <Avatar name={p.displayName} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                        {p.displayName} {p.uid === uid && <span className="text-slate-400">(you)</span>}
                      </p>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <RoleBadge role={p.role as OrgRole} />
                        {owner && <span className="text-[11px] font-semibold text-[#7a54b8]">Owner</span>}
                      </div>
                    </div>
                    <div className="flex flex-wrap justify-end gap-1">
                      {manage && !owner && (
                        <button type="button" className={quietBtn} onClick={() => hand(p)} disabled={busy}>
                          <Crown className="h-3.5 w-3.5" /> Make owner
                        </button>
                      )}
                      {isOwner && !owner && (
                        <button type="button" className={quietBtn} onClick={() => remove(p)} disabled={busy} aria-label={`Remove ${p.displayName}`}>
                          <UserMinus className="h-3.5 w-3.5" /> Remove
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {me && !isOwner && (
            <section className="space-y-2">
              <button type="button" className={dangerBtn} onClick={() => void leave()} disabled={busy}>
                <LogOut className="h-4 w-4" /> Leave room
              </button>
            </section>
          )}
          {me && isOwner && (
            <p className="text-[12px] text-slate-500 dark:text-slate-400">
              You own this room. Make someone else the owner before you leave it.
            </p>
          )}

          {isOwner && (
            <section aria-labelledby="room-add-heading" className="space-y-2">
              <h3 id="room-add-heading" className="text-[13px] font-semibold text-slate-900 dark:text-white">Add a person</h3>
              {candidates.length === 0 ? (
                <p className="text-[12px] text-slate-500 dark:text-slate-400">Everyone who can join this room is already in it.</p>
              ) : (
                <Field id="room-add" text="Person">
                  <div className="flex gap-2">
                    <select id="room-add" value={addUid} onChange={(e) => setAddUid(e.target.value)} className={select}>
                      <option value="">Choose a person</option>
                      {candidates.map((m) => (
                        <option key={m.uid} value={m.uid}>{m.displayName}</option>
                      ))}
                    </select>
                    <button type="button" className={btnPrimary} onClick={() => void add()} disabled={!addUid || busy}>
                      <UserPlus className="h-4 w-4" /> Add
                    </button>
                  </div>
                </Field>
              )}
            </section>
          )}

          {manage && (
            <section className="border-t border-slate-200 pt-5 dark:border-white/10">
              <button type="button" className={dangerBtn} onClick={() => void destroy()} disabled={busy}>
                <Trash2 className="h-4 w-4" /> Delete room
              </button>
            </section>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
