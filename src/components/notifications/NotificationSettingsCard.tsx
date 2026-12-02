import { Card, CardContent } from '@/components/ui/card';
import { useNotificationPermission } from '@/hooks/useNotificationPermission';
import ReminderPermissionNotice from './ReminderPermissionNotice';

/** Settings: shows whether this browser can deliver reminders and lets the user turn them on. */
const NotificationSettingsCard = () => {
  const perm = useNotificationPermission();
  const label = { checking: 'Checking…', granted: 'On for this browser', default: 'Not set up', denied: 'Blocked in the browser', unsupported: 'Not supported in this browser' }[perm.state];
  return (
    <Card className="bg-[var(--bg-card)] border border-[var(--border-default)] rounded-[16px] overflow-hidden shadow-[var(--shadow-card)]">
      <div className="p-5 border-b border-[var(--border-default)]">
        <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">Notifications</h3>
      </div>
      <CardContent className="p-6 space-y-4">
        <div>
          <p className="text-[14px] font-semibold text-[var(--text-primary)]" data-testid="notif-status">{label}</p>
          <p className="text-[12px] text-[var(--text-muted)] mt-0.5">Reminders you set on the web are delivered to this browser as notifications.</p>
        </div>
        <ReminderPermissionNotice state={perm.state} browser={perm.browser} hasReminder={false} onAllow={() => void perm.request()} onRecheck={() => void perm.recheck()} />
      </CardContent>
    </Card>
  );
};

export default NotificationSettingsCard;
