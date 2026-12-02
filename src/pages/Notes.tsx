import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, FileText, Loader2, Plus, Search, Trash2, TriangleAlert } from 'lucide-react';
import AppLayout from '@/components/app/AppLayout';
import NoteEditor from '@/components/notes/NoteEditor';
import { EmptyState, ErrorNotice, SkeletonRows, btnPrimary, btnSecondary, inputCls } from '@/components/app/kit';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useAuth } from '@/contexts/AuthContext';
import { useEntitlement } from '@/contexts/EntitlementContext';
import { useUpgradeGate } from '@/components/premium/UpgradeGate';
import { useNotes } from '@/hooks/useLiveData';
import { NoteService } from '@/services/noteService';
import { FREE_LIMITS } from '@/lib/entitlements';
import { extractTextFromHtml } from '@/lib/htmlUtils';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

type SaveState = 'saved' | 'dirty' | 'saving' | 'error';

/** The mobile app stores plain/markdown text, the web editor HTML. Plain text is wrapped so line breaks survive. */
const toEditorHtml = (content: string) => {
  if (!content) return '';
  if (/<[a-z][\s\S]*>/i.test(content)) return content;
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return content.split('\n').map((l) => `<p>${esc(l)}</p>`).join('');
};

const SAVE_LABEL: Record<SaveState, string> = { saved: 'Saved', dirty: 'Unsaved changes', saving: 'Saving…', error: 'Not saved' };

/* ------------------------------------------------------------------ editor */

