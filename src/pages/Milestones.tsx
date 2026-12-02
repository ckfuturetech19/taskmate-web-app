import { useState } from 'react';
import { Bell, BellOff, Loader2, Pencil, Plus, Target, Trash2 } from 'lucide-react';
import AppLayout from '@/components/app/AppLayout';
import { EmptyState, ErrorNotice, Panel, SkeletonRows, btnPrimary, btnSecondary, inputCls } from '@/components/app/kit';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useEntitlement } from '@/contexts/EntitlementContext';
import { useUpgradeGate } from '@/components/premium/UpgradeGate';
import { useMilestones } from '@/hooks/useLiveData';
import { MilestoneService } from '@/services/milestoneService';
import { milestoneProgress, type MilestoneDoc } from '@/data/model';
import { FREE_LIMITS } from '@/lib/entitlements';
import { toast } from '@/hooks/use-toast';

const TYPES = [
  ['custom', 'Custom'], ['internship', 'Internship'], ['job', 'Job'], ['relationship', 'Relationship'], ['marriage', 'Marriage'],
  ['education', 'Education'], ['fitness', 'Fitness'], ['learning', 'Learning'], ['savings', 'Savings'], ['business', 'Business'], ['habit', 'Habit'],
] as const;
const INTERVALS = [['monthly', 'Monthly'], ['quarterly', 'Quarterly'], ['half_yearly', 'Half yearly'], ['yearly', 'Yearly']] as const;

const dateInput = (iso?: string | null) => (iso ? iso.slice(0, 10) : '');
const fmt = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');

const duration = (days: number) => {
  if (days < 31) return `${days} ${days === 1 ? 'day' : 'days'}`;
  const m = Math.floor(days / 30.44);
  if (m < 12) return `${m} ${m === 1 ? 'month' : 'months'}`;
  const y = Math.floor(m / 12);
  const rest = m % 12;
  return `${y} ${y === 1 ? 'year' : 'years'}${rest ? ` ${rest} mo` : ''}`;
};

