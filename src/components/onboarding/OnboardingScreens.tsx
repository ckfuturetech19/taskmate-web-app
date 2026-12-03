import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Check, Copy, Info, Loader2, User, Users } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useTaskContext } from '@/contexts/TaskContext';
import { btnOutline, btnPrimary } from '@/components/landing/primitives';
import BootSplash from '@/components/auth/BootSplash';
import ChoiceList from '@/components/onboarding/ChoiceList';
import OnboardingFrame from '@/components/onboarding/OnboardingFrame';
import { useOnboardingAnswers } from '@/hooks/useOnboarding';
import { readJoinCode, saveInvites, saveOnboarding, saveTeam, seedTeamTasks, type OnboardingAnswers } from '@/data/onboardingRepo';
import { capturedToTask } from '@/lib/captureToTask';
import { formatDue, parseCapture } from '@/lib/quickCapture';
import { markWelcome } from '@/lib/sessionHint';
import {
  CURRENT_TOOLS,
  isFreeEmailDomain,
  isStepId,
  nextStep,
  parseInviteEmails,
  prevStep,
  progressFor,
  REFERRAL_SOURCES,
  routeForStep,
  stepsFor,
  TEAM_SIZES,
  teamNameValid,
  TEAM_NAME_MAX,
  USE_CASES,
  WORK_STYLES,
  type OnboardingPath,
  type StepId,
} from '@/lib/onboarding';
import { cn } from '@/lib/utils';
import type { Task } from '@/types/task';

const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.ckfuturetech.taskmate';

const errorText = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Something went wrong. Please try again.');

/* ───────────────────────── shared product mocks (decorative) ───────────────────────── */

