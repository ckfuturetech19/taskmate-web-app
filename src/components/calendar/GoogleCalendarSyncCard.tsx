import { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/contexts/AuthContext';

/** Scope needed to read and write calendar events. Must match the server's CALENDAR_EVENTS_SCOPE. */
const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const GIS_SRC = 'https://accounts.google.com/gsi/client';

/** Countries whose public holidays are mirrored. "none" turns them off. Codes must match the server's list. */
const HOLIDAY_COUNTRIES: Array<{ code: string; label: string }> = [
  { code: 'IN', label: 'India' },
  { code: 'US', label: 'United States' },
  { code: 'GB', label: 'United Kingdom' },
  { code: 'AU', label: 'Australia' },
  { code: 'CA', label: 'Canada' },
  { code: 'none', label: 'Off' },
];

/** The browser's region when we have holidays for it, otherwise India. */
function defaultHolidayCountry(): string {
  const region = navigator.language?.split('-')[1]?.toUpperCase() ?? '';
  return HOLIDAY_COUNTRIES.some((c) => c.code === region) ? region : 'IN';
}

interface SyncStatus {
  connected: boolean;
  lastSyncedAt?: string;
  lastSyncError?: string | null;
  holidayCountry?: string | null;
}

interface CodeResponse {
  code?: string;
  error?: string;
}

interface GisCodeClient {
  requestCode: () => void;
}

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initCodeClient: (config: {
            client_id: string;
            scope: string;
            ux_mode: 'popup';
            access_type: 'offline';
            prompt: 'consent';
            callback: (resp: CodeResponse) => void;
            error_callback?: (err: { type?: string }) => void;
          }) => GisCodeClient;
        };
      };
    };
  }
}

let gisLoading: Promise<void> | null = null;

function loadGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (!gisLoading) {
    gisLoading = new Promise((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SRC}"]`);
      const script = existing ?? document.createElement('script');
      script.addEventListener('load', () => resolve(), { once: true });
      script.addEventListener('error', () => {
        gisLoading = null;
        reject(new Error('Google sign-in could not load. Check your connection and try again.'));
      }, { once: true });
      if (!existing) {
        script.src = GIS_SRC;
        script.async = true;
        document.head.appendChild(script);
      }
    });
  }
  return gisLoading;
}

/** Asks Google for a one-time authorization code with calendar access (popup). */
async function requestCalendarCode(clientId: string): Promise<string> {
  await loadGis();
  return new Promise((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initCodeClient({
      client_id: clientId,
      scope: CALENDAR_SCOPE,
      ux_mode: 'popup',
      access_type: 'offline',
      prompt: 'consent',
      callback: (resp) => {
        if (resp.code) resolve(resp.code);
        else reject(new Error('Calendar access was not granted.'));
      },
      error_callback: (err) => {
        reject(new Error(err.type === 'popup_closed' ? 'Connection cancelled.' : 'Could not open Google sign-in.'));
      },
    });
    client.requestCode();
  });
}

/** Calls a Cloud Function (lazy-loaded so the Firebase Functions SDK stays out of the main bundle). */
async function callFunction<T>(name: string, data: Record<string, unknown> = {}): Promise<T> {
  const [{ getFunctions, httpsCallable }, { default: app }] = await Promise.all([
    import('firebase/functions'),
    import('@/lib/firebase'),
  ]);
  const fns = getFunctions(app, 'us-central1');
  const res = await httpsCallable<Record<string, unknown>, T>(fns, name)(data);
  return res.data;
}

function describeSyncTime(iso?: string): string {
  if (!iso) return 'Not synced yet';
  return `Synced ${new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`;
}

