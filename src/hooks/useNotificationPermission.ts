import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { fcmService } from '@/services/fcmService';

/** granted = can set reminders | default = not asked yet | denied = blocked in the browser | unsupported = this browser cannot receive web push */
export type PermissionState = 'checking' | 'granted' | 'default' | 'denied' | 'unsupported';

export type BrowserKind = 'chrome' | 'edge' | 'firefox' | 'safari' | 'other';
export const detectBrowser = (ua: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''): BrowserKind => {
  if (/Edg\//.test(ua)) return 'edge';
  if (/Firefox\//.test(ua)) return 'firefox';
  if (/Chrome\/|Chromium\/|CriOS\//.test(ua)) return 'chrome';
  if (/Safari\//.test(ua)) return 'safari';
  return 'other';
};

/** Where the user turns notifications back on, per browser. */
export const unblockSteps = (b: BrowserKind): string[] => {
  switch (b) {
    case 'chrome':
      return ['Click the tune/lock icon at the left of the address bar.', 'Open Site settings and set Notifications to Allow.', 'Come back here and press Check again (or reload).'];
    case 'edge':
      return ['Click the lock icon at the left of the address bar.', 'Open Permissions for this site and set Notifications to Allow.', 'Come back here and press Check again (or reload).'];
    case 'firefox':
      return ['Click the permissions icon at the left of the address bar.', 'Remove the blocked Notifications entry (or set it to Allow).', 'Come back here and press Check again (or reload).'];
    case 'safari':
      return ['Open Safari, then Settings, then Websites, then Notifications.', 'Find this site and set it to Allow.', 'Come back here and press Check again (or reload).'];
    default:
      return ['Open this site\'s permissions from the address bar or your browser settings.', 'Set Notifications to Allow.', 'Come back here and press Check again (or reload).'];
  }
};

const read = (): PermissionState => (typeof window === 'undefined' || !('Notification' in window) ? 'unsupported' : (Notification.permission as PermissionState));

/**
 * Browser notification permission + web push registration.
 *  - `state` follows the real permission, including changes made in the browser's site settings
 *    (Permissions API), so unblocking works without a reload where the browser supports it.
 *  - `request()` shows the browser prompt (must run from a click) and registers the FCM token
 *    in users/{uid}.webFcmToken when granted.
 *  - When the permission is already granted but no token is registered in this tab, `ensureToken()` registers one.
 */
export const useNotificationPermission = () => {
  const { user } = useAuth();
  const [state, setState] = useState<PermissionState>('checking');

  const refresh = useCallback(async (): Promise<PermissionState> => {
    const base = read();
    if (base === 'unsupported' || !(await fcmService.canUsePush())) {
      setState('unsupported');
      return 'unsupported';
    }
    setState(base);
    return base;
  }, []);

  useEffect(() => {
    void refresh();
    let status: PermissionStatus | undefined;
    const onChange = () => void refresh();
    navigator.permissions?.query({ name: 'notifications' as PermissionName }).then((s) => { status = s; s.addEventListener('change', onChange); }).catch(() => undefined);
    window.addEventListener('focus', onChange); // coming back from the browser's settings
    return () => { status?.removeEventListener('change', onChange); window.removeEventListener('focus', onChange); };
  }, [refresh]);

  const ensureToken = useCallback(async () => {
    if (user && !fcmService.getCurrentToken()) await fcmService.requestPermissionAndSaveToken(user.id);
  }, [user]);

  /** Ask (if needed) and register. Returns the resulting state. */
  const request = useCallback(async (): Promise<PermissionState> => {
    const now = await refresh();
    if (now === 'unsupported' || now === 'denied') return now;
    if (now === 'default') {
      try { await Notification.requestPermission(); } catch { /* ignore */ }
    }
    const after = await refresh();
    if (after === 'granted') await ensureToken();
    return after;
  }, [refresh, ensureToken]);

  return { state, request, recheck: refresh, ensureToken, browser: detectBrowser() };
};