const MockCard = ({ children }: { children: ReactNode }) => (
  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-[#0a0a0f]">{children}</div>
);

const DefaultMock = () => (
  <div className="space-y-5">
    <MockCard>
      <p className="font-display text-base font-semibold text-slate-900 dark:text-white">Starter tasks</p>
      <ul className="mt-4 space-y-3">
        {['Read the quick start', 'Add your first task', 'Set one reminder'].map((t) => (
          <li key={t} className="flex items-center gap-3 text-[14px] text-slate-700 dark:text-slate-300">
            <span className="h-5 w-5 rounded-full border-2 border-[#4ABFB8]" /> {t}
          </li>
        ))}
      </ul>
    </MockCard>
    <div className="rounded-2xl border border-dashed border-slate-300 p-5 text-[13px] text-slate-600 dark:border-white/15 dark:text-slate-400">
      <p className="font-semibold text-slate-900 dark:text-white">TaskMate on Android</p>
      <p className="mt-1">Your tasks sync to the Android app. Get it on Google Play.</p>
      <a href={PLAY_STORE_URL} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex text-[13px] font-semibold text-[#6d48b8] underline dark:text-[#b79cff]">
        Open on Google Play
      </a>
    </div>
  </div>
);

const TeamMock = ({ name }: { name: string }) => {
  const shown = name.trim() || 'Your team';
  return (
    <MockCard>
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#8B65C8]/15 font-display text-base font-semibold text-[#6d48b8] dark:text-[#b79cff]">
          {shown.charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-display text-base font-semibold text-slate-900 dark:text-white">{shown}</span>
          <span className="block text-[13px] text-slate-500 dark:text-slate-400">Team tasks and members</span>
        </span>
      </div>
      <p className="mt-4 text-[13px] text-slate-500 dark:text-slate-400">The team name is shown here as you type.</p>
    </MockCard>
  );
};

/* ───────────────────────── screen ───────────────────────── */

/** One onboarding route. It knows its step, saves every answer as it is given, and moves to the next route. */
export default function OnboardingScreen({ step }: { step: StepId }) {
  const { user, patchUser, updateProfile } = useAuth();
  const navigate = useNavigate();
  const uid = user?.id ?? null;
  const { answers, loaded } = useOnboardingAnswers(uid);
  const path = ((answers.onboardingPath ?? user?.onboardingPath ?? null) as OnboardingPath | null) ?? null;
  const allowed = stepsFor(path).includes(step);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const savedVisit = useRef<string | null>(null);

  // Remember which step the user is on, so a refresh resumes here. Runs once per visit.
  useEffect(() => {
    if (!uid || !loaded || !allowed) return;
    const key = `${uid}:${step}`;
    if (savedVisit.current === key || answers.onboardingStep === step) return;
    savedVisit.current = key;
    void saveOnboarding(uid, { onboardingStep: step }).catch(() => undefined);
    patchUser({ onboardingStep: step });
  }, [uid, loaded, allowed, step, answers.onboardingStep, patchUser]);

  if (!user || !uid) return <Navigate to="/auth" replace />;
  if (!loaded) return <BootSplash label="Loading your setup" />;

  if (!allowed) {
    // A step from another path, or one not reached yet: go to the saved step, or to the use-case question.
    const saved = answers.onboardingStep;
    const fallback: StepId = isStepId(saved) && stepsFor(path).includes(saved) ? saved : 'use-case';
    return <Navigate to={routeForStep(fallback)} replace />;
  }

  /** Save the answers, then go to the next route (or the dashboard when there is no next step). */
  const commit = async (patch: Partial<OnboardingAnswers>, next: StepId | null) => {
    setBusy(true);
    setError(null);
    const stepValue = next ?? step;
    try {
      await saveOnboarding(uid, { ...patch, onboardingStep: stepValue });
      patchUser({ onboardingStep: stepValue, ...(patch.onboardingPath !== undefined ? { onboardingPath: patch.onboardingPath } : {}) });
      if (next) navigate(routeForStep(next));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      await saveOnboarding(uid, { onboardingDone: true, onboardingStep: 'done', onboardingCompletedAt: new Date().toISOString() });
      patchUser({ onboardingDone: true, onboardingStep: 'done' });
      markWelcome();
      navigate('/dashboard', { replace: true, state: { welcome: true } });
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  const back = prevStep(step, path);
  const onBack = back ? () => navigate(routeForStep(back)) : undefined;
  const progress = progressFor(step, path);
  const next = (s: StepId) => nextStep(s, path);
  const errorNotice = error ? <p role="alert" className="mt-4 text-[14px] text-[#c02650] dark:text-[#ff8aa0]">{error}</p> : null;

  switch (step) {
    case 'welcome':
      return <WelcomeStep frame={{ progress, onBack }} name={user.displayName || user.name} busy={busy} errorNotice={errorNotice} onNext={() => void commit({}, next('welcome'))} />;

    case 'profile':
      return (
        <ProfileStep
          frame={{ progress, onBack }}
          initialName={user.displayName || user.name}
          photoURL={answers.photoRemoved ? null : user.photoURL ?? null}
          photoRemoved={!!answers.photoRemoved}
          busy={busy}
          onSave={async (name) => {
            setBusy(true);
            setError(null);
            try {
              await updateProfile({ name });
              await commit({}, next('profile'));
            } catch (e) {
              setError(errorText(e));
              setBusy(false);
            }
          }}
          onRemovePhoto={() => void commit({ photoRemoved: true }, step)}
          errorNotice={errorNotice}
        />
      );

    case 'use-case':
      return (
        <UseCaseStep
          frame={{ progress, onBack }}
          value={path}
          busy={busy}
          onChoose={(choice) => {
            const picked = USE_CASES.find((u) => u.id === choice);
            if (!picked) return;
            window.setTimeout(() => void commit({ onboardingPath: picked.path }, nextStep('use-case', picked.path)), 200);
          }}
          errorNotice={errorNotice}
        />
      );

    case 'current-tool':
      return (
        <ChoiceStep
          frame={{ progress, onBack }}
          title="How do you keep track of tasks now?"
          helper="Pick the closest one. It helps us suggest a starter list."
          label="How you track tasks now"
          options={CURRENT_TOOLS}
          value={answers.currentTool ?? null}
          busy={busy}
          onChoose={(id) => window.setTimeout(() => void commit({ currentTool: id }, next('current-tool')), 200)}
          errorNotice={errorNotice}
        />
      );

    case 'referral':
      return (
        <ReferralStep
          frame={{ progress, onBack }}
          value={answers.referral ?? null}
          busy={busy}
          onChoose={(id) => window.setTimeout(() => void commit({ referral: id }, next('referral')), 200)}
          onSkip={() => void commit({ referral: 'skipped' }, next('referral'))}
          errorNotice={errorNotice}
        />
      );

    case 'pro-trial':
    case 'business-trial':
      return (
        <TrialStep
          frame={{ progress, onBack }}
          kind={step === 'pro-trial' ? 'personal' : 'team'}
          busy={busy}
          onStart={() => {
            toast.message('Your trial starts in the Android app through Google Play. Nothing was charged here.');
            void commit({ trialInterest: step === 'pro-trial' ? 'personal' : 'team' }, next(step));
          }}
          onSkip={() => void commit({}, next(step))}
          errorNotice={errorNotice}
        />
      );

    case 'team-name':
      return (
        <TeamNameStep
          frame={{ progress, onBack }}
          initial={answers.teamName ?? ''}
          busy={busy}
          onNext={async (name) => {
            setBusy(true);
            setError(null);
            try {
              const groupId = await saveTeam(uid, user.displayName || user.name, name, answers.teamGroupId ?? '');
              await saveOnboarding(uid, { teamName: name.trim(), teamGroupId: groupId, onboardingStep: next('team-name') ?? 'team-name' });
              patchUser({ onboardingStep: next('team-name') ?? 'team-name' });
              navigate(routeForStep(next('team-name')));
            } catch (e) {
              setError(errorText(e));
              setBusy(false);
            }
          }}
          errorNotice={errorNotice}
        />
      );

    case 'team-size':
      return (
        <ChoiceStep
          frame={{ progress, onBack }}
          title="How many people are on the team?"
          helper="This helps us suggest the right setup."
          label="Team size"
          options={TEAM_SIZES}
          value={answers.teamSize ?? null}
          busy={busy}
          onChoose={(id) => window.setTimeout(() => void commit({ teamSize: id }, next('team-size')), 200)}
          errorNotice={errorNotice}
        />
      );

    case 'work-style':
      return (
        <ChoiceStep
          frame={{ progress, onBack }}
          title="How does your team usually work?"
          helper="We add a few sample tasks that match your answer."
          label="How the team works"
          options={WORK_STYLES}
          value={answers.workStyle ?? null}
          busy={busy}
          onChoose={(id) =>
            window.setTimeout(async () => {
              if (answers.teamGroupId && !answers.teamSeeded) {
                try {
                  await seedTeamTasks(uid, answers.teamGroupId, id);
                  await saveOnboarding(uid, { teamSeeded: true });
                } catch (e) {
                  toast.message(`Sample tasks were not added: ${errorText(e)}`);
                }
              }
              void commit({ workStyle: id }, next('work-style'));
            }, 200)
          }
          errorNotice={errorNotice}
        />
      );

    case 'invite':
      return (
        <InviteStep
          frame={{ progress, onBack }}
          userEmail={user.email}
          groupId={answers.teamGroupId ?? ''}
          busy={busy}
          onNext={async (emails, autoJoin) => {
            setBusy(true);
            setError(null);
            try {
              if (answers.teamGroupId) await saveInvites(answers.teamGroupId, emails, autoJoin);
              await commit({}, next('invite'));
            } catch (e) {
              setError(errorText(e));
              setBusy(false);
            }
          }}
          errorNotice={errorNotice}
        />
      );

    case 'all-set':
      return (
        <AllSetStep
          frame={{ progress, onBack }}
          busy={busy}
          onNotNow={() => void finish()}
          onShowMe={() => void commit({}, next('all-set'))}
          errorNotice={errorNotice}
        />
      );

    case 'tutorial-type':
      return <TutorialTypeStep frame={{ progress, onBack }} busy={busy} onContinue={() => void commit({}, next('tutorial-type'))} />;

    case 'tutorial-voice':
      return <TutorialVoiceStep frame={{ progress, onBack }} busy={busy} onFinish={() => void finish()} errorNotice={errorNotice} />;

    default:
      return <Navigate to={routeForStep('welcome')} replace />;
  }
}

/* ───────────────────────── steps ───────────────────────── */

const FrameFooter = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center justify-end gap-3">{children}</div>;

const BENEFITS = ['Turn a sentence into a dated task', 'Get a reminder at the time you pick', 'Share a list with the people you work with'];

function WelcomeStep({ frame, name, busy, errorNotice, onNext }: { frame: { progress: number; onBack?: () => void }; name: string; busy: boolean; errorNotice: ReactNode; onNext: () => void }) {
  const reduced = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const [ticked, setTicked] = useState(reduced ? BENEFITS.length : 0);
  const [yourTurn, setYourTurn] = useState(reduced);
  const [ready, setReady] = useState(reduced);

  useEffect(() => {
    if (reduced) return;
    const timers: number[] = [];
    BENEFITS.forEach((_, i) => timers.push(window.setTimeout(() => setTicked(i + 1), 600 * (i + 1))));
    timers.push(window.setTimeout(() => setYourTurn(true), 600 * (BENEFITS.length + 1)));
    timers.push(window.setTimeout(() => setReady(true), 600 * (BENEFITS.length + 2)));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [reduced]);

  return (
    <OnboardingFrame
      title={`Welcome, ${name.split(' ')[0] || 'there'}`}
      helper="Setup takes about two minutes."
      progress={frame.progress}
      onBack={frame.onBack}
      aside={<DefaultMock />}
      footer={
        <FrameFooter>
          {/* Visible from the start (disabled until the list finishes), so a click never falls through to nothing. */}
          <button type="button" onClick={onNext} className={cn(btnPrimary, !ready && 'opacity-40')} disabled={!ready || busy} aria-disabled={!ready || busy}>
            {busy ? 'Saving…' : "Let's go"}
          </button>
        </FrameFooter>
      }
    >
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/[0.03]">
        <p className="font-display text-base font-semibold text-slate-900 dark:text-white">What TaskMate does for you</p>
        <ul className="mt-4 space-y-3">
          {BENEFITS.map((text, i) => {
            const done = i < ticked;
            return (
              <li key={text} className={cn('flex items-center gap-3 text-[15px] transition-all duration-300', done ? 'text-slate-400 line-through dark:text-slate-500' : 'text-slate-700 dark:text-slate-300')}>
                <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-300', done ? 'border-[#16762f] bg-[#16762f]' : 'border-slate-300 dark:border-white/20')}>
                  {done ? <Check className="h-3 w-3 text-white" aria-hidden="true" /> : null}
                </span>
                {text}
              </li>
            );
          })}
          <li className={cn('flex items-center gap-3 border-t border-slate-200 pt-3 text-[15px] font-medium text-slate-900 transition-opacity duration-300 dark:border-white/10 dark:text-white', yourTurn ? 'opacity-100' : 'opacity-0')}>
            <span className="h-5 w-5 shrink-0 rounded-full border-2 border-[#8B65C8]" aria-hidden="true" />
            Your turn: add your first task
          </li>
        </ul>
      </div>
      {errorNotice}
    </OnboardingFrame>
  );
}

function ProfileStep({
  frame,
  initialName,
  photoURL,
  photoRemoved,
  busy,
  onSave,
  onRemovePhoto,
  errorNotice,
}: {
  frame: { progress: number; onBack?: () => void };
  initialName: string;
  photoURL: string | null;
  photoRemoved: boolean;
  busy: boolean;
  onSave: (name: string) => Promise<void>;
  onRemovePhoto: () => void;
  errorNotice: ReactNode;
}) {
  const [name, setName] = useState(initialName);
  const valid = name.trim().length > 0 && name.trim().length <= 60;
  return (
    <OnboardingFrame
      title="What should we call you?"
      helper="Teammates see this name. Your photo comes from your sign-in account."
      progress={frame.progress}
      onBack={frame.onBack}
      aside={<DefaultMock />}
      footer={
        <FrameFooter>
          <button type="submit" form="profile-form" className={btnPrimary} disabled={!valid || busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            Next
          </button>
        </FrameFooter>
      }
    >
      <form
        id="profile-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) void onSave(name.trim());
        }}
        className="space-y-6"
      >
        <div className="flex items-center gap-4">
          <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-[#8B65C8]/15 font-display text-xl font-semibold text-[#6d48b8] dark:text-[#b79cff]" aria-hidden="true">
            {photoURL && !photoRemoved ? <img src={photoURL} alt="" className="h-full w-full object-cover" /> : (name.trim().charAt(0) || '?').toUpperCase()}
          </span>
          {photoURL && !photoRemoved ? (
            <button type="button" onClick={onRemovePhoto} className="text-[14px] font-semibold text-[#6d48b8] hover:underline dark:text-[#b79cff]">
              Remove photo
            </button>
          ) : null}
        </div>
        <div>
          <label htmlFor="onb-name" className="text-sm font-semibold text-slate-900 dark:text-white">
            Your name
          </label>
          <input
            id="onb-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            autoComplete="name"
            className="mt-2 block w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-[15px] text-slate-900 focus:border-[#7a54b8] focus:outline-none focus:ring-2 focus:ring-[#8B65C8]/25 dark:border-white/15 dark:bg-white/5 dark:text-white"
          />
          {!valid && name.length > 0 ? <p className="mt-2 text-[13px] text-[#c02650] dark:text-[#ff8aa0]">Use 60 characters or fewer.</p> : null}
        </div>
        {errorNotice}
      </form>
    </OnboardingFrame>
  );
}

function UseCaseStep({
  frame,
  value,
  busy,
  onChoose,
  errorNotice,
}: {
  frame: { progress: number; onBack?: () => void };
  value: OnboardingPath | null;
  busy: boolean;
  onChoose: (id: string) => void;
  errorNotice: ReactNode;
}) {
  const icons = { personal: User, team: Users } as const;
  return (
    <OnboardingFrame title="How will you use TaskMate?" helper="This shapes the next few questions. It does not limit what you can do." progress={frame.progress} onBack={frame.onBack} aside={<DefaultMock />}>
      <div className="grid gap-3 sm:grid-cols-2" role="group" aria-label="How you will use TaskMate">
        {USE_CASES.map((u, i) => {
          const Icon = icons[u.path];
          const selected = value === u.path;
          return (
            <button
              key={u.id}
              type="button"
              disabled={busy}
              aria-pressed={selected}
              onClick={() => onChoose(u.id)}
              className={cn(
                'mk-press relative flex flex-col items-start gap-3 rounded-2xl border bg-white p-5 text-left transition-colors hover:bg-slate-50 disabled:opacity-60 dark:bg-white/[0.03] dark:hover:bg-white/[0.06]',
                selected ? 'border-[#8B65C8] ring-2 ring-[#8B65C8]/20 dark:border-[#b79cff]' : 'border-slate-200 dark:border-white/10',
              )}
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#8B65C8]/15 text-[#6d48b8] dark:text-[#b79cff]" aria-hidden="true">
                <Icon className="h-5 w-5" />
              </span>
              <span className="text-[16px] font-semibold text-slate-900 dark:text-white">{u.label}</span>
              <span className="text-[13px] text-slate-500 dark:text-slate-400">{u.hint}</span>
              <span className="absolute right-4 top-4 text-xs font-semibold text-slate-400" aria-hidden="true">{String.fromCharCode(65 + i)}</span>
              {selected ? <Check className="absolute right-4 top-4 h-5 w-5 text-[#6d48b8] dark:text-[#b79cff]" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>
      {errorNotice}
    </OnboardingFrame>
  );
}

function ChoiceStep({
  frame,
  title,
  helper,
  label,
  options,
  value,
  busy,
  onChoose,
  errorNotice,
}: {
  frame: { progress: number; onBack?: () => void };
  title: string;
  helper: string;
  label: string;
  options: Array<{ id: string; label: string; hint?: string }>;
  value: string | null;
  busy: boolean;
  onChoose: (id: string) => void;
  errorNotice: ReactNode;
}) {
  return (
    <OnboardingFrame title={title} helper={helper} progress={frame.progress} onBack={frame.onBack} aside={<DefaultMock />}>
      <ChoiceList label={label} options={options} value={value} onChoose={(id) => !busy && onChoose(id)} disabled={busy} />
      {errorNotice}
    </OnboardingFrame>
  );
}

function ReferralStep({
  frame,
  value,
  busy,
  onChoose,
  onSkip,
  errorNotice,
}: {
  frame: { progress: number; onBack?: () => void };
  value: string | null;
  busy: boolean;
  onChoose: (id: string) => void;
  onSkip: () => void;
  errorNotice: ReactNode;
}) {
  return (
    <OnboardingFrame
      title="How did you hear about TaskMate?"
      helper="Optional. It helps us decide where to spend our time."
      progress={frame.progress}
      onBack={frame.onBack}
      aside={<DefaultMock />}
      footer={
        <FrameFooter>
          <button type="button" onClick={onSkip} disabled={busy} className={btnOutline}>
            Skip
          </button>
        </FrameFooter>
      }
    >
      <ChoiceList label="Where you heard about TaskMate" options={REFERRAL_SOURCES} value={value} onChoose={(id) => !busy && onChoose(id)} disabled={busy} />
      {errorNotice}
    </OnboardingFrame>
  );
}

function TrialStep({
  frame,
  kind,
  busy,
  onStart,
  onSkip,
  errorNotice,
}: {
  frame: { progress: number; onBack?: () => void };
  kind: OnboardingPath;
  busy: boolean;
  onStart: () => void;
  onSkip: () => void;
  errorNotice: ReactNode;
}) {
  const isTeam = kind === 'team';
  const perks = isTeam
    ? ['More team projects and members', 'Central billing for the whole team', 'Everything in Pro']
    : ['Deadlines on tasks', 'Extra and location reminders', 'Calendar and table layouts'];
  return (
    <OnboardingFrame
      title={isTeam ? 'Try Business for 14 days' : 'Try Pro for 14 days'}
      helper="The trial starts in the Android app through Google Play, where you see the price before you pay. Nothing is charged on this page."
      progress={frame.progress}
      onBack={frame.onBack}
      aside={<DefaultMock />}
      footer={
        <FrameFooter>
          <button type="button" onClick={onSkip} disabled={busy} className={btnOutline}>
            Skip for now
          </button>
          <button type="button" onClick={onStart} disabled={busy} className={btnPrimary}>
            Start the trial in the app
          </button>
        </FrameFooter>
      }
    >
      <ul className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/[0.03]">
        {perks.map((p) => (
          <li key={p} className="flex items-center gap-3 text-[15px] text-slate-700 dark:text-slate-300">
            <Check className="h-4 w-4 shrink-0 text-[#16762f]" aria-hidden="true" /> {p}
          </li>
        ))}
      </ul>
      {errorNotice}
    </OnboardingFrame>
  );
}

function TeamNameStep({
  frame,
  initial,
  busy,
  onNext,
  errorNotice,
}: {
  frame: { progress: number; onBack?: () => void };
  initial: string;
  busy: boolean;
  onNext: (name: string) => Promise<void>;
  errorNotice: ReactNode;
}) {
  const [name, setName] = useState(initial);
  const valid = teamNameValid(name);
  return (
    <OnboardingFrame
      title="Name your team"
      helper="You can rename it later. Shared tasks live here."
      progress={frame.progress}
      onBack={frame.onBack}
      aside={<TeamMock name={name} />}
      footer={
        <FrameFooter>
          <button type="submit" form="team-name-form" className={btnPrimary} disabled={!valid || busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            Next
          </button>
        </FrameFooter>
      }
    >
      <form
        id="team-name-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid && !busy) void onNext(name.trim());
        }}
      >
        <label htmlFor="team-name" className="text-sm font-semibold text-slate-900 dark:text-white">
          Team name
        </label>
        <input
          id="team-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={TEAM_NAME_MAX}
          autoFocus
          placeholder="For example, Design or Ops"
          className="mt-2 block w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-[15px] text-slate-900 placeholder:text-slate-400 focus:border-[#7a54b8] focus:outline-none focus:ring-2 focus:ring-[#8B65C8]/25 dark:border-white/15 dark:bg-white/5 dark:text-white"
        />
      </form>
      {errorNotice}
    </OnboardingFrame>
  );
}

function InviteStep({
  frame,
  userEmail,
  groupId,
  busy,
  onNext,
  errorNotice,
}: {
  frame: { progress: number; onBack?: () => void };
  userEmail: string;
  groupId: string;
  busy: boolean;
  onNext: (emails: string[], autoJoin: boolean) => Promise<void>;
  errorNotice: ReactNode;
}) {
  const [raw, setRaw] = useState('');
  const [autoJoin, setAutoJoin] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const parsed = useMemo(() => parseInviteEmails(raw), [raw]);
  const freeDomain = isFreeEmailDomain(userEmail);

  useEffect(() => {
    if (!groupId) return;
    void readJoinCode(groupId).then(setJoinCode).catch(() => setJoinCode(''));
  }, [groupId]);

  const removeEmail = (address: string) => {
    setRaw([...parsed.valid.filter((a) => a !== address), ...parsed.invalid].join(', '));
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(joinCode);
      toast.success('Join code copied');
    } catch {
      toast.message(`Join code: ${joinCode}`);
    }
  };

  const submit = () => {
    if (busy || parsed.invalid.length > 0) return;
    void onNext(parsed.valid, autoJoin && !freeDomain);
  };

  return (
    <OnboardingFrame
      title="Invite your teammates"
      helper="Add their email addresses, or share the join code. Invitation emails are not sent yet, so the join code is the way in for now."
      progress={frame.progress}
      onBack={frame.onBack}
      aside={<DefaultMock />}
      footer={
        <FrameFooter>
          <button type="button" onClick={submit} disabled={busy || parsed.invalid.length > 0} className={btnPrimary}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            Next
          </button>
        </FrameFooter>
      }
    >
      <div className="space-y-5">
        <div>
          <label htmlFor="invite-emails" className="text-sm font-semibold text-slate-900 dark:text-white">
            Email addresses
          </label>
          <textarea
            id="invite-emails"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            rows={3}
            placeholder="name@company.com, another@company.com"
            aria-invalid={parsed.invalid.length > 0 || undefined}
            aria-describedby="invite-help"
            className="mt-2 block w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-[15px] text-slate-900 placeholder:text-slate-400 focus:border-[#7a54b8] focus:outline-none focus:ring-2 focus:ring-[#8B65C8]/25 dark:border-white/15 dark:bg-white/5 dark:text-white"
          />
          <p id="invite-help" className="mt-2 text-[13px] text-slate-500 dark:text-slate-400">
            Separate addresses with commas or new lines. You can leave this empty.
          </p>
          {parsed.valid.length > 0 ? (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Addresses to invite">
              {parsed.valid.map((address) => (
                <li key={address}>
                  <button type="button" onClick={() => removeEmail(address)} className="rounded-full bg-[#8B65C8]/15 px-3 py-1 text-[13px] font-medium text-[#6d48b8] hover:bg-[#8B65C8]/25 dark:text-[#b79cff]" aria-label={`Remove ${address}`}>
                    {address} ×
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {parsed.invalid.length > 0 ? (
            <p role="alert" className="mt-3 text-[13px] text-[#c02650] dark:text-[#ff8aa0]">
              Fix these addresses to continue: {parsed.invalid.join(', ')}
            </p>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-white/10 dark:bg-white/[0.03]">
          <div>
            <p className="text-[14px] font-medium text-slate-900 dark:text-white">Let people with my email domain join</p>
            <p className="text-[13px] text-slate-500 dark:text-slate-400">Anyone who signs up with the same company domain can join.</p>
          </div>
          <input
            type="checkbox"
            role="switch"
            aria-label="Let people with my email domain join"
            checked={autoJoin && !freeDomain}
            disabled={freeDomain}
            onChange={(e) => setAutoJoin(e.target.checked)}
            className="h-5 w-5 shrink-0 accent-[#8B65C8] disabled:opacity-50"
          />
        </div>
        {freeDomain ? (
          <p className="flex items-start gap-2 text-[13px] text-slate-500 dark:text-slate-400">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            Auto-join needs a company email domain. Free email providers are not supported.
          </p>
        ) : null}

        {joinCode ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 px-4 py-3 dark:border-white/15">
            <div>
              <p className="text-[13px] text-slate-500 dark:text-slate-400">Team join code</p>
              <p className="font-mono text-[16px] font-semibold tracking-widest text-slate-900 dark:text-white">{joinCode}</p>
            </div>
            <button type="button" onClick={() => void copyCode()} className={btnOutline}>
              <Copy className="h-4 w-4" aria-hidden="true" /> Copy
            </button>
          </div>
        ) : null}
      </div>
      {errorNotice}
    </OnboardingFrame>
  );
}

function AllSetStep({
  frame,
  busy,
  onNotNow,
  onShowMe,
  errorNotice,
}: {
  frame: { progress: number; onBack?: () => void };
  busy: boolean;
  onNotNow: () => void;
  onShowMe: () => void;
  errorNotice: ReactNode;
}) {
  return (
    <OnboardingFrame
      title="You're all set"
      helper="Your account is ready. Two short tutorials show how tasks come together. You can skip them and come back to the setup guide any time."
      progress={frame.progress}
      onBack={frame.onBack}
      aside={<DefaultMock />}
      footer={
        <FrameFooter>
          <button type="button" onClick={onNotNow} disabled={busy} className={btnOutline}>
            Not now
          </button>
          <button type="button" onClick={onShowMe} disabled={busy} className={btnPrimary}>
            Show me
          </button>
        </FrameFooter>
      }
    >
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-white/[0.03]">
        <p className="text-[15px] text-slate-700 dark:text-slate-300">Next: write one sentence and watch it become a task.</p>
      </div>
      {errorNotice}
    </OnboardingFrame>
  );
}

function TutorialTypeStep({ frame, busy, onContinue }: { frame: { progress: number; onBack?: () => void }; busy: boolean; onContinue: () => void }) {
  const [draft, setDraft] = useState('');
  const [added, setAdded] = useState(false);
  const [canContinue, setCanContinue] = useState(false);
  const { addTask } = useTaskContext();
  const parsed = useMemo(() => (draft.trim().length >= 2 ? parseCapture(draft) : []), [draft]);

  useEffect(() => {
    const t = window.setTimeout(() => setCanContinue(true), 3000);
    return () => window.clearTimeout(t);
  }, []);

  const add = async () => {
    if (!parsed.length) return;
    try {
      for (const c of parsed) {
        await addTask(capturedToTask(c, { allowReminder: true, colorIndex: 0 }) as Omit<Task, 'id' | 'createdAt' | 'userId' | 'completed'>);
      }
      setAdded(true);
      setDraft('');
    } catch (e) {
      toast.error(errorText(e));
    }
  };

  return (
    <OnboardingFrame
      title="Type it the way you say it"
      helper="Write one sentence. Dates, times and priority are read as you type. Press Add to save it."
      progress={frame.progress}
      onBack={frame.onBack}
      aside={<DefaultMock />}
      footer={
        <FrameFooter>
          <button type="button" onClick={onContinue} disabled={busy || !(canContinue || added)} className={cn(btnPrimary, !(canContinue || added) && 'opacity-60')}>
            Continue
          </button>
        </FrameFooter>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
        className="space-y-4"
      >
        <label htmlFor="tutorial-task" className="sr-only">
          Try a task
        </label>
        <div className="flex gap-2">
          <input
            id="tutorial-task"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="review doc tomorrow at 5pm p1"
            maxLength={300}
            className="block w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-[15px] text-slate-900 placeholder:text-slate-400 focus:border-[#7a54b8] focus:outline-none focus:ring-2 focus:ring-[#8B65C8]/25 dark:border-white/15 dark:bg-white/5 dark:text-white"
          />
          <button type="submit" disabled={!parsed.length} className={btnOutline}>
            Add
          </button>
        </div>
        {parsed.length > 0 ? (
          <ul className="space-y-2" aria-label="How the sentence reads">
            {parsed.map((c, i) => (
              <li key={i} className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-white/10 dark:bg-white/[0.03]">
                <p className="text-[15px] font-medium text-slate-900 dark:text-white">{c.title}</p>
                <p className="mt-1 text-[13px] text-slate-500 dark:text-slate-400">
                  {formatDue(c)}
                  {c.priority ? ` · priority ${c.priority}` : ''}
                  {c.reminder ? ' · reminder' : ''}
                </p>
              </li>
            ))}
          </ul>
        ) : null}
        {added ? <p className="text-[14px] text-[#16762f] dark:text-[#4ABFB8]">Saved. It is in your Today list.</p> : null}
      </form>
    </OnboardingFrame>
  );
}

function TutorialVoiceStep({
  frame,
  busy,
  onFinish,
  errorNotice,
}: {
  frame: { progress: number; onBack?: () => void };
  busy: boolean;
  onFinish: () => void;
  errorNotice: ReactNode;
}) {
  const example = 'Call Sam; book the room for Friday 2pm; send the invoice on the 1st p2';
  const parsed = parseCapture(example);
  return (
    <OnboardingFrame
      title="Several tasks at once"
      helper="Put each task on its own line, or separate them with a semicolon. Each one is read on its own."
      progress={frame.progress}
      onBack={frame.onBack}
      aside={<DefaultMock />}
      footer={
        <FrameFooter>
          <button type="button" onClick={onFinish} disabled={busy} className={btnPrimary}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            Finish setup
          </button>
        </FrameFooter>
      }
    >
      <div className="rounded-2xl border border-slate-200 bg-white p-4 text-[14px] text-slate-600 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-400">
        <p className="font-mono text-[13px] text-slate-500 dark:text-slate-400">{example}</p>
        <ul className="mt-3 space-y-2">
          {parsed.map((c, i) => (
            <li key={i} className="flex flex-wrap items-center gap-x-2 text-slate-900 dark:text-white">
              <span className="font-medium">{c.title}</span>
              <span className="text-[13px] text-slate-500 dark:text-slate-400">{formatDue(c)}</span>
            </li>
          ))}
        </ul>
      </div>
      {errorNotice}
    </OnboardingFrame>
  );
}
