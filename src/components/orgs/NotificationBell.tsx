import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import * as n from '@/data/notificationsRepo';
import { useDataContext, useMyInvites, useNotifications } from '@/hooks/useOrgs';
import { toast } from '@/hooks/use-toast';
import { unreadCount } from '@/lib/notifications';
import { ROLE_LABEL } from '@/lib/orgLogic';
import { cn } from '@/lib/utils';
import { friendly, shortDate } from './format';

/**
 * The bell in an organization's header and on the Organizations page: the newest notifications for the signed-in
 * person, unread first, and the invitations waiting for them. Invitations are accepted or declined on the
 * Organizations page, so the bell links there.
 */
export default function NotificationBell() {
  const c = useDataContext();
  const navigate = useNavigate();
  const { data: items, error } = useNotifications();
  const invites = useMyInvites();
  const pending = invites.data;
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const unread = unreadCount(items);
  const total = unread + pending.length;

  const labelParts: string[] = [];
  if (unread > 0) labelParts.push(`${unread} unread`);
  if (pending.length > 0) labelParts.push(`${pending.length} ${pending.length === 1 ? 'invitation' : 'invitations'}`);

  // Close on a click outside the panel, and on Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (panel.current && !panel.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const fail = (title: string) => (e: unknown) => toast({ title, description: friendly(e), variant: 'destructive' });

  const openItem = async (item: n.AppNotification) => {
    if (!c) return;
    setOpen(false);
    if (!item.read) {
      try {
        await n.markNotificationRead(c, item.id);
      } catch (e) {
        fail('Could not mark it as read')(e);
      }
    }
    if (item.link.startsWith('/orgs/')) navigate(item.link);
  };

  const openInvitations = () => {
    setOpen(false);
    navigate('/orgs');
  };

  const markAll = async () => {
    if (!c) return;
    const ids = items.filter((i) => !i.read).map((i) => i.id);
    if (ids.length === 0) return;
    try {
      await n.markAllNotificationsRead(c, ids);
    } catch (e) {
      fail('Could not mark them as read')(e);
    }
  };

  return (
    <div className="relative" ref={panel}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={labelParts.length > 0 ? `Notifications, ${labelParts.join(', ')}` : 'Notifications'}
        aria-haspopup="true"
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
      >
        <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
        {total > 0 && (
          <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#c02650] px-1 text-[10px] font-semibold text-white">
            {total > 9 ? '9+' : total}
          </span>
        )}
      </button>

      {open && (
        <div role="region" aria-label="Notifications" className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-white/10 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-white/10">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">Notifications</p>
            {unread > 0 && (
              <button type="button" onClick={markAll} className="inline-flex items-center gap-1 text-[12px] font-medium text-[#5b3a94] hover:underline dark:text-[#c4a6ee]">
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" /> Mark all read
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {invites.error && (
              <p role="alert" className="px-4 py-3 text-sm text-[#c02650] dark:text-[#ff8aa0]">Could not load invitations. {friendly(invites.error)}</p>
            )}
            {pending.length > 0 && (
              <section aria-label="Invitations" className="border-b border-slate-200 dark:border-white/10">
                <p className="px-4 pt-3 text-[12px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Invitations</p>
                <ul className="divide-y divide-slate-100 dark:divide-white/5">
                  {pending.map((inv) => (
                    <li key={inv.id}>
                      <button type="button" onClick={openInvitations} className="flex w-full flex-col gap-0.5 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-white/5">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">Join {inv.orgName || 'an organization'}</span>
                        <span className="text-[13px] text-slate-500 dark:text-slate-400">
                          As {ROLE_LABEL[inv.role]}{inv.invitedByName ? ` · invited by ${inv.invitedByName}` : ''}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {error ? (
              <p role="alert" className="px-4 py-6 text-sm text-[#c02650] dark:text-[#ff8aa0]">Could not load notifications. {friendly(error)}</p>
            ) : items.length > 0 ? (
              <ul className="divide-y divide-slate-100 dark:divide-white/5">
                {items.map((item) => (
                  <li key={item.id}>
                    <button type="button" onClick={() => openItem(item)} className={cn('flex w-full flex-col gap-0.5 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-white/5', !item.read && 'bg-[#7a54b8]/5')}>
                      <span className={cn('text-sm', item.read ? 'text-slate-600 dark:text-slate-300' : 'font-semibold text-slate-900 dark:text-white')}>
                        {!item.read && <span className="sr-only">Unread: </span>}
                        {item.title}
                      </span>
                      {item.body && <span className="truncate text-[13px] text-slate-500 dark:text-slate-400">{item.body}</span>}
                      {item.createdAt && <span className="text-[12px] text-slate-400">{shortDate(item.createdAt)}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            ) : pending.length === 0 ? (
              <p className="px-4 py-6 text-sm text-slate-500 dark:text-slate-400">No notifications yet. Tasks assigned to you will show up here.</p>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
