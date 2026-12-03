import { useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { SHORTCUT_GROUPS, filterShortcutGroups } from '@/lib/calendarShortcuts';

interface KeyboardShortcutsDialogProps {
  open: boolean;
  onClose: () => void;
}

/** The "?" dialog: every calendar shortcut, grouped, with a search box. */
export default function KeyboardShortcutsDialog({ open, onClose }: KeyboardShortcutsDialogProps) {
  const [query, setQuery] = useState('');
  const groups = useMemo(() => filterShortcutGroups(SHORTCUT_GROUPS, query), [query]);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setQuery('');
          onClose();
        }
      }}
    >
      <DialogContent className="max-w-lg rounded-3xl">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>Press ? at any time to open this list.</DialogDescription>
        </DialogHeader>
        <Input aria-label="Search shortcuts" placeholder="Search shortcuts" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
        <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-1">
          {groups.length === 0 && <p className="text-sm text-[var(--text-secondary)]">No shortcut matches “{query}”.</p>}
          {groups.map((g) => (
            <section key={g.title} aria-label={g.title} className="space-y-1">
              <h3 className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">{g.title}</h3>
              <ul className="divide-y divide-[var(--border-default)]">
                {g.rows.map((r) => (
                  <li key={r.action} className="flex items-center justify-between gap-4 py-2 text-sm">
                    <span>{r.action}</span>
                    <kbd className="rounded-md border border-[var(--border-default)] bg-[var(--bg-base)] px-2 py-0.5 font-mono text-xs">{r.keys}</kbd>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
