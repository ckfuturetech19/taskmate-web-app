import { useEffect, useState } from 'react';
import { BellPlus, CalendarClock, MapPin, type LucideIcon } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useUpgradeGate } from './UpgradeGate';
import { FIELD_COPY, type PaidField } from '@/lib/paidFields';

const ART: Record<PaidField, LucideIcon> = {
  deadline: CalendarClock,
  extraReminder: BellPlus,
  location: MapPin,
};

interface Props {
  /** The locked field that was clicked, or null when the dialog is closed. */
  field: PaidField | null;
  onClose: () => void;
}

/**
 * The dialog a locked field opens: what the field does, one everyday example, and Cancel or Upgrade.
 * It changes no data. Upgrade closes it and opens the general Pro dialog.
 */
export const LockedFieldDialog = ({ field, onClose }: Props) => {
  const { openGate } = useUpgradeGate();
  // Keep the last field while the dialog fades out, so it does not go blank on close.
  const [last, setLast] = useState<PaidField | null>(field);
  useEffect(() => {
    if (field) setLast(field);
  }, [field]);
  // Read the field from props on the first render too, so the title is there when the dialog mounts.
  const shown = field ?? last;

  const copy = shown ? FIELD_COPY[shown] : null;
  const Art = shown ? ART[shown] : null;

  return (
    <Dialog open={!!field} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="gap-0 overflow-hidden border-slate-200 bg-white p-0 shadow-xl dark:border-white/10 dark:bg-[#14141c] sm:max-w-[420px]"
        data-testid="locked-field-dialog"
      >
        {copy && Art && (
          <div className="p-6 sm:p-7">
            <div className="flex h-28 items-center justify-center rounded-xl bg-gradient-to-br from-[#7a54b8]/15 to-[#2f9e97]/15 dark:from-[#b79cff]/15 dark:to-[#4ABFB8]/15" aria-hidden="true">
              <Art className="h-12 w-12 text-[#6d48b8] dark:text-[#cdbbff]" strokeWidth={1.5} />
            </div>
            <DialogTitle className="mt-5 text-lg font-semibold leading-snug tracking-tight text-slate-900 dark:text-white">{copy.title}</DialogTitle>
            <DialogDescription className="mt-2 text-[14px] leading-relaxed text-slate-600 dark:text-slate-400">{copy.body}</DialogDescription>
            <div className="mt-4 rounded-lg bg-slate-50 p-3 dark:bg-white/[0.04]">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">For example</p>
              <p className="mt-1 text-[14px] text-slate-700 dark:text-slate-300">{copy.example}</p>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-10 items-center justify-center rounded-lg px-4 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (shown) openGate({ kind: 'field', field: shown });
                }}
                className="inline-flex h-10 items-center justify-center rounded-lg bg-[#7a54b8] px-4 text-sm font-semibold text-white hover:bg-[#6a47a6]"
              >
                Upgrade
              </button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default LockedFieldDialog;
