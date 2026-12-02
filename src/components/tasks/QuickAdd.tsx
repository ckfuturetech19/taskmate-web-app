import { useMemo, useState } from 'react';
import { CornerDownLeft, Sparkles } from 'lucide-react';
import { formatDue, parseCapture } from '@/lib/quickCapture';
import { capturedToTask } from '@/lib/captureToTask';
import { inputCls } from '@/components/app/kit';
import { cn } from '@/lib/utils';
import type { Task } from '@/types/task';

interface Props {
  /** Pro: can create. Free: the bar is a locked entry point to the Pro explanation. */
  canManage: boolean;
  allowReminder: boolean;
  nextColorIndex: number;
  onLocked: () => void;
  onAdd: (tasks: Array<Partial<Task> & { title: string }>) => Promise<void>;
}

/** One line to add tasks the way you say them: "Pay rent every 1st at 9am", several with ";". */
const QuickAdd = ({ canManage, allowReminder, nextColorIndex, onLocked, onAdd }: Props) => {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const parsed = useMemo(() => (text.trim().length >= 2 ? parseCapture(text) : []), [text]);

  const submit = async () => {
    if (!canManage) return onLocked();
    if (!parsed.length || busy) return;
    setBusy(true);
    try {
      await onAdd(parsed.map((c, i) => capturedToTask(c, { allowReminder, colorIndex: (nextColorIndex + i) % 12 })));
      setText('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <label className="relative block">
        <span className="sr-only">Quick add a task</span>
        <Sparkles className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7a54b8] dark:text-[#b79cff]" aria-hidden="true" />
        <input
          value={text}
          onChange={(e) => canManage && setText(e.target.value)}
          onFocus={() => !canManage && onLocked()}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void submit(); } }}
          readOnly={!canManage}
          placeholder={canManage ? 'Add a task: "Pay rent every 1st at 9am"' : 'Quick add is part of Pro'}
          className={cn(inputCls, 'pl-9 pr-16')}
          data-testid="quick-add"
          maxLength={300}
        />
        <kbd className="pointer-events-none absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-1 rounded border border-slate-300 px-1.5 py-0.5 text-[11px] text-slate-500 dark:border-white/15 dark:text-slate-400"><CornerDownLeft className="h-3 w-3" aria-hidden="true" />Enter</kbd>
      </label>
      {canManage && parsed.length > 0 && (
        <ul className="mt-2 space-y-1" aria-label="Preview" data-testid="quick-add-preview">
          {parsed.map((c, i) => (
            <li key={i} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-slate-600 dark:text-slate-400">
              <span className="font-medium text-slate-900 dark:text-slate-100">{c.title}</span>
              <span>{formatDue(c)}</span>
              {c.repeat && <span>· {c.repeat}</span>}
              {c.priority && <span className="capitalize">· {c.priority} priority</span>}
              {c.reminder && <span>· {allowReminder ? 'reminder' : 'no reminder (notifications are off)'}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default QuickAdd;
