import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CornerDownLeft, Sparkles, X } from 'lucide-react';
import { formatDue, parseCapture, removeToken, tokenize, type TokenKind } from '@/lib/quickCapture';
import { capturedToTask } from '@/lib/captureToTask';
import { inputCls } from '@/components/app/kit';
import { cn } from '@/lib/utils';
import type { Task } from '@/types/task';

interface Props {
  allowReminder: boolean;
  nextColorIndex: number;
  onAdd: (tasks: Array<Partial<Task> & { title: string }>) => Promise<void>;
}

/** Colour of each token, in the line and in its chip. */
const TOKEN_STYLE: Record<TokenKind, string> = {
  priority: 'bg-amber-100 text-amber-900 dark:bg-amber-400/20 dark:text-amber-200',
  project: 'bg-sky-100 text-sky-900 dark:bg-sky-400/20 dark:text-sky-200',
  label: 'bg-violet-100 text-violet-900 dark:bg-violet-400/20 dark:text-violet-200',
  assignee: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-400/20 dark:text-emerald-200',
};

const P_NAME: Record<string, string> = { '1': 'High', '2': 'Medium', '3': 'Low', '4': 'No priority' };

const chipLabel = (text: string, kind: TokenKind) =>
  kind === 'priority' ? `${text.toLowerCase()} · ${P_NAME[text[1]]}` : text;

/**
 * One line to add tasks the way you say them: "Review doc tomorrow at 5pm p1 #work @desk +maya".
 * Tokens are highlighted in the line and listed as chips; a chip's x removes its token.
 * Enter adds the tasks, Esc clears the line.
 */
const QuickAdd = ({ allowReminder, nextColorIndex, onAdd }: Props) => {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  const parsed = useMemo(() => (text.trim().length >= 2 ? parseCapture(text) : []), [text]);
  const segments = useMemo(() => tokenize(text), [text]);
  const chips = useMemo(() => {
    const seen = new Set<string>();
    return segments.filter((s): s is { text: string; kind: TokenKind } => {
      if (!s.kind || seen.has(s.text)) return false;
      seen.add(s.text);
      return true;
    });
  }, [segments]);

  // The highlighted copy sits under the transparent input; keep it scrolled the same way when the line is long.
  useLayoutEffect(() => {
    if (mirrorRef.current && inputRef.current) mirrorRef.current.scrollLeft = inputRef.current.scrollLeft;
  }, [text]);

  const submit = async () => {
    if (!parsed.length || busy) return;
    setBusy(true);
    try {
      await onAdd(parsed.map((c, i) => capturedToTask(c, { allowReminder, colorIndex: (nextColorIndex + i) % 12 })));
      setText('');
    } finally {
      setBusy(false);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void submit();
    } else if (e.key === 'Escape') {
      setText('');
      e.currentTarget.blur();
    }
  };

  return (
    <div>
      <label className="relative block">
        <span className="sr-only">Quick add a task</span>
        <Sparkles className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7a54b8] dark:text-[#b79cff]" aria-hidden="true" />
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onScroll={(e) => { if (mirrorRef.current) mirrorRef.current.scrollLeft = e.currentTarget.scrollLeft; }}
          onKeyDown={onKeyDown}
          placeholder="Try: Review doc tomorrow at 5pm p1 #work"
          className={cn(inputCls, 'pl-9 pr-16 text-transparent caret-slate-900 dark:caret-slate-100')}
          data-testid="quick-add"
          maxLength={300}
        />
        <div
          ref={mirrorRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre px-3 pl-9 pr-16 text-sm text-slate-900 dark:text-slate-100"
          data-testid="quick-add-mirror"
        >
          {segments.map((s, i) =>
            s.kind ? (
              <span key={i} className={cn('rounded-sm', TOKEN_STYLE[s.kind])}>{s.text}</span>
            ) : (
              <span key={i}>{s.text}</span>
            ),
          )}
        </div>
        <kbd className="pointer-events-none absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-1 rounded border border-slate-300 px-1.5 py-0.5 text-[11px] text-slate-500 dark:border-white/15 dark:text-slate-400"><CornerDownLeft className="h-3 w-3" aria-hidden="true" />Enter</kbd>
      </label>

      {chips.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Quick Add tokens" data-testid="quick-add-chips">
          {chips.map((c) => (
            <li key={c.text} className={cn('inline-flex items-center gap-1 rounded-full py-0.5 pl-2.5 pr-1 text-[12px] font-medium', TOKEN_STYLE[c.kind])}>
              {chipLabel(c.text, c.kind)}
              <button
                type="button"
                onClick={() => setText((t) => removeToken(t, c.text))}
                aria-label={`Remove ${c.text}`}
                className="rounded-full p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {parsed.length > 0 && (
        <ul className="mt-2 space-y-1" aria-label="Preview" data-testid="quick-add-preview">
          {parsed.map((c, i) => (
            <li key={i} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-slate-600 dark:text-slate-400">
              <span className="font-medium text-slate-900 dark:text-slate-100">{c.title}</span>
              <span>{formatDue(c)}</span>
              {c.repeat && <span>· {c.repeat}</span>}
              {c.priority && <span className="capitalize">· {c.priority} priority</span>}
              {c.project && <span>· #{c.project}</span>}
              {c.labels.map((label) => <span key={label}>· @{label}</span>)}
              {c.assignee && <span>· for {c.assignee}</span>}
              {c.reminder && <span>· {allowReminder ? 'reminder' : 'no reminder (notifications are off)'}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default QuickAdd;
