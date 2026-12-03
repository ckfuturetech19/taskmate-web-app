import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, ChevronRight, X } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import { useOnboardingAnswers } from '@/hooks/useOnboarding';
import { setChecklistClosed, setGuideLesson } from '@/data/onboardingRepo';
import { CHECKLIST_POINTS, GUIDE_GROUPS, GUIDE_LESSONS, GUIDE_TOTAL, guideProgress } from '@/lib/setupGuide';
import { cn } from '@/lib/utils';
import { clearWelcome, peekWelcome } from '@/lib/sessionHint';

/**
 * The setup checklist on the dashboard: percent done, a bar, and the guide. Progress and the close
 * choice are saved on the user's profile, so they survive a reload. The welcome dialog opens once
 * after onboarding (the route state `welcome` is cleared straight away, so a reload does not repeat it).
 */
const SetupChecklist = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const uid = user?.id ?? '';
  const { answers, loaded } = useOnboardingAnswers(uid || null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(() => peekWelcome() || !!(location.state as { welcome?: boolean } | null)?.welcome);

  // Open once: clear both the session flag and the route state, so a reload does not repeat it.
  useEffect(() => {
    if (!welcomeOpen) return;
    clearWelcome();
    if ((location.state as { welcome?: boolean } | null)?.welcome) navigate(location.pathname, { replace: true, state: null });
  }, [welcomeOpen, location.pathname, location.state, navigate]);

  // The account menu's "Setup guide" item lands here with ?guide=1: show the card again and open the guide.
  useEffect(() => {
    if (searchParams.get('guide') !== '1' || !uid) return;
    setGuideOpen(true);
    setSearchParams({}, { replace: true });
    void setChecklistClosed(uid, false).catch(() => toast.error('Could not show the checklist. Try again.'));
  }, [searchParams, setSearchParams, uid]);

  const done = answers.guideDone ?? [];
  const progress = guideProgress(done);
  const firstName = (user?.displayName || '').split(' ')[0];

  const toggle = async (lessonId: string, on: boolean) => {
    if (!uid) return;
    const firstEver = done.length === 0;
    try {
      await setGuideLesson(uid, lessonId, on);
    } catch {
      toast.error('Could not save that lesson. Check your connection and try again.');
      return;
    }
    if (!on) return;
    const after = guideProgress([...done, lessonId]);
    toast(
      firstEver ? `Nice work${firstName ? `, ${firstName}` : ''}. You are ${after.percent}% through setup.` : '1 task completed',
      { action: { label: 'Undo', onClick: () => void setGuideLesson(uid, lessonId, false) } },
    );
  };

  const close = async () => {
    if (!uid) return;
    try {
      await setChecklistClosed(uid, true);
    } catch {
      toast.error('Could not hide the checklist. Try again.');
    }
  };

  const openGuide = () => {
    setWelcomeOpen(false);
    setGuideOpen(true);
  };

  const showCard = loaded && !answers.checklistClosed;

  return (
    <>
      {showCard && (
        <section aria-labelledby="setup-checklist-title" className="rounded-xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-[#12121a] sm:p-5" data-testid="setup-checklist">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="setup-checklist-title" className="text-[15px] font-semibold text-slate-900 dark:text-white">Finish your setup</h2>
              <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">
                {progress.points} of {CHECKLIST_POINTS} points · {progress.done} of {GUIDE_TOTAL} lessons
              </p>
            </div>
            <button type="button" onClick={close} aria-label="Hide the setup checklist" className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <div role="progressbar" aria-label="Setup progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent} className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
              <div className="h-full rounded-full bg-[#8B65C8] transition-[width] duration-[250ms] ease-out motion-reduce:transition-none" style={{ width: `${progress.percent}%` }} />
            </div>
            <span className="w-10 text-right text-sm font-semibold tabular-nums text-slate-900 dark:text-white" data-testid="setup-percent">{progress.percent}%</span>
          </div>
          <button type="button" onClick={() => setGuideOpen(true)} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-[#6d48b8] hover:underline dark:text-[#b79cff]">
            Open the setup guide <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </section>
      )}

      <Dialog open={welcomeOpen} onOpenChange={setWelcomeOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Welcome to TaskMate{firstName ? `, ${firstName}` : ''}</DialogTitle>
            <DialogDescription>
              The setup guide has {GUIDE_TOTAL} short lessons. Each one is a real task you can finish in the app, and the checklist on this page tracks them.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setWelcomeOpen(false)} className="h-9 rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/5">Not now</button>
            <button type="button" onClick={openGuide} className="h-9 rounded-lg bg-[#7a54b8] px-4 text-sm font-semibold text-white hover:bg-[#6a47a6]">Open the setup guide</button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={guideOpen} onOpenChange={setGuideOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Setup guide</DialogTitle>
            <DialogDescription>{progress.done} of {GUIDE_TOTAL} done. Tick a lesson when you have tried it; you can untick it again.</DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-5">
            {GUIDE_GROUPS.map((group) => {
              const lessons = GUIDE_LESSONS.filter((l) => l.group === group);
              return (
                <section key={group} aria-label={group}>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{group}</h3>
                  <ul className="mt-2 space-y-1.5">
                    {lessons.map((lesson) => {
                      const isDone = done.includes(lesson.id);
                      return (
                        <li key={lesson.id}>
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={isDone}
                            onClick={() => void toggle(lesson.id, !isDone)}
                            className={cn(
                              'flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors',
                              isDone ? 'border-[#2f9e97]/40 bg-[#2f9e97]/5 dark:border-[#2f9e97]/30' : 'border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5',
                            )}
                          >
                            <span className={cn('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border', isDone ? 'border-[#2f9e97] bg-[#2f9e97] text-white' : 'border-slate-300 dark:border-white/20')} aria-hidden="true">
                              {isDone && <Check className="h-3.5 w-3.5" />}
                            </span>
                            <span className="min-w-0">
                              <span className={cn('block text-[14px] font-medium', isDone ? 'text-slate-400 line-through' : 'text-slate-900 dark:text-slate-100')}>{lesson.title}</span>
                              <span className="mt-0.5 block text-[12px] text-slate-500 dark:text-slate-400">{lesson.tip}</span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default SetupChecklist;
