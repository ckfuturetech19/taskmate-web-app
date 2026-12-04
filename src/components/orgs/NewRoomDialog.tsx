import { useState, type FormEvent } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { btnPrimary, btnSecondary, inputCls } from '@/components/app/kit';
import { toast } from '@/hooks/use-toast';
import { useDataContext, useProjects } from '@/hooks/useOrgs';
import * as chat from '@/data/orgsChat';
import { canStartRoom, ROOM_KIND_LABEL, ROOM_KINDS, roomNameProblem, type RoomKind } from '@/lib/orgChat';
import { useOrg } from './orgContext';
import { Field, select } from './shared';
import { friendly } from './format';

const KIND_HELP: Record<RoomKind, string> = {
  org: 'For everyone on the staff. You add the people who should be in it.',
  project: 'For one project. Only people who can see the project can join.',
  leadership: 'For owners, admins, HR and managers. Only owners and admins can start one.',
};

/** Starts a room. You become its owner and its first person; add the others from the room's settings. */
export default function NewRoomDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (roomId: string) => void }) {
  const { orgId, role, uid, staff, members } = useOrg();
  const c = useDataContext();
  const projects = useProjects(orgId, staff);
  const kinds = ROOM_KINDS.filter((k) => canStartRoom(k, role));
  const [kind, setKind] = useState<RoomKind>(kinds[0] ?? 'org');
  const [name, setName] = useState('');
  const [projectId, setProjectId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setName('');
    setProjectId('');
    setError(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!c || busy) return;
    const problem = roomNameProblem(name) ?? (kind === 'project' && !projectId ? 'Choose the project this room is for.' : null);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const me = members.find((m) => m.uid === uid);
      const id = await chat.createRoom(c, orgId, {
        kind,
        name,
        projectId: kind === 'project' ? projectId : null,
        role,
        displayName: me?.displayName ?? 'Member',
      });
      toast({ title: 'Room created' });
      reset();
      onCreated(id);
    } catch (err) {
      setError(friendly(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) { reset(); onClose(); } }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogTitle className="text-lg font-semibold">New room</DialogTitle>
        <DialogDescription className="text-sm text-slate-500 dark:text-slate-400">Messages in a room are read only by the people in it.</DialogDescription>
        <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
          <fieldset className="space-y-2">
            <legend className="text-[12px] font-medium text-slate-600 dark:text-slate-400">Kind of room</legend>
            {kinds.map((k) => (
              <label key={k} className="flex cursor-pointer gap-3 rounded-lg border border-slate-200 p-3 has-[:checked]:border-[#7a54b8] dark:border-white/10">
                <input type="radio" name="room-kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="mt-1 accent-[#7a54b8]" />
                <span>
                  <span className="block text-sm font-medium text-slate-900 dark:text-white">{ROOM_KIND_LABEL[k]}</span>
                  <span className="block text-[12px] text-slate-500 dark:text-slate-400">{KIND_HELP[k]}</span>
                </span>
              </label>
            ))}
          </fieldset>

          {kind === 'project' && (
            <Field id="room-project" text="Project">
              <select id="room-project" value={projectId} onChange={(e) => setProjectId(e.target.value)} className={select}>
                <option value="">Choose a project</option>
                {projects.data.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </Field>
          )}

          <Field id="room-name" text="Name">
            <input id="room-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="For example, Launch week" className={inputCls} />
          </Field>

          {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={btnSecondary} onClick={() => { reset(); onClose(); }}>Cancel</button>
            <button type="submit" className={btnPrimary} disabled={busy}>{busy ? 'Creating…' : 'Create room'}</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
