import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import AppLayout from '@/components/app/AppLayout';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/components/ui/sonner';
import { useAuth } from '@/contexts/AuthContext';
import TasksPane from '@/components/calendar/TasksPane';
import BookingScheduleDialog from '@/components/calendar/BookingScheduleDialog';
import { subscribeSchedules } from '@/data/bookingRepo';
import type { BookingSchedule } from '@/types/booking';
import { useTaskData } from '@/hooks/useTaskData';
import { db } from '@/lib/firebase';
import { createTask, deleteTask, updateTask } from '@/data/repos';
import {
  AUTO_SYNC_AFTER_MS,
  callGoogleFunction,
  fetchGoogleEvents,
  watchGoogleSyncStatus,
  type GoogleMirrorEvent,
  type GoogleSyncStatus,
} from '@/data/googleCalendar';
import {
  PRIMARY_CALENDAR_ID,
  StaleWriteError,
  canEditCalendar,
  registerEmail,
  setCalendarHidden,
  subscribeCalendars,
  subscribeEvents,
  subscribeInvitedEvent,
  subscribeInvites,
  setInviteHidden,
  setRsvp,
  subscribeGuests,
  subscribeOwnReply,
  fetchGuests,
  addGuestAsInvitee,
  type InviteRef,
  updateCalendar,
  type CalendarRecord,
  type SharedRead,
} from '@/data/calendarRepo';
import { changeOccurrence, createFromDraft, duplicateEvent, removeOccurrence, saveSeries, type Undo } from '@/data/calendarOccurrences';
import { downloadAllCalendars, downloadCalendar } from '@/data/calendarTransfer';
import { CreateCalendarDialog, ImportCalendarDialog, type ImportTarget } from '@/components/calendar/CalendarDialogs';
import EventDialog, { type DialogState, type EventValues } from '@/components/calendar/EventDialog';
import CalendarSidebar from '@/components/calendar/CalendarSidebar';
import WorldClock from '@/components/calendar/WorldClock';
import CalendarToolbar from '@/components/calendar/CalendarToolbar';
import DayPopup, { type PopupAnchor } from '@/components/calendar/DayPopup';
import EventContextMenu from '@/components/calendar/EventContextMenu';
import EventDetails from '@/components/calendar/EventDetails';
import EventEditor, { type BusyBlock } from '@/components/calendar/EventEditor';
import GoToDateDialog from '@/components/calendar/GoToDateDialog';
import KeyboardShortcutsDialog from '@/components/calendar/KeyboardShortcutsDialog';
import AppearanceDialog from '@/components/calendar/AppearanceDialog';
import PrintPreviewDialog from '@/components/calendar/PrintPreviewDialog';
import NotificationPrompt from '@/components/calendar/NotificationPrompt';
import SearchScreen from '@/components/calendar/SearchScreen';
import SettingsScreen from '@/components/calendar/SettingsScreen';
import TrashScreen from '@/components/calendar/TrashScreen';
import MonthView from '@/components/calendar/MonthView';
import QuickCreate, { type QuickCreateEntry } from '@/components/calendar/QuickCreate';
import RightRail, { type RailPanel } from '@/components/calendar/RightRail';
import ScheduleView from '@/components/calendar/ScheduleView';
import ScopeDialog, { type ScopeAction } from '@/components/calendar/ScopeDialog';
import TimeGrid from '@/components/calendar/TimeGrid';
import TimeZoneDialog from '@/components/calendar/TimeZoneDialog';
import YearView from '@/components/calendar/YearView';
import { useCalendarKeys } from '@/components/calendar/useCalendarKeys';
import { buildItems, draftItem, type CalendarItem } from '@/lib/calendarItems';
import { CalendarDisplayContext, displayFromPrefs, useCalendarPrefs } from '@/lib/calendarPrefs';
import { defaultStart, draftFromEvent, draftSpan, draftToInput, isDirty, moveDraft, newDraft, type EventDraft } from '@/lib/calendarDraft';
import { taskFieldsFromDraft, taskSeedFromDraft } from '@/lib/taskDraft';
import { useTaskLists } from '@/hooks/useTaskLists';
import { calendarKey, defaultTimeZone, exceptionMap, expandEvent, type CalendarEvent, type Guest, type GuestResponse, type Occurrence } from '@/lib/calendarEvents';
import { useReminderAlerts } from '@/lib/calendarReminders';
import type { Scope } from '@/lib/calendarSeries';
import { SCHEDULE_PAGE_DAYS, formatRangeTitle, isSameDay, shiftAnchor, startOfDay, visibleRange } from '@/lib/calendarUtils';
import type { Task } from '@/types/task';

const SCHEDULE_MAX_DAYS = 365;

type Stage = 'quick' | 'full';

/** The one event being created or edited. The draft is the working copy; `event` is the stored version it started from. */
interface Session {
  mode: 'create' | 'edit';
  stage: Stage;
  entry: QuickCreateEntry;
  draft: EventDraft;
  original: EventDraft | null;
  event: CalendarEvent | null;
  occurrence: Occurrence | null;
  rect: PopupAnchor | null;
  saving: boolean;
  error: string | null;
}

interface UndoEntry {
  label: string;
  undo: Undo;
}