/** Settings card: connect Google Calendar, sync two ways, disconnect. Status comes from Firestore. */
const GoogleCalendarSyncCard = () => {
  const { user } = useAuth();
  const uid = user?.uid;
  const clientId = import.meta.env.VITE_GOOGLE_CALENDAR_CLIENT_ID as string | undefined;
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [holidayCountry, setHolidayCountry] = useState<string>(defaultHolidayCountry);

  useEffect(() => {
    if (status?.holidayCountry) setHolidayCountry(status.holidayCountry);
  }, [status?.holidayCountry]);

  useEffect(() => {
    if (!uid) return;
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      const [{ doc, onSnapshot }, { db }] = await Promise.all([
        import('firebase/firestore'),
        import('@/lib/firebase'),
      ]);
      if (cancelled) return;
      unsubscribe = onSnapshot(doc(db, `users/${uid}/calendar_sync/status`), (snap) => {
        setStatus((snap.data() as SyncStatus | undefined) ?? { connected: false });
      }, () => setStatus({ connected: false }));
    })();
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [uid]);

  const run = async (task: () => Promise<string>) => {
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await task());
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Google Calendar could not be updated. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const connect = () =>
    run(async () => {
      if (!clientId) throw new Error('Google Calendar is not configured for this site yet.');
      const code = await requestCalendarCode(clientId);
      await callFunction('connectGoogleCalendar', { serverAuthCode: code, redirectUri: 'postmessage' });
      await callFunction('syncGoogleCalendar', { holidayCountry });
      return 'Google Calendar connected.';
    });

  const syncNow = () =>
    run(async () => {
      const r = await callFunction<{ pushed: number; pulled: number; hasMore: boolean }>('syncGoogleCalendar', { holidayCountry });
      return r.hasMore ? 'Synced part of your tasks. Run sync again to finish.' : 'Google Calendar synced.';
    });

  const changeHolidays = (code: string) => {
    setHolidayCountry(code);
    void run(async () => {
      await callFunction('syncGoogleCalendar', { holidayCountry: code });
      return code === 'none' ? 'Public holidays are off.' : 'Public holidays updated.';
    });
  };

  const disconnect = () => {
    if (!window.confirm('Disconnect Google Calendar? TaskMate stops syncing and removes the Google events it mirrored. Your tasks and Google events are kept.')) return;
    void run(async () => {
      await callFunction('disconnectGoogleCalendar');
      return 'Google Calendar disconnected.';
    });
  };

  const connected = status?.connected === true;

  return (
    <Card className="bg-[var(--bg-card)] border border-[var(--border-default)] rounded-[16px] overflow-hidden shadow-[var(--shadow-card)]">
      <div className="p-5 border-b border-[var(--border-default)]">
        <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">Google Calendar</h3>
      </div>
      <CardContent className="p-6 space-y-4">
        <p className="text-[14px] text-[var(--text-secondary)]">
          {connected
            ? status?.lastSyncError
              ? status.lastSyncError
              : describeSyncTime(status?.lastSyncedAt)
            : 'Connect to send tasks with a due time to Google Calendar and see your Google events here. Changes sync both ways.'}
        </p>
        {message && <p role="status" className="text-[13px] text-[var(--text-secondary)]">{message}</p>}
        <div className="flex flex-wrap gap-3">
          {connected ? (
            <>
              <button type="button" onClick={syncNow} disabled={busy} className="px-4 py-2 rounded-[10px] bg-[var(--brand-gradient)] text-white text-[14px] font-medium disabled:opacity-60">
                {busy ? 'Working…' : 'Sync now'}
              </button>
              <button type="button" onClick={disconnect} disabled={busy} className="px-4 py-2 rounded-[10px] border border-[var(--border-default)] text-[14px] text-[var(--text-primary)] disabled:opacity-60">
                Disconnect
              </button>
            </>
          ) : (
            <button type="button" onClick={connect} disabled={busy || status === null} className="px-4 py-2 rounded-[10px] bg-[var(--brand-gradient)] text-white text-[14px] font-medium disabled:opacity-60">
              {busy ? 'Connecting…' : 'Connect Google Calendar'}
            </button>
          )}
        </div>
        {connected && (
          <label className="flex flex-wrap items-center gap-3 text-[14px] text-[var(--text-primary)]">
            <span>Public holidays</span>
            <select
              value={holidayCountry}
              onChange={(e) => changeHolidays(e.target.value)}
              disabled={busy}
              className="px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-card)] text-[14px] text-[var(--text-primary)] disabled:opacity-60"
            >
              {HOLIDAY_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>{c.label}</option>
              ))}
            </select>
          </label>
        )}
      </CardContent>
    </Card>
  );
};

export default GoogleCalendarSyncCard;