const Editor = ({ noteId, onDeleted }: { noteId: string; onDeleted: () => void }) => {
  const notes = useNotes();
  const note = notes.data.find((n) => n.id === noteId);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [state, setState] = useState<SaveState>('saved');
  const [confirm, setConfirm] = useState(false);
  const loadedFor = useRef<string | null>(null);
  const draft = useRef({ title: '', content: '' });
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const dirty = useRef(false);

  // Load when the selected note changes; follow remote changes (mobile) only while the user has no unsaved edits.
  useEffect(() => {
    if (!note) return;
    if (loadedFor.current !== note.id) {
      loadedFor.current = note.id;
      draft.current = { title: note.title, content: note.content };
      setTitle(note.title);
      setContent(toEditorHtml(note.content));
      setState('saved');
      dirty.current = false;
    } else if (!dirty.current && (note.title !== draft.current.title || note.content !== draft.current.content)) {
      draft.current = { title: note.title, content: note.content };
      setTitle(note.title);
      setContent(toEditorHtml(note.content));
    }
  }, [note]);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (!dirty.current || !loadedFor.current) return;
    const id = loadedFor.current;
    const snapshot = { ...draft.current };
    setState('saving');
    try {
      await NoteService.updateNote(id, snapshot);
      if (draft.current.title === snapshot.title && draft.current.content === snapshot.content) {
        dirty.current = false;
        setState('saved');
      } else {
        setState('dirty');
      }
    } catch {
      setState('error');
    }
  }, []);

  const schedule = () => {
    dirty.current = true;
    setState('dirty');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 900);
  };

  // Save pending edits when leaving; warn if the tab closes with unsaved work.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current) { e.preventDefault(); e.returnValue = ''; }
    };
    window.addEventListener('beforeunload', warn);
    return () => { window.removeEventListener('beforeunload', warn); void flush(); };
  }, [flush, noteId]);

  if (notes.loading && !note) return <div className="p-6"><SkeletonRows rows={3} /></div>;
  if (!note) return <EmptyState icon={FileText} title="Note not found" body="It may have been deleted on another device." action={<Link to="/notes" className={btnSecondary}>Back to notes</Link>} />;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-12 shrink-0 items-center gap-3 border-b border-slate-200 px-4 dark:border-white/10">
        <Link to="/notes" aria-label="Back to notes" className="-ml-1 flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5 lg:hidden"><ArrowLeft className="h-4 w-4" /></Link>
        <span role="status" aria-live="polite" className={cn('flex items-center gap-1.5 text-[13px]', state === 'error' ? 'text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400')}>
          {state === 'saving' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {state === 'saved' && <Check className="h-3.5 w-3.5 text-[#2f9e97]" />}
          {state === 'error' && <TriangleAlert className="h-3.5 w-3.5" />}
          {SAVE_LABEL[state]}
          {state === 'error' && <button type="button" onClick={() => void flush()} className="ml-1 font-medium underline">Retry</button>}
        </span>
        <div className="flex-1" />
        <button type="button" onClick={() => setConfirm(true)} aria-label="Delete note" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-400/10"><Trash2 className="h-4 w-4" /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[760px] px-5 py-6">
          <label className="sr-only" htmlFor="note-title">Note title</label>
          <input
            id="note-title"
            value={title}
            onChange={(e) => { setTitle(e.target.value); draft.current.title = e.target.value; schedule(); }}
            placeholder="Untitled"
            className="w-full bg-transparent text-[26px] font-semibold tracking-tight text-slate-900 outline-none placeholder:text-slate-300 dark:text-white dark:placeholder:text-slate-600"
          />
          <div className="mt-4">
            <NoteEditor content={content} onChange={(html) => { if (html !== draft.current.content) { draft.current.content = html; schedule(); } }} />
          </div>
        </div>
      </div>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this note?</AlertDialogTitle>
            <AlertDialogDescription>"{note.title || 'Untitled'}" will be deleted from the web and the mobile app. This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={async () => {
              dirty.current = false; clearTimeout(timer.current);
              try { await NoteService.deleteNote(note.id); onDeleted(); } catch (e) { toast({ title: 'Could not delete the note', description: e instanceof Error ? e.message : undefined, variant: 'destructive' }); }
            }}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

/* -------------------------------------------------------------------- page */

const Notes = () => {
  const { noteId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { entitlement, can, loading: planLoading } = useEntitlement();
  const { gateFor, handleError } = useUpgradeGate();
  const notes = useNotes();
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return notes.data.filter((n) => !needle || `${n.title} ${extractTextFromHtml(n.content)}`.toLowerCase().includes(needle));
  }, [notes.data, q]);

  const create = async () => {
    if (creating || !user) return;
    const d = can('note.create', { notes: notes.data.length });
    if (!d.allowed) return gateFor('note.create', d);
    setCreating(true);
    try {
      const n = await NoteService.createNote({ title: '', content: '' });
      navigate(`/notes/${n.data.id}`);
    } catch (e) {
      if (!handleError(e)) toast({ title: 'Could not create the note', description: e instanceof Error ? e.message : undefined, variant: 'destructive' });
    } finally {
      setCreating(false);
    }
  };

  const usage = !entitlement.isPro && !entitlement.isUnverified ? `${notes.data.length} of ${FREE_LIMITS.notes} notes` : null;
  const newBtn = (
    <button type="button" onClick={create} disabled={creating || planLoading} className={btnPrimary}>
      {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" aria-hidden="true" />} <span className="max-sm:sr-only">New note</span>
    </button>
  );

  return (
    <AppLayout title="Notes" actions={newBtn} fullBleed>
      <div className="flex h-[calc(100dvh-56px)]">
        <aside className={cn('w-full shrink-0 flex-col border-r border-slate-200 bg-white dark:border-white/10 dark:bg-[#101016] lg:flex lg:w-[320px]', noteId ? 'hidden' : 'flex')}>
          <div className="space-y-2 border-b border-slate-200 p-3 dark:border-white/10">
            <label className="relative block">
              <span className="sr-only">Search notes</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search notes" className={cn(inputCls, 'pl-9')} />
            </label>
            {usage && <p className="px-1 text-xs text-slate-500 dark:text-slate-400">{usage} on the Free plan</p>}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {notes.error ? (
              <div className="p-3"><ErrorNotice title="Could not load notes" body={notes.error.message} /></div>
            ) : notes.loading ? (
              <SkeletonRows rows={4} />
            ) : list.length === 0 ? (
              <EmptyState icon={FileText} title={q ? 'No matching notes' : 'No notes yet'} body={q ? 'Try a different word.' : 'Write your first note. It syncs with the TaskMate Android app.'} action={!q ? newBtn : undefined} />
            ) : (
              <ul>
                {list.map((n) => (
                  <li key={n.id}>
                    <Link
                      to={`/notes/${n.id}`}
                      aria-current={n.id === noteId ? 'page' : undefined}
                      className={cn('block border-b border-slate-100 px-4 py-3 dark:border-white/5', n.id === noteId ? 'bg-[#7a54b8]/[0.07] dark:bg-[#b79cff]/[0.08]' : 'hover:bg-slate-50 dark:hover:bg-white/[0.03]')}
                    >
                      <span className="block truncate text-[15px] font-medium text-slate-900 dark:text-slate-100">{n.title || 'Untitled'}</span>
                      <span className="mt-0.5 line-clamp-2 block text-[13px] leading-snug text-slate-500 dark:text-slate-400">{extractTextFromHtml(n.content) || 'Empty note'}</span>
                      <span className="mt-1 block text-xs text-slate-400">{new Date(n.updatedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        <section className={cn('min-w-0 flex-1 bg-white dark:bg-[#0c0c11]', noteId ? 'block' : 'hidden lg:block')}>
          {noteId ? (
            <Editor key={noteId} noteId={noteId} onDeleted={() => navigate('/notes')} />
          ) : (
            <div className="flex h-full items-center justify-center">
              <EmptyState icon={FileText} title="Select a note" body="Choose a note from the list, or start a new one." />
            </div>
          )}
        </section>
      </div>
    </AppLayout>
  );
};

export default Notes;