/** A clock that ticks, so the red current-time line moves. */
function useNow(intervalMs: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

const anchorAt = (x: number, y: number): PopupAnchor => ({ top: y, bottom: y, left: x, right: x });
const whenText = (d: Date) => d.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong. Try again.');

const CalendarPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const uid = user?.uid ?? null;
  const { tasks, isLoading } = useTaskData(uid);
  const taskLists = useTaskLists(uid);
  const [prefs, setPrefs] = useCalendarPrefs();
  /** Which screen fills the area: the calendar, or Search, Settings or Trash. */
  const [screen, setScreen] = useState<'calendar' | 'search' | 'settings' | 'trash'>('calendar');
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const notifySupported = typeof window !== 'undefined' && 'Notification' in window;
  const [permission, setPermission] = useState<NotificationPermission | null>(() => (notifySupported ? Notification.permission : null));
  const askNotifications = () => {
    if (!notifySupported) return;
    void Notification.requestPermission().then(setPermission).catch(() => undefined);
  };
  const { view } = prefs;
  const now = useNow(30_000);

  const [anchor, setAnchor] = useState(() => startOfDay(new Date()));
  const [scheduleDays, setScheduleDays] = useState(SCHEDULE_PAGE_DAYS);
  const display = useMemo(() => displayFromPrefs(prefs), [prefs]);
  /** What a new event starts with, from the calendar settings. */
  const eventDefaults = useMemo(
    () => ({ durationMinutes: prefs.defaultDurationMinutes, reminderMinutes: prefs.defaultReminderMinutes, guestPermissions: prefs.defaultGuestPermissions }),
    [prefs.defaultDurationMinutes, prefs.defaultReminderMinutes, prefs.defaultGuestPermissions],
  );
  const range = useMemo(
    () => visibleRange(view, anchor, prefs.customDays, scheduleDays, prefs.weekStart),
    [view, anchor, prefs.customDays, scheduleDays, prefs.weekStart],
  );
  const rangeStartMs = range.start.getTime();
  const rangeEndMs = range.end.getTime();

  const [calendars, setCalendars] = useState<CalendarRecord[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [invites, setInvites] = useState<InviteRef[]>([]);
  const [inviteEvents, setInviteEvents] = useState<Record<string, CalendarEvent | null>>({});
  /** The signed-in guest's own reply to each invitation (null when their row is gone). */
  const [ownReplies, setOwnReplies] = useState<Record<string, GuestResponse | null>>({});
  const [reminderEvents, setReminderEvents] = useState<CalendarEvent[]>([]);
  const [googleEvents, setGoogleEvents] = useState<GoogleMirrorEvent[]>([]);
  const [status, setStatus] = useState<GoogleSyncStatus | null>(null);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [detailsKey, setDetailsKey] = useState<{ key: string; rect: PopupAnchor | null } | null>(null);
  const [menu, setMenu] = useState<{ key: string; x: number; y: number } | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [scopeAsk, setScopeAsk] = useState<{ action: ScopeAction; resolve: (s: Scope | null) => void } | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [tzOpen, setTzOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [railPanel, setRailPanel] = useState<RailPanel | null>(null);
  const [dayPopup, setDayPopup] = useState<{ day: Date; rect: PopupAnchor | null } | null>(null);
  const [goToOpen, setGoToOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  /** Appointment schedules this user owns, and the setup panel for one of them (null schedule = new page). */
  const [schedules, setSchedules] = useState<BookingSchedule[]>([]);
  const [bookingDialog, setBookingDialog] = useState<{ schedule: BookingSchedule | null } | null>(null);
  useEffect(() => {
    if (!uid) return;
    return subscribeSchedules({ db, uid }, setSchedules, (e) => setNotice(e.message));
  }, [uid]);
  const autoSynced = useRef(false);
  const undoStack = useRef<UndoEntry[]>([]);
  const eventsRef = useRef<CalendarEvent[]>([]);

  // Keep the schedule list short again when the user moves to a different period.
  useEffect(() => setScheduleDays(SCHEDULE_PAGE_DAYS), [anchor, view]);

  const email = user?.email ?? '';

  useEffect(() => {
    if (uid && email) void registerEmail(uid, email).catch(() => undefined);
  }, [uid, email]);

  useEffect(() => {
    if (!uid) return;
    return subscribeCalendars(uid, { timeZone: defaultTimeZone(), email }, setCalendars, (e) => setNotice(e.message));
  }, [uid, email]);

  // Calendars shared with me, minus the ones I hid from my list. Their events are read from the owners' documents.
  const sharedList = useMemo<SharedRead[]>(
    () => calendars.flatMap((c) => (c.role === 'owner' || c.hidden ? [] : [{ ownerUid: c.ownerUid, calendarId: c.id, role: c.role }])),
    [calendars],
  );

  useEffect(() => {
    if (!uid) return;
    return subscribeEvents(uid, new Date(rangeStartMs), new Date(rangeEndMs), sharedList, setEvents, (e) => setNotice(e.message));
  }, [uid, rangeStartMs, rangeEndMs, sharedList]);

  // Invitations: events other people own that list me as a guest. Each one is followed live.
  useEffect(() => {
    if (!uid) return;
    return subscribeInvites(uid, setInvites, (e) => setNotice(e.message));
  }, [uid]);

  const invitedRefs = useMemo(
    () => invites.filter((i) => !i.hidden && i.ownerUid && i.eventId).map((i) => ({ ...i, key: `${i.ownerUid}/${i.eventId}` })),
    [invites],
  );

  useEffect(() => {
    const unsubs = invitedRefs.map((ref) =>
      subscribeInvitedEvent(ref.ownerUid, ref.eventId, (ev) => setInviteEvents((prev) => ({ ...prev, [ref.key]: ev }))),
    );
    return () => unsubs.forEach((u) => u());
  }, [invitedRefs]);

  // Each invitation's reply is the guest's own row, followed live.
  useEffect(() => {
    if (!email) return;
    const unsubs = invitedRefs.map((ref) =>
      subscribeOwnReply(ref.ownerUid, ref.eventId, email, (reply) => setOwnReplies((prev) => ({ ...prev, [ref.key]: reply }))),
    );
    return () => unsubs.forEach((u) => u());
  }, [invitedRefs, email]);

  const invitedEvents = useMemo(
    () =>
      invitedRefs.flatMap((ref) => {
        const ev = inviteEvents[ref.key];
        return ev ? [{ ...ev, ownerEmail: ref.ownerEmail, myResponse: ownReplies[ref.key] ?? 'waiting' }] : [];
      }),
    [invitedRefs, inviteEvents, ownReplies],
  );

  const allEvents = useMemo(() => [...events, ...invitedEvents], [events, invitedEvents]);
  eventsRef.current = allEvents;

  // Reminders look 48 hours past the moment the page opened, so an alert does not depend on the visible range.
  const [reminderWindow] = useState(() => ({ from: new Date(Date.now() - 3_600_000), to: new Date(Date.now() + 48 * 3_600_000) }));
  useEffect(() => {
    if (!uid) return;
    return subscribeEvents(uid, reminderWindow.from, reminderWindow.to, [], setReminderEvents, () => undefined);
  }, [uid, reminderWindow]);
  const reminderOccurrences = useMemo(
    () => reminderEvents.flatMap((ev) => expandEvent(ev, reminderWindow.from, reminderWindow.to, exceptionMap(Object.values(ev.exceptions)))),
    [reminderEvents, reminderWindow],
  );
  useReminderAlerts(reminderOccurrences, !!uid);

  useEffect(() => {
    if (!uid) return;
    return watchGoogleSyncStatus(uid, setStatus);
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    fetchGoogleEvents(uid, new Date(rangeStartMs), new Date(rangeEndMs))
      .then((ev) => !cancelled && setGoogleEvents(ev))
      .catch(() => !cancelled && setGoogleEvents([]));
    return () => {
      cancelled = true;
    };
  }, [uid, rangeStartMs, rangeEndMs, refreshKey]);

  const runSync = useCallback(async (quiet: boolean) => {
    setSyncing(true);
    try {
      await callGoogleFunction('syncGoogleCalendar');
      setRefreshKey((k) => k + 1);
      if (!quiet) setNotice('Google Calendar synced.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Google Calendar sync failed. Try again.');
    } finally {
      setSyncing(false);
    }
  }, []);

  // Sync once when the calendar opens, if connected and the last sync is stale.
  useEffect(() => {
    if (!status || autoSynced.current) return;
    autoSynced.current = true;
    if (!status.connected) return;
    const last = status.lastSyncedAt ? new Date(status.lastSyncedAt).getTime() : 0;
    if (Date.now() - last > AUTO_SYNC_AFTER_MS) void runSync(true);
  }, [status, runSync]);

  const afterChange = () => {
    if (status?.connected) void runSync(true);
  };

  // ---- Calendars and derived items -------------------------------------------------------

  /** The colour this viewer sees: the owner's colour, or a colour a sharee picked for a calendar they do not own. */
  const colorOf = useCallback(
    (c: CalendarRecord) => (c.role === 'owner' ? c.color : prefs.calendarColors[calendarKey(c.ownerUid, c.id)] ?? c.color),
    [prefs.calendarColors],
  );

  // A calendar is identified by its owner and id: every account has a 'primary', so the raw id alone is ambiguous.
  const calendarOptions = useMemo(() => {
    if (!calendars.length) {
      return [{ id: calendarKey(uid ?? '', PRIMARY_CALENDAR_ID), name: 'My calendar', color: '#7B2FBE', ownerUid: uid ?? '', calendarId: PRIMARY_CALENDAR_ID, writable: true }];
    }
    return calendars
      .filter((c) => !c.hidden)
      .map((c) => ({
        id: calendarKey(c.ownerUid, c.id),
        name: c.name,
        color: colorOf(c),
        ownerUid: c.ownerUid,
        calendarId: c.id,
        writable: canEditCalendar(c),
      }));
  }, [calendars, uid, colorOf]);
  const writableOptions = useMemo(() => calendarOptions.filter((c) => c.writable), [calendarOptions]);
  const defaultCalendar = calendars.find((c) => c.isDefault && c.ownerUid === uid) ?? calendars.find((c) => c.ownerUid === uid);
  const defaultCalendarKey = calendarKey(uid ?? '', defaultCalendar?.id ?? PRIMARY_CALENDAR_ID);
  const colorMap = useMemo(() => new Map(calendarOptions.map((c) => [c.id, c.color])), [calendarOptions]);
  const calendarName = (key: string) => calendarOptions.find((c) => c.id === key)?.name ?? 'My calendar';
  const ownerOf = (ev: CalendarEvent) => ev.ownerUid ?? uid ?? '';
  const keyOf = (ev: CalendarEvent) => calendarKey(ownerOf(ev), ev.calendarId);
  /** Details and free/busy access are read-only. An invitation changes only when the owner gave guests Modify. */
  const canChange = (ev: CalendarEvent) => (ev.access === 'guest' ? ev.guestPermissions.modify : ev.access !== 'details' && ev.access !== 'free_busy');
  /** A calendar key resolved to its owner's documents and the raw calendar id stored on events. */
  const resolveCalendar = (key: string) => {
    const found = calendarOptions.find((c) => c.id === key);
    return { ownerUid: found?.ownerUid ?? uid ?? '', calendarId: found?.calendarId ?? PRIMARY_CALENDAR_ID };
  };

  // Events of calendars the user has unchecked are left off the grid; the calendars stay in the list.
  // Invitations the guest declined stay off too, unless "Show declined events" is on.
  const occurrences = useMemo(() => {
    const from = new Date(rangeStartMs);
    const to = new Date(rangeEndMs);
    const shown = allEvents.filter(
      (ev) => prefs.calendarVisible[calendarKey(ev.ownerUid ?? uid ?? '', ev.calendarId)] !== false && (prefs.showDeclined || ev.myResponse !== 'no'),
    );
    return shown.flatMap((ev) => expandEvent(ev, from, to, exceptionMap(Object.values(ev.exceptions))));
  }, [allEvents, rangeStartMs, rangeEndMs, prefs.calendarVisible, prefs.showDeclined, uid]);

  const baseItems = useMemo(
    () => buildItems(prefs.tasksVisible ? tasks : [], prefs.googleVisible ? googleEvents : [], occurrences, colorMap),
    [tasks, googleEvents, occurrences, prefs.tasksVisible, prefs.googleVisible, colorMap],
  );

  // While an event is open in the editor, its own grid block is replaced by the draft.
  const editingKey = session?.event && session.occurrence ? `event:${session.occurrence.key}` : null;
  const items = useMemo(() => {
    const visible = baseItems.filter((it) => (prefs.showCompleted || !it.completed) && it.key !== editingKey);
    if (!session) return visible;
    return [...visible, draftItem(session.draft)].sort((a, b) => a.start.getTime() - b.start.getTime());
  }, [baseItems, prefs.showCompleted, editingKey, session]);

  const busyBlocks = useMemo<BusyBlock[]>(() => baseItems.map((it) => ({ start: it.start, end: it.end, title: it.title })), [baseItems]);

  const weekendsHidden = !prefs.showWeekends && view !== 'day';
  const gridDays = useMemo(
    () => (weekendsHidden && (view === 'week' || view === 'custom') ? range.days.filter((d) => d.getDay() !== 0 && d.getDay() !== 6) : range.days),
    [range.days, weekendsHidden, view],
  );

  const title = formatRangeTitle(view, anchor, prefs.customDays, prefs.weekStart);
  const connected = status?.connected === true;

  const detailItem = detailsKey ? items.find((it) => it.key === detailsKey.key && it.kind === 'event' && it.occurrence) ?? null : null;

  // The open event's guest list, followed live while its details are open. A guest the owner did not let see the list gets none.
  const detailEvent = detailItem?.occurrence?.event ?? null;
  const detailOwner = detailEvent ? ownerOf(detailEvent) : '';
  const detailId = detailEvent?.id ?? '';
  const detailListable = !!detailEvent && (detailEvent.access !== 'guest' || detailEvent.guestPermissions.seeList);
  const [listed, setListed] = useState<{ key: string; guests: Guest[] | null }>({ key: '', guests: null });
  useEffect(() => {
    if (!detailId || !detailListable) return;
    const key = `${detailOwner}/${detailId}`;
    return subscribeGuests(
      detailOwner,
      detailId,
      (guests) => setListed({ key, guests }),
      () => setListed({ key, guests: null }),
    );
  }, [detailOwner, detailId, detailListable]);
  const detailShown: CalendarEvent | null =
    detailEvent && listed.key === `${detailOwner}/${detailId}` && listed.guests ? { ...detailEvent, guests: listed.guests, guestsLoaded: true } : detailEvent;
  const menuItem = menu ? baseItems.find((it) => it.key === menu.key) ?? null : null;
  const selectedItem = selectedKey ? baseItems.find((it) => it.key === selectedKey) ?? null : null;

  // ---- Undo ------------------------------------------------------------------------------

  // ---- Calendar list actions (sidebar) ---------------------------------------------------

  const isOn = (key: string) => prefs.calendarVisible[key] !== false;
  const toggleCalendar = (key: string, on: boolean) => setPrefs({ calendarVisible: { ...prefs.calendarVisible, [key]: on } });
  const showOnlyThis = (key: string) =>
    setPrefs({
      calendarVisible: Object.fromEntries(
        calendars.map((c) => {
          const k = calendarKey(c.ownerUid, c.id);
          return [k, k === key];
        }),
      ),
    });
  const setCalendarColor = (c: CalendarRecord, hex: string) => {
    if (c.role === 'owner') {
      updateCalendar(c.ownerUid, c.id, { color: hex }).catch((err) => toast.error(errorText(err)));
      return;
    }
    setPrefs({ calendarColors: { ...prefs.calendarColors, [calendarKey(c.ownerUid, c.id)]: hex } });
  };
  const hideCalendar = (c: CalendarRecord, hidden: boolean) => {
    if (!uid) return;
    setCalendarHidden(uid, c.ownerUid, c.id, hidden)
      .then(() => toast(hidden ? `${c.name} is hidden from your list` : `${c.name} is back in your list`))
      .catch((err) => toast.error(errorText(err)));
  };
  const openSettings = (c: CalendarRecord) => navigate(`/calendar/settings/${c.ownerUid}/${encodeURIComponent(c.id)}`);
  const exportOne = (c: CalendarRecord) => {
    downloadCalendar(c.ownerUid, c.id, c.name).catch((err) => toast.error(errorText(err)));
  };
  const exportEvery = () => {
    const list = calendars.filter((c) => c.role !== 'free_busy').map((c) => ({ ownerUid: c.ownerUid, calendarId: c.id, name: c.name }));
    downloadAllCalendars(list).catch((err) => toast.error(errorText(err)));
  };
  const importTargets: ImportTarget[] = writableOptions.map((c) => ({ key: c.id, ownerUid: c.ownerUid, calendarId: c.calendarId, name: c.name }));

  // ---- Undo ------------------------------------------------------------------------------

  const runUndo = useCallback(async (entry: UndoEntry) => {
    undoStack.current = undoStack.current.filter((e) => e !== entry);
    try {
      await entry.undo();
      toast(`Undid: ${entry.label}`);
    } catch (err) {
      toast.error(errorText(err));
    }
  }, []);

  const pushUndo = (label: string, undo: Undo) => {
    const entry: UndoEntry = { label, undo };
    undoStack.current = [...undoStack.current.slice(-19), entry];
    toast(label, { action: { label: 'Undo', onClick: () => void runUndo(entry) } });
  };

  const undoLast = () => {
    const last = undoStack.current[undoStack.current.length - 1];
    if (last) void runUndo(last);
  };

  // ---- Scope prompt for repeating events -------------------------------------------------

  const askScope = (action: ScopeAction) => new Promise<Scope | null>((resolve) => setScopeAsk({ action, resolve }));
  const finishScope = (scope: Scope | null) => {
    scopeAsk?.resolve(scope);
    setScopeAsk(null);
  };

  // ---- Session: quick create, full editor, save, discard ---------------------------------

  const openQuickCreate = useCallback((start: Date, end: Date | null, rect: PopupAnchor | null, opts: { allDay?: boolean; entry?: QuickCreateEntry; stage?: Stage; kind?: 'event' | 'task' } = {}) => {
    const duration = end ? Math.max(15, Math.round((end.getTime() - start.getTime()) / 60_000)) : undefined;
    const draft = newDraft(start, { allDay: opts.allDay, durationMinutes: duration, calendarId: defaultCalendarKey, kind: opts.kind, defaults: eventDefaults });
    setDetailsKey(null);
    setMenu(null);
    setDayPopup(null);
    setSession({
      mode: 'create',
      stage: opts.stage ?? 'quick',
      entry: opts.entry ?? (opts.allDay ? 'allDay' : 'timed'),
      draft,
      original: null,
      event: null,
      occurrence: null,
      rect,
      saving: false,
      error: null,
    });
  }, [defaultCalendarKey, eventDefaults]);

  const openEditor = async (ev: CalendarEvent, occ: Occurrence) => {
    if (!canChange(ev)) {
      toast('You can see this event but cannot change it.');
      return;
    }
    // The editor works on the whole guest list, so it is loaded first. A list the viewer may not read stays unloaded and is not saved back.
    const guests = ev.guestsLoaded ? ev.guests : await fetchGuests(ownerOf(ev), ev.id);
    const loaded: CalendarEvent = guests ? { ...ev, guests, guestsLoaded: true } : ev;
    const draft = { ...draftFromEvent(loaded, occ), calendarId: keyOf(ev) };
    setDetailsKey(null);
    setMenu(null);
    setSession({ mode: 'edit', stage: 'full', entry: 'timed', draft, original: draft, event: loaded, occurrence: occ, rect: null, saving: false, error: null });
  };

  /** The Create menu's Task item and the Tasks surface's Create: the task popup, beside the button that was used. */
  const openTaskCreate = (rect: PopupAnchor | null) => openQuickCreate(defaultStart(anchor), null, rect, { kind: 'task' });

  // The Tasks page hands its Create menu's Event and Appointment schedule items here, once each.
  useEffect(() => {
    const create = (location.state as { create?: 'event' | 'schedule' } | null)?.create;
    if (!create) return;
    navigate(location.pathname, { replace: true, state: null });
    if (create === 'event') openQuickCreate(defaultStart(anchor), null, null);
    else setBookingDialog({ schedule: null });
  }, [location.state, location.pathname, navigate, openQuickCreate, anchor]);

  const patchDraft = (patch: Partial<EventDraft>) => setSession((s) => (s ? { ...s, draft: { ...s.draft, ...patch } } : s));

  const requestClose = () => {
    if (!session) return;
    if (isDirty(session.draft, session.original)) setDiscardOpen(true);
    else setSession(null);
  };

  /** After a stale write, adopt the latest stored version so the next Save keeps what the user typed. */
  const rebase = () =>
    setSession((s) => {
      if (!s?.event) return s;
      const latest = eventsRef.current.find((e) => e.id === s.event?.id);
      if (!latest) return s;
      return { ...s, event: latest, occurrence: s.occurrence ? { ...s.occurrence, event: latest } : s.occurrence, draft: { ...s.draft, version: latest.version } };
    });

  const saveTaskDraft = async (draft: EventDraft) => {
    if (!uid) return;
    // The same fields the Tasks page saves, so a task made here repeats and lands in its list like one made there.
    const payload = taskFieldsFromDraft(draft);
    setSession((s) => (s ? { ...s, saving: true, error: null } : s));
    try {
      if (draft.taskId) await updateTask({ db, uid }, draft.taskId, payload);
      else await createTask({ db, uid }, payload);
      setSession(null);
      afterChange();
    } catch (err) {
      setSession((s) => (s ? { ...s, saving: false, error: errorText(err) } : s));
    }
  };

  const saveSession = async () => {
    if (!uid || !session) return;
    if (session.draft.kind === 'task') return saveTaskDraft(session.draft);
    const target = resolveCalendar(session.draft.calendarId);
    const input = { ...draftToInput(session.draft), calendarId: target.calendarId };
    const occ = session.occurrence;
    const ev = session.event;
    if (ev && !canChange(ev)) return;
    if (ev && target.ownerUid !== ownerOf(ev)) {
      setSession((s) => (s ? { ...s, error: 'An event can only move between calendars of the same owner.' } : s));
      return;
    }
    setSession((s) => (s ? { ...s, saving: true, error: null } : s));
    try {
      if (session.mode === 'create' || !ev || !occ) {
        const created = await createFromDraft(target.ownerUid, input, uid);
        setSession(null);
        pushUndo('Event saved', created.undo);
        return;
      }
      let scope: Scope = 'all';
      if (ev.isRecurring) {
        const picked = await askScope('edit');
        if (!picked) {
          setSession((s) => (s ? { ...s, saving: false } : s));
          return;
        }
        scope = picked;
      }
      // Only the editor writes the guest list, and only when it loaded the list it is changing.
      const guestEdit = ev.guestsLoaded ? { next: input.guests, prior: ev.guests } : null;
      const undo = await changeOccurrence(ownerOf(ev), ev, occ, input, scope, guestEdit);
      setSession(null);
      pushUndo('Event saved', undo);
    } catch (err) {
      const stale = err instanceof StaleWriteError;
      if (stale) rebase();
      setSession((s) =>
        s ? { ...s, saving: false, error: stale ? 'This event changed somewhere else. Save again to keep your changes.' : errorText(err) } : s,
      );
    }
  };

  // ---- Changes to stored events (from the grid, the menu or the editor) ------------------

  const changeEvent = async (it: CalendarItem, edit: (d: EventDraft) => EventDraft, label: string, action: ScopeAction) => {
    if (!uid || !it.occurrence) return;
    const { event: ev } = it.occurrence;
    if (!canChange(ev)) {
      // Dragging and resizing both arrive here as 'move', so the message names both.
      toast(action === 'move' ? 'You can see this event but cannot move or resize it.' : 'You can see this event but cannot change it.');
      return;
    }
    const next = draftToInput(edit(draftFromEvent(ev, it.occurrence)));
    try {
      let scope: Scope = 'all';
      if (ev.isRecurring) {
        const picked = await askScope(action);
        if (!picked) return;
        scope = picked;
      }
      const undo = await changeOccurrence(ownerOf(ev), ev, it.occurrence, next, scope);
      pushUndo(label, undo);
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  const moveItem = async (it: CalendarItem, start: Date, end: Date) => {
    if (it.kind === 'draft') {
      setSession((s) => (s ? { ...s, draft: moveDraft(s.draft, start, end) } : s));
      return;
    }
    if (it.kind === 'task' && it.task) {
      if (!uid || !it.task.id) return;
      const minutes = Math.max(15, Math.round((end.getTime() - start.getTime()) / 60_000));
      try {
        await updateTask({ db, uid }, it.task.id, { dueDate: start.toISOString(), durationMinutes: minutes });
        afterChange();
        toast(`Task moved to ${whenText(start)}`);
      } catch (err) {
        toast.error(errorText(err));
      }
      return;
    }
    if (it.kind === 'event') {
      await changeEvent(it, (d) => moveDraft(d, start, end), `Event rescheduled to ${whenText(start)}`, 'move');
    }
  };

  const setItemColor = (it: CalendarItem, hex: string | null) => {
    if (it.kind !== 'event') return;
    return changeEvent(it, (d) => ({ ...d, color: hex }), 'Colour changed', 'edit');
  };

  const deleteFrom = async (ev: CalendarEvent, occ: Occurrence) => {
    if (!canChange(ev)) {
      toast('You can see this event but cannot change it.');
      return;
    }
    try {
      let scope: Scope = 'all';
      if (ev.isRecurring) {
        const picked = await askScope('delete');
        if (!picked) return;
        scope = picked;
      }
      const undo = await removeOccurrence(ownerOf(ev), ev, occ, scope);
      setDetailsKey(null);
      setSession(null);
      pushUndo('Event deleted', undo);
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  const duplicate = async (ev: CalendarEvent) => {
    if (!canChange(ev)) {
      toast('You can see this event but cannot change it.');
      return;
    }
    try {
      const undo = await duplicateEvent(ownerOf(ev), ev);
      setDetailsKey(null);
      pushUndo('Event duplicated', undo);
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  /** A guest's reply to an invitation. The owner's copy updates live through the listener. */
  const respond = async (ev: CalendarEvent, response: GuestResponse) => {
    try {
      await setRsvp(ownerOf(ev), ev.id, email, response);
      toast(response === 'yes' ? 'You are going' : response === 'no' ? 'You declined' : 'Marked as maybe');
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  /** Removes an invitation from the guest's own calendar. The owner's event and other guests are untouched. */
  const hideInvite = async (ev: CalendarEvent) => {
    const ref = invites.find((i) => i.ownerUid === ev.ownerUid && i.eventId === ev.id);
    if (!uid || !ref) return;
    try {
      await setInviteHidden(uid, ref.id, true);
      setDetailsKey(null);
      toast('Invitation removed from your calendar');
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  /** A guest with "Invite others" adds a person to an event they were invited to. True when the form can clear. */
  const addInvitee = async (ev: CalendarEvent, address: string): Promise<boolean> => {
    if (!ev.ownerUid) return false;
    try {
      const outcome = await addGuestAsInvitee(ev.ownerUid, ev.id, address, ev.ownerEmail ?? '');
      toast(
        outcome === 'already'
          ? `${address} is already invited`
          : outcome === 'added-no-account'
            ? `${address} is on the guest list but has no TaskMate account yet, so the invitation cannot reach them in the app`
            : outcome === 'added-pointer-pending'
              ? `${address} is on the guest list. The invitation reaches them the next time the organiser saves the event`
              : `Invitation sent to ${address}`,
      );
      return true;
    } catch (err) {
      toast.error(errorText(err));
      return false;
    }
  };

  // ---- Tasks (existing TaskMate dialog) ------------------------------------------------

  const handleSave = async (values: EventValues, existing?: Task) => {
    if (!uid) throw new Error('Sign in again to save events.');
    const ctx = { db, uid };
    const payload = {
      title: values.title,
      description: values.description,
      dueDate: values.start.toISOString(),
      durationMinutes: values.durationMinutes,
    };
    if (existing?.id) {
      await updateTask(ctx, existing.id, payload);
    } else {
      await createTask(ctx, { ...payload, isCompleted: false, isRecurring: false, recurrenceType: 'none', priorityLevel: 'none' });
    }
    afterChange();
  };

  const handleDelete = async (task: Task) => {
    if (!uid || !task.id) return;
    await deleteTask({ db, uid }, task.id);
    afterChange();
  };

  const handleToggle = async (task: Task) => {
    if (!uid || !task.id) return;
    await updateTask({ db, uid }, task.id, { isCompleted: !task.isCompleted });
  };

  // ---- Navigation and item actions -----------------------------------------------------

  const openItem = (it: CalendarItem, rect?: PopupAnchor) => {
    setDayPopup(null);
    setMenu(null);
    setSelectedKey(it.key);
    if (it.kind === 'event' && it.occurrence) {
      setDetailsKey({ key: it.key, rect: rect ?? null });
      return;
    }
    setDetailsKey(null);
    if (it.kind === 'task' && it.task) setDialog({ mode: 'task', task: it.task });
    if (it.kind === 'google' && it.google) setDialog({ mode: 'google', event: it.google });
  };

  const openMenu = (it: CalendarItem, x: number, y: number) => {
    setDetailsKey(null);
    setSelectedKey(it.key);
    setMenu({ key: it.key, x, y });
  };

  const openDay = useCallback(
    (day: Date) => {
      setDayPopup(null);
      setAnchor(startOfDay(day));
      setPrefs({ view: 'day' });
    },
    [setPrefs],
  );

  const goTo = useCallback((d: Date) => setAnchor(startOfDay(d)), []);

  useCalendarKeys(
    {
      setView: (v) => setPrefs({ view: v }),
      today: () => setAnchor(startOfDay(new Date())),
      prev: () => setAnchor((a) => shiftAnchor(view, a, -1, prefs.customDays)),
      next: () => setAnchor((a) => shiftAnchor(view, a, 1, prefs.customDays)),
      goToDate: () => setGoToOpen(true),
      search: () => setScreen('search'),
      settings: () => setScreen('settings'),
      print: () => setPrintOpen(true),
      help: () => setShortcutsOpen(true),
      create: () => openQuickCreate(defaultStart(anchor), null, null),
      createFull: () => openQuickCreate(defaultStart(anchor), null, null, { stage: 'full' }),
      edit: () => {
        if (selectedItem?.kind === 'event' && selectedItem.occurrence) openEditor(selectedItem.occurrence.event, selectedItem.occurrence);
      },
      remove: () => {
        if (selectedItem?.kind === 'event' && selectedItem.occurrence) void deleteFrom(selectedItem.occurrence.event, selectedItem.occurrence);
      },
      undo: undoLast,
    },
    prefs.shortcutsOn && !session && !dialog && !scopeAsk && !discardOpen && !tzOpen && !goToOpen && !detailsKey && !menu && !dayPopup,
  );

  const toolbar = (
    <CalendarToolbar
      title={title}
      anchor={anchor}
      view={view}
      prefs={prefs}
      sidebarOpen={prefs.sidebarOpen}
      onToggleSidebar={() => setPrefs({ sidebarOpen: !prefs.sidebarOpen })}
      onView={(v) => setPrefs({ view: v })}
      onNewBookingPage={() => setBookingDialog({ schedule: null })}
      surface={prefs.surface}
      onSurface={(s) => setPrefs({ surface: s })}
      onScreen={setScreen}
      onPrint={() => setPrintOpen(true)}
      onShortcuts={() => setShortcutsOpen(true)}
      onAppearance={() => setAppearanceOpen(true)}
      onToday={() => setAnchor(startOfDay(new Date()))}
      onPrev={() => setAnchor((a) => shiftAnchor(view, a, -1, prefs.customDays))}
      onNext={() => setAnchor((a) => shiftAnchor(view, a, 1, prefs.customDays))}
      onPickDate={(d) => goTo(d)}
      onGoToDate={() => setGoToOpen(true)}
      onCreate={() => openQuickCreate(defaultStart(anchor), null, null)}
      onCreateTask={openTaskCreate}
      onPref={setPrefs}
      syncSlot={
        connected ? (
          <Button variant="ghost" size="sm" className="rounded-full" onClick={() => void runSync(false)} disabled={syncing} aria-label="Sync Google Calendar" title="Sync Google Calendar">
            <RefreshCw className={`mr-1.5 h-4 w-4 ${syncing ? 'animate-spin' : ''}`} /> {syncing ? 'Syncing…' : 'Sync'}
          </Button>
        ) : (
          <Link to="/settings" className="mr-2 text-sm font-medium text-[var(--brand-purple)] underline-offset-2 hover:underline">
            Connect Google
          </Link>
        )
      }
    />
  );

  // Editing keeps an event on its owner's calendars; a new event may go to any calendar the user can change.
  const editorCalendars = writableOptions.filter((c) => session?.mode !== 'edit' || !session.event || c.ownerUid === ownerOf(session.event));

  const menuState = menuItem && menu
    ? {
        x: menu.x,
        y: menu.y,
        canEdit: menuItem.kind === 'event' && !!menuItem.occurrence && canChange(menuItem.occurrence.event),
        label: menuItem.title,
        currentColor: menuItem.occurrence?.event.color ?? null,
      }
    : null;

  const isOnCalendar = (ownerUid: string, calendarId: string) => isOn(calendarKey(ownerUid, calendarId));
  const screenView =
    !uid || screen === 'calendar' ? null : screen === 'search' ? (
      <SearchScreen
        uid={uid}
        sharedList={sharedList}
        invited={invitedEvents}
        calendars={calendarOptions}
        isOn={isOnCalendar}
        onBack={() => setScreen('calendar')}
        onOpenDay={(d) => {
          goTo(d);
          setScreen('calendar');
        }}
      />
    ) : screen === 'settings' ? (
      <SettingsScreen
        prefs={prefs}
        onPref={setPrefs}
        onBack={() => setScreen('calendar')}
        onAppearance={() => setAppearanceOpen(true)}
        onShortcutList={() => setShortcutsOpen(true)}
        notifications={{ supported: notifySupported, permission }}
        onAskNotifications={askNotifications}
      />
    ) : (
      <TrashScreen uid={uid} calendars={calendars} onBack={() => setScreen('calendar')} />
    );

  return (
    <CalendarDisplayContext.Provider value={display}>
    <AppLayout title="Calendar" fullBleed>
      <div className="flex min-h-[calc(100vh-57px)] bg-[var(--bg-base)]">
        {screenView ? screenView : prefs.surface === 'tasks' ? (
          <TasksPane
            uid={uid ?? ''}
            tasks={tasks}
            sidebarOpen={prefs.sidebarOpen}
            onToggleSidebar={() => setPrefs({ sidebarOpen: !prefs.sidebarOpen })}
            surface={prefs.surface}
            onSurface={(s) => setPrefs({ surface: s })}
            onCreate={openTaskCreate}
            onCreateEvent={() => openQuickCreate(defaultStart(anchor), null, null)}
            onCreateSchedule={() => setBookingDialog({ schedule: null })}
            onOpenTask={(t) => setDialog({ mode: 'task', task: t })}
          />
        ) : (
          <>
        {prefs.sidebarOpen && (
          <aside aria-label="Calendar sidebar" className="hidden w-64 shrink-0 overflow-y-auto border-r border-[var(--border-default)] bg-[var(--bg-card)] md:block">
            <CalendarSidebar
              anchor={anchor}
              onPick={goTo}
              onCreate={() => openQuickCreate(defaultStart(anchor), null, null)}
              onCreateTask={openTaskCreate}
              calendars={calendars}
              isOn={isOn}
              colorOf={colorOf}
              onToggle={toggleCalendar}
              onOnlyThis={showOnlyThis}
              onColor={setCalendarColor}
              onHide={hideCalendar}
              onOpenSettings={openSettings}
              onExport={exportOne}
              onNewCalendar={() => setCreateOpen(true)}
              bookingPages={schedules}
              onNewBookingPage={() => setBookingDialog({ schedule: null })}
              onEditBookingPage={(page) => setBookingDialog({ schedule: page })}
              onImport={() => setImportOpen(true)}
              onExportAll={exportEvery}
              tasksVisible={prefs.tasksVisible}
              onToggleTasks={(v) => setPrefs({ tasksVisible: v })}
              googleVisible={prefs.googleVisible}
              onToggleGoogle={(v) => setPrefs({ googleVisible: v })}
              googleConnected={connected}
            />
            {prefs.showWorldClock && <WorldClock primaryZone={prefs.primaryTimeZone} zones={prefs.worldClockZones} />}
          </aside>
        )}

        <main className="flex min-w-0 flex-1 flex-col gap-3 p-3 sm:p-4" aria-label="Calendar">
          {toolbar}

          {notice && (
            <p role="status" className="text-sm text-[var(--text-secondary)]">
              {notice}
            </p>
          )}
          {status?.lastSyncError && <p className="text-sm text-red-500">{status.lastSyncError}</p>}

          {isLoading ? (
            <p className="text-sm text-[var(--text-secondary)]">Loading your calendar…</p>
          ) : view === 'month' ? (
            <MonthView
              days={range.days}
              anchor={anchor}
              items={items}
              now={now}
              showWeekends={prefs.showWeekends}
              selectedKey={selectedKey}
              onOpenItem={openItem}
              onOpenDay={openDay}
              onCellClick={(day, rect) => openQuickCreate(startOfDay(day), null, rect, { allDay: true, entry: 'month' })}
              onMore={(day, rect) => setDayPopup({ day, rect })}
              onContextItem={openMenu}
            />
          ) : view === 'year' ? (
            <YearView
              year={anchor.getFullYear()}
              items={items}
              now={now}
              selected={anchor}
              onDayClick={(day, rect) => {
                setAnchor(startOfDay(day));
                setDayPopup({ day, rect });
              }}
              onMonthClick={(m) => {
                setAnchor(m);
                setPrefs({ view: 'month' });
              }}
            />
          ) : view === 'schedule' ? (
            <ScheduleView
              days={range.days}
              items={items}
              now={now}
              canLoadMore={scheduleDays < SCHEDULE_MAX_DAYS}
              onLoadMore={() => setScheduleDays((n) => Math.min(SCHEDULE_MAX_DAYS, n + SCHEDULE_PAGE_DAYS))}
              onOpenItem={openItem}
            />
          ) : (
            <TimeGrid
              days={gridDays}
              items={items}
              now={now}
              selectedKey={selectedKey}
              onOpenItem={openItem}
              onCreateAt={(start, end, rect) => openQuickCreate(start, end, rect)}
              onMoveItem={(it, start, end) => void moveItem(it, start, end)}
              onResizeItem={(it, end) => void moveItem(it, it.start, end)}
              onToggleTask={(it) => {
                if (it.task) void handleToggle(it.task);
              }}
              onContextItem={openMenu}
              onOpenDay={openDay}
            />
          )}

          <p className="text-xs text-[var(--text-muted)]">
            Events you create here are saved to TaskMate. Purple items are tasks. Blue events come from Google Calendar and are read-only here.
          </p>
        </main>

        <RightRail
          panel={railPanel}
          onPanel={setRailPanel}
          railOpen={prefs.railOpen}
          onToggleRail={(open) => setPrefs({ railOpen: open })}
          tasks={tasks}
          onToggleTask={(t) => void handleToggle(t)}
        />
        <NotificationPrompt />
          </>
        )}
      </div>

      <EventDialog state={dialog} onClose={() => setDialog(null)} onSave={handleSave} onDelete={handleDelete} onToggleComplete={handleToggle} />

      <GoToDateDialog open={goToOpen} initial={anchor} onClose={() => setGoToOpen(false)} onGo={goTo} />
      <KeyboardShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <AppearanceDialog open={appearanceOpen} onClose={() => setAppearanceOpen(false)} prefs={prefs} onPref={setPrefs} />
      {uid && (
        <PrintPreviewDialog
          open={printOpen}
          onClose={() => setPrintOpen(false)}
          uid={uid}
          sharedList={sharedList}
          isOn={isOnCalendar}
          view={view}
          anchor={anchor}
          customDays={prefs.customDays}
          showWeekends={prefs.showWeekends}
          showDeclined={prefs.showDeclined}
        />
      )}

      {uid && (
        <>
          <CreateCalendarDialog open={createOpen} uid={uid} email={email} onClose={() => setCreateOpen(false)} onCreated={() => undefined} />
          {bookingDialog && <BookingScheduleDialog uid={uid} schedule={bookingDialog.schedule} onClose={() => setBookingDialog(null)} />}
          <ImportCalendarDialog open={importOpen} uid={uid} targets={importTargets} defaultKey={defaultCalendarKey} onClose={() => setImportOpen(false)} />
        </>
      )}

      {dayPopup && (
        <DayPopup
          day={dayPopup.day}
          items={items}
          anchor={dayPopup.rect}
          today={now}
          onOpenItem={openItem}
          onOpenDay={openDay}
          onClose={() => setDayPopup(null)}
        />
      )}

      {detailItem?.occurrence && (
        <EventDetails
          ev={detailShown ?? detailItem.occurrence.event}
          occ={detailItem.occurrence}
          calendarName={
            detailItem.occurrence.event.access === 'guest'
              ? `Invitation from ${detailItem.occurrence.event.ownerEmail || 'the organiser'}`
              : calendarName(keyOf(detailItem.occurrence.event))
          }
          readOnly={!canChange(detailItem.occurrence.event)}
          color={detailItem.color}
          anchor={detailsKey?.rect ?? null}
          viewerEmail={email}
          onClose={() => setDetailsKey(null)}
          onEdit={() => openEditor(detailItem.occurrence!.event, detailItem.occurrence!)}
          onDelete={() => void deleteFrom(detailItem.occurrence!.event, detailItem.occurrence!)}
          onDuplicate={() => void duplicate(detailItem.occurrence!.event)}
          onRespond={detailItem.occurrence.event.access === 'guest' ? (r) => void respond(detailItem.occurrence!.event, r) : undefined}
          onHideInvite={detailItem.occurrence.event.access === 'guest' ? () => void hideInvite(detailItem.occurrence!.event) : undefined}
          onAddGuest={detailItem.occurrence.event.access === 'guest' ? (address) => addInvitee(detailItem.occurrence!.event, address) : undefined}
        />
      )}

      {menuItem && menuState && (
        <EventContextMenu
          menu={menuState}
          onClose={() => setMenu(null)}
          onOpen={() => {
            const at = menu!;
            setMenu(null);
            openItem(menuItem, anchorAt(at.x, at.y));
          }}
          onEdit={() => {
            setMenu(null);
            if (menuItem.occurrence) openEditor(menuItem.occurrence.event, menuItem.occurrence);
          }}
          onDuplicate={() => {
            setMenu(null);
            if (menuItem.occurrence) void duplicate(menuItem.occurrence.event);
          }}
          onDelete={() => {
            setMenu(null);
            if (menuItem.occurrence) void deleteFrom(menuItem.occurrence.event, menuItem.occurrence);
          }}
          onColor={(hex) => {
            setMenu(null);
            void setItemColor(menuItem, hex);
          }}
        />
      )}

      {session?.stage === 'quick' && (
        <QuickCreate
          draft={session.draft}
          entry={session.entry}
          calendars={editorCalendars}
          taskLists={taskLists}
          anchor={session.rect}
          saving={session.saving}
          error={session.error}
          onChange={patchDraft}
          onSave={() => void saveSession()}
          onMore={() => {
            if (!session) return;
            if (session.draft.kind === 'task') {
              // A task's full editor is the Tasks page's, so the popup hands its values over there.
              navigate('/tasks', { state: { newTask: { seed: taskSeedFromDraft(session.draft), dueDefault: taskFieldsFromDraft(session.draft).dueDate } } });
              setSession(null);
              return;
            }
            setSession((s) => (s ? { ...s, stage: 'full' } : s));
          }}
          onAppointment={() => {
            setSession(null);
            setBookingDialog({ schedule: null });
          }}
          onClose={requestClose}
          onTimeZone={() => setTzOpen(true)}
        />
      )}

      {session?.stage === 'full' && (
        <EventEditor
          draft={session.draft}
          calendars={editorCalendars}
          busyBlocks={busyBlocks}
          saving={session.saving}
          error={session.error}
          isNew={session.mode === 'create'}
          onChange={patchDraft}
          onSave={() => void saveSession()}
          onClose={requestClose}
          onDelete={() => {
            if (session.event && session.occurrence) void deleteFrom(session.event, session.occurrence);
          }}
          onDuplicate={() => {
            if (session.event) void duplicate(session.event);
          }}
          onTimeZone={() => setTzOpen(true)}
        />
      )}

      {session && (
        <TimeZoneDialog
          open={tzOpen}
          timeZone={session.draft.timeZone}
          endTimeZone={session.draft.endTimeZone}
          onClose={() => setTzOpen(false)}
          onApply={(zones) => patchDraft(zones)}
        />
      )}

      <ScopeDialog open={scopeAsk !== null} action={scopeAsk?.action ?? 'edit'} onCancel={() => finishScope(null)} onConfirm={(s) => finishScope(s)} />

      <Dialog open={discardOpen} onOpenChange={(o) => !o && setDiscardOpen(false)}>
        <DialogContent className="max-w-sm rounded-3xl">
          <DialogHeader>
            <DialogTitle>Discard unsaved changes?</DialogTitle>
            <DialogDescription>Your changes to this event will be lost.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDiscardOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                setDiscardOpen(false);
                setSession(null);
              }}
            >
              Discard
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
    </CalendarDisplayContext.Provider>
  );
};

export default CalendarPage;
