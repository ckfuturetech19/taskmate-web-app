import { useEffect, useRef } from 'react';
import type { CalendarView } from '@/lib/calendarUtils';

export interface CalendarKeyHandlers {
  setView: (v: CalendarView) => void;
  today: () => void;
  prev: () => void;
  next: () => void;
  goToDate: () => void;
  /** C: quick create at the default time. */
  create?: () => void;
  /** Shift+C: the full editor for a new event. */
  createFull?: () => void;
  /** E: edit the selected event. */
  edit?: () => void;
  /** Delete or Backspace: delete the selected event. */
  remove?: () => void;
  /** Z: undo the last change. */
  undo?: () => void;
  /** /: open search. */
  search?: () => void;
  /** S: open settings. */
  settings?: () => void;
  /** Ctrl+P: open the print preview. */
  print?: () => void;
  /** ? or Ctrl+/: open the keyboard shortcut list. */
  help?: () => void;
}

const VIEW_KEYS: Record<string, CalendarView> = {
  d: 'day',
  '1': 'day',
  w: 'week',
  '2': 'week',
  m: 'month',
  '3': 'month',
  x: 'custom',
  '4': 'custom',
  a: 'schedule',
  '5': 'schedule',
  y: 'year',
  '6': 'year',
};

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT';
}

/**
 * Calendar keyboard shortcuts from the master prompt: D/1 W/2 M/3 X/4 A/5 Y/6, T for today,
 * P or K for previous, N or J for next, G for go to date, C create, Shift+C full create,
 * E edit, Delete remove, Z undo.
 * Ignored while typing, while a modifier is held, or while a dialog or menu is open.
 */
export function useCalendarKeys(handlers: CalendarKeyHandlers, enabled = true) {
  const ref = useRef(handlers);
  ref.current = handlers;

  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"][data-state="open"], [role="menu"][data-state="open"]')) return;
      const k = e.key.toLowerCase();
      const h = ref.current;
      // Ctrl+P and Ctrl+/ work even while typing, as browsers and editors do.
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        if (k === 'p' && h.print) {
          e.preventDefault();
          h.print();
        } else if (k === '/' && h.help) {
          e.preventDefault();
          h.help();
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (h.remove) {
          e.preventDefault();
          h.remove();
        }
        return;
      }
      const view = VIEW_KEYS[k];
      if (view && !e.shiftKey) {
        e.preventDefault();
        h.setView(view);
        return;
      }
      switch (k) {
        case 't':
          e.preventDefault();
          h.today();
          break;
        case 'p':
        case 'k':
          e.preventDefault();
          h.prev();
          break;
        case 'n':
        case 'j':
          e.preventDefault();
          h.next();
          break;
        case 'g':
          e.preventDefault();
          h.goToDate();
          break;
        case '/':
          if (h.search) {
            e.preventDefault();
            h.search();
          }
          break;
        case '?':
          if (h.help) {
            e.preventDefault();
            h.help();
          }
          break;
        case 's':
          if (h.settings && !e.shiftKey) {
            e.preventDefault();
            h.settings();
          }
          break;
        case 'c':
          if (e.shiftKey && h.createFull) {
            e.preventDefault();
            h.createFull();
          } else if (!e.shiftKey && h.create) {
            e.preventDefault();
            h.create();
          }
          break;
        case 'e':
          if (h.edit) {
            e.preventDefault();
            h.edit();
          }
          break;
        case 'z':
          if (h.undo) {
            e.preventDefault();
            h.undo();
          }
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
}
