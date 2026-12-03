import { useEffect } from 'react';
import { Check } from 'lucide-react';
import { letterFor, type Choice } from '@/lib/onboarding';
import { cn } from '@/lib/utils';

interface ChoiceListProps {
  options: Choice[];
  /** The answer already saved, shown with an accent border and a tick (so Back shows the earlier choice). */
  value?: string | null;
  /** Called once per choice. The screen saves it and moves on. */
  onChoose: (id: string) => void;
  disabled?: boolean;
  label: string;
}

/**
 * Lettered single-choice rows. A click, or the letter key (A, B, C...) when no field has focus, picks a row.
 */
const ChoiceList = ({ options, value, onChoose, disabled = false, label }: ChoiceListProps) => {
  useEffect(() => {
    if (disabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      const index = e.key.length === 1 ? e.key.toUpperCase().charCodeAt(0) - 65 : -1;
      if (index >= 0 && index < options.length) onChoose(options[index].id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [options, onChoose, disabled]);

  return (
    <div role="group" aria-label={label} className="space-y-2.5">
      {options.map((option, index) => {
        const selected = value === option.id;
        return (
          <button
            key={option.id}
            type="button"
            disabled={disabled}
            aria-pressed={selected}
            onClick={() => onChoose(option.id)}
            className={cn(
              'mk-press flex w-full items-center gap-4 rounded-xl border bg-white px-4 py-3.5 text-left transition-colors duration-150 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white/[0.03] dark:hover:bg-white/[0.06]',
              selected ? 'border-[#8B65C8] ring-2 ring-[#8B65C8]/20 dark:border-[#b79cff]' : 'border-slate-200 dark:border-white/10',
            )}
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-300 text-xs font-semibold text-slate-500 dark:border-white/15 dark:text-slate-400" aria-hidden="true">
              {letterFor(index)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium text-slate-900 dark:text-white">{option.label}</span>
              {option.hint ? <span className="mt-0.5 block text-[13px] text-slate-500 dark:text-slate-400">{option.hint}</span> : null}
            </span>
            {selected ? <Check className="h-5 w-5 shrink-0 text-[#6d48b8] dark:text-[#b79cff]" aria-hidden="true" /> : null}
          </button>
        );
      })}
    </div>
  );
};

export default ChoiceList;
