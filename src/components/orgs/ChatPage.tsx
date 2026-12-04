import { useState } from 'react';
import { MessagesSquare, Plus } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { EmptyState, Panel, PanelHeader, btnPrimary } from '@/components/app/kit';
import { useMyRooms } from '@/hooks/useChat';
import { canStartRoom, groupRooms, ROOM_KINDS } from '@/lib/orgChat';
import { cn } from '@/lib/utils';
import { dateTime } from './format';
import NewRoomDialog from './NewRoomDialog';
import { useOrgPro } from './PlanNotes';
import RoomSettings from './RoomSettings';
import RoomView from './RoomView';
import { useOrg } from './orgContext';
import { Failed, LoadingRows } from './shared';

/**
 * Chat: the rooms you hold a seat in, grouped by kind, and the open room. On a small screen the list and the room
 * take turns; on a wide one they sit side by side.
 */
export default function ChatPage() {
  const pro = useOrgPro();
  const { orgId, role } = useOrg();
  const rooms = useMyRooms(orgId);
  // The open room lives in the address (?room=…), so a push that links to a room opens it.
  const [params, setParams] = useSearchParams();
  const selected = params.get('room');
  const setSelected = (id: string | null) => setParams(id ? { room: id } : {}, { replace: true });
  const [creating, setCreating] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const room = rooms.data.find((r) => r.id === selected) ?? null;
  const canStart = ROOM_KINDS.some((k) => canStartRoom(k, role));
  const groups = groupRooms(rooms.data);

  return (
    <div className="grid gap-4 md:grid-cols-[17rem_minmax(0,1fr)]">
      <Panel className={cn('self-start', room && 'hidden md:block')}>
        <PanelHeader
          title="Rooms"
          action={canStart && pro ? (
            <button type="button" onClick={() => setCreating(true)} className={btnPrimary}>
              <Plus className="h-4 w-4" /> New room
            </button>
          ) : undefined}
        />
        {rooms.loading && <LoadingRows rows={4} />}
        {rooms.error && <Failed error={rooms.error} />}
        {!rooms.loading && !rooms.error && groups.length === 0 && (
          <EmptyState
            icon={MessagesSquare}
            title="No rooms yet"
            body={canStart ? 'Start a room for your team, a project or leadership.' : 'You will see the rooms you are added to here.'}
          />
        )}
        {groups.map((g) => (
          <section key={g.kind} aria-label={g.label} className="mt-3">
            <h3 className="px-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{g.label}</h3>
            <ul className="mt-1 space-y-0.5">
              {g.rooms.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(r.id)}
                    aria-current={r.id === selected ? 'true' : undefined}
                    className={cn(
                      'w-full rounded-lg px-2 py-2 text-left transition-colors',
                      r.id === selected ? 'bg-[#7a54b8]/10 text-[#5b3a94] dark:text-[#c4a6ee]' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5',
                    )}
                  >
                    <span className="block truncate text-sm font-medium">{r.name}</span>
                    <span className="block truncate text-[12px] text-slate-500 dark:text-slate-400">
                      {r.lastMessageAt ? `${dateTime(r.lastMessageAt)} · ${r.lastMessageText}` : 'No messages yet'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </Panel>

      <section className={cn('min-w-0', !room && 'hidden md:block')}>
        {room ? (
          <RoomView key={room.id} room={room} onBack={() => setSelected(null)} onSettings={() => setSettingsOpen(true)} />
        ) : (
          <EmptyState icon={MessagesSquare} title="Pick a room" body="Choose a room on the left to read and send messages." />
        )}
      </section>

      {room && (
        <RoomSettings
          key={room.id}
          room={room}
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          onGone={() => {
            setSettingsOpen(false);
            setSelected(null);
          }}
        />
      )}
      <NewRoomDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(id) => {
          setCreating(false);
          setSelected(id);
        }}
      />
    </div>
  );
}
