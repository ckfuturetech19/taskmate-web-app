import { useEffect, useRef } from 'react';
import { Copy, ExternalLink, Trash2 } from 'lucide-react';
import { EVENT_COLORS } from './colors';

export interface ContextMenuState {
  x: number;
  y: number;
  /** Native events can be edited, coloured and deleted; tasks and Google events only open. */
  canEdit: boolean;
  label: string;
  currentColor: string | null;
}

interface EventContextMenuProps {
  menu: ContextMenuState;
  onClose: () => void;
  onOpen: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onColor: (hex: string | null) => void;
}

const WIDTH = 240;

/** Right-click menu on a grid item: open, duplicate, delete and a colour row (master prompt, section 4). */
export default function EventContextMenu({ menu, onClose, onOpen, onEdit, onDuplicate, onDelete, onColor }: EventContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [onClose]);

  const left = Math.min(menu.x, window.innerWidth - WIDTH - 12);
  const top = Math.min(menu.y, window.innerHeight - 320);

  const item = 'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)]';

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={`Actions for ${menu.label}`}
      data-state="open"
      style={{ top, left, width: WIDTH }}
      className="fixed z-50 space-y-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] p-1.5 shadow-[var(--shadow-modal)]"
    >
      <button type="button" role="menuitem" className={item} onClick={onOpen}>
        <ExternalLink className="h-4 w-4" aria-hidden="true" /> Open
      </button>
      {menu.canEdit && (
        <>
          <button type="button" role="menuitem" className={item} onClick={onEdit}>
            Edit
          </button>
          <button type="button" role="menuitem" className={item} onClick={onDuplicate}>
            <Copy className="h-4 w-4" aria-hidden="true" /> Duplicate
          </button>
          <div className="border-t border-[var(--border-default)] px-2 pb-1 pt-2">
            <p className="pb-1.5 text-xs text-[var(--text-secondary)]">Colour</p>
            <div className="grid grid-cols-8 gap-1.5" role="group" aria-label="Colour">
              <button
                type="button"
                aria-label="Default colour"
                title="Default colour"
                onClick={() => onColor(null)}
                className={`h-5 w-5 rounded-full border border-[var(--border-default)] text-[9px] ${menu.currentColor === null ? 'ring-2 ring-[var(--brand-purple)]' : ''}`}
              >
                ∅
              </button>
              {EVENT_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  aria-label={c.name}
                  title={c.name}
                  onClick={() => onColor(c.hex)}
                  className={`h-5 w-5 rounded-full ${menu.currentColor === c.hex ? 'ring-2 ring-[var(--brand-purple)]' : ''}`}
                  style={{ background: c.hex }}
                />
              ))}
            </div>
          </div>
          <button type="button" role="menuitem" className={`${item} text-red-500`} onClick={onDelete}>
            <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete
          </button>
        </>
      )}
    </div>
  );
}