const Row = ({ m, onEdit, onDelete, onToggle }: { m: MilestoneDoc; onEdit: () => void; onDelete: () => void; onToggle: () => void }) => {
  const p = milestoneProgress(m);
  return (
    <li className="border-b border-slate-100 px-4 py-4 last:border-0 dark:border-white/5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[16px] font-semibold text-slate-900 dark:text-slate-100">{m.title}</h3>
          <p className="mt-0.5 text-[13px] capitalize text-slate-500 dark:text-slate-400">{m.type} · started {fmt(m.startDate)}{m.endDate ? ` · target ${fmt(m.endDate)}` : ''}</p>
          {m.description && <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{m.description}</p>}
        </div>
        <div className="flex shrink-0 items-center">
          <button type="button" onClick={onToggle} aria-pressed={m.notificationEnabled} aria-label={m.notificationEnabled ? 'Turn reminders off' : 'Turn reminders on'} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5">
            {m.notificationEnabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
          </button>
          <button type="button" onClick={onEdit} aria-label={`Edit ${m.title}`} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5"><Pencil className="h-4 w-4" /></button>
          <button type="button" onClick={onDelete} aria-label={`Delete ${m.title}`} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-400/10"><Trash2 className="h-4 w-4" /></button>
        </div>
      </div>
      <div className="mt-3">
        {p.percent !== null ? (
          <>
            <div className="mb-1.5 flex justify-between text-[13px] text-slate-600 dark:text-slate-300">
              <span>{p.done ? 'Target reached' : `${p.daysRemaining} ${p.daysRemaining === 1 ? 'day' : 'days'} left`}</span>
              <span className="tabular-nums font-medium">{p.percent}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10" role="progressbar" aria-label={`${m.title} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.percent}>
              <div className="h-full rounded-full bg-[#7a54b8] dark:bg-[#b79cff]" style={{ width: `${p.percent}%` }} />
            </div>
          </>
        ) : (
          <p className="text-[13px] text-slate-600 dark:text-slate-300">{duration(p.daysElapsed)} so far</p>
        )}
      </div>
    </li>
  );
};

interface FormState { title: string; description: string; type: string; startDate: string; endDate: string; notificationEnabled: boolean; intervalType: string }
const blank = (): FormState => ({ title: '', description: '', type: 'custom', startDate: new Date().toISOString().slice(0, 10), endDate: '', notificationEnabled: true, intervalType: 'monthly' });

const Milestones = () => {
  const { entitlement, can, loading: planLoading } = useEntitlement();
  const { gateFor, handleError } = useUpgradeGate();
  const { data, loading, error } = useMilestones();
  const [editing, setEditing] = useState<{ id: string | null } | null>(null);
  const [form, setForm] = useState<FormState>(blank());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [del, setDel] = useState<MilestoneDoc | null>(null);

  const openCreate = () => {
    const d = can('milestone.create', { milestones: data.length });
    if (!d.allowed) return gateFor('milestone.create', d);
    setForm(blank());
    setFormError('');
    setEditing({ id: null });
  };
  const openEdit = (m: MilestoneDoc) => {
    setForm({ title: m.title, description: m.description, type: m.type, startDate: dateInput(m.startDate), endDate: dateInput(m.endDate), notificationEnabled: m.notificationEnabled, intervalType: m.intervalType });
    setFormError('');
    setEditing({ id: m.id });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return setFormError('Give your milestone a title.');
    if (!form.startDate) return setFormError('Choose a start date.');
    if (form.endDate && form.endDate <= form.startDate) return setFormError('The target date must be after the start date.');
    setSaving(true);
    setFormError('');
    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      type: form.type,
      startDate: new Date(form.startDate).toISOString(),
      endDate: form.endDate ? new Date(form.endDate).toISOString() : null,
      notificationEnabled: form.notificationEnabled,
      intervalType: form.intervalType,
    };
    try {
      if (editing?.id) await MilestoneService.updateMilestone(editing.id, payload);
      else await MilestoneService.createMilestone(payload);
      setEditing(null);
    } catch (err) {
      if (handleError(err)) setEditing(null);
      else setFormError(err instanceof Error ? err.message : 'Could not save the milestone.');
    } finally {
      setSaving(false);
    }
  };

  const addBtn = (
    <button type="button" onClick={openCreate} disabled={planLoading} className={btnPrimary}>
      <Plus className="h-4 w-4" aria-hidden="true" /> <span className="max-sm:sr-only">New milestone</span>
    </button>
  );
  const usage = !entitlement.isPro && !entitlement.isUnverified ? `${data.length} of ${FREE_LIMITS.milestones} milestone used on the Free plan` : null;
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <AppLayout title="Milestones" actions={addBtn}>
      <div className="space-y-4">
        {usage && <p className="text-[13px] text-slate-500 dark:text-slate-400">{usage}</p>}
        {error ? (
          <ErrorNotice title="Could not load milestones" body={error.message} />
        ) : loading ? (
          <Panel><SkeletonRows rows={2} /></Panel>
        ) : data.length === 0 ? (
          <Panel>
            <EmptyState icon={Target} title="No milestones yet" body="Track the days since something important began, or count toward a target date. Milestones sync with the Android app." action={addBtn} />
          </Panel>
        ) : (
          <Panel>
            <ul>
              {data.map((m) => (
                <Row
                  key={m.id}
                  m={m}
                  onEdit={() => openEdit(m)}
                  onDelete={() => setDel(m)}
                  onToggle={() => MilestoneService.updateMilestone(m.id, { notificationEnabled: !m.notificationEnabled }).catch(() => toast({ title: 'Could not update the reminder', variant: 'destructive' }))}
                />
              ))}
            </ul>
          </Panel>
        )}
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && !saving && setEditing(null)}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-[480px]">
          <DialogTitle className="text-lg font-semibold">{editing?.id ? 'Edit milestone' : 'New milestone'}</DialogTitle>
          <DialogDescription className="sr-only">Milestone details</DialogDescription>
          <form onSubmit={submit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="ms-title" className="mb-1.5 block text-sm font-medium">Title</label>
              <input id="ms-title" value={form.title} onChange={(e) => set('title', e.target.value)} className={inputCls} maxLength={120} autoFocus />
            </div>
            <div>
              <label htmlFor="ms-desc" className="mb-1.5 block text-sm font-medium">Description <span className="font-normal text-slate-500">(optional)</span></label>
              <textarea id="ms-desc" value={form.description} onChange={(e) => set('description', e.target.value)} rows={3} className={`${inputCls} h-auto py-2`} maxLength={500} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="ms-type" className="mb-1.5 block text-sm font-medium">Type</label>
                <select id="ms-type" value={form.type} onChange={(e) => set('type', e.target.value)} className={inputCls}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              </div>
              <div>
                <label htmlFor="ms-int" className="mb-1.5 block text-sm font-medium">Remind me</label>
                <select id="ms-int" value={form.intervalType} onChange={(e) => set('intervalType', e.target.value)} className={inputCls}>{INTERVALS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              </div>
              <div>
                <label htmlFor="ms-start" className="mb-1.5 block text-sm font-medium">Start date</label>
                <input id="ms-start" type="date" value={form.startDate} onChange={(e) => set('startDate', e.target.value)} className={inputCls} />
              </div>
              <div>
                <label htmlFor="ms-end" className="mb-1.5 block text-sm font-medium">Target date <span className="font-normal text-slate-500">(optional)</span></label>
                <input id="ms-end" type="date" value={form.endDate} onChange={(e) => set('endDate', e.target.value)} className={inputCls} />
              </div>
            </div>
            <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" checked={form.notificationEnabled} onChange={(e) => set('notificationEnabled', e.target.checked)} className="h-4 w-4 accent-[#7a54b8]" /> Send reminders on the mobile app</label>
            {formError && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{formError}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" className={btnSecondary} onClick={() => setEditing(null)} disabled={saving}>Cancel</button>
              <button type="submit" className={btnPrimary} disabled={saving}>{saving && <Loader2 className="h-4 w-4 animate-spin" />} {editing?.id ? 'Save changes' : 'Create milestone'}</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!del} onOpenChange={(o) => !o && setDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this milestone?</AlertDialogTitle>
            <AlertDialogDescription>"{del?.title}" will be removed from the web and the mobile app.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { const m = del; setDel(null); if (m) MilestoneService.deleteMilestone(m.id).catch(() => toast({ title: 'Could not delete the milestone', variant: 'destructive' })); }}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
};

export default Milestones;
