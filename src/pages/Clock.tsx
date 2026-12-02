import { useEffect, useState } from 'react';
import { Brain, CheckCircle2, Circle, Clock as ClockIcon, Flag, Lock, Pause, PictureInPicture2, Play, RotateCcw, Timer } from 'lucide-react';
import AppLayout from '@/components/app/AppLayout';
import { Panel, PanelHeader, btnPrimary, btnSecondary } from '@/components/app/kit';
import { useFocus, type FocusMode } from '@/contexts/FocusContext';
import { useEntitlement } from '@/contexts/EntitlementContext';
import { useTaskContext } from '@/contexts/TaskContext';
import { useUpgradeGate } from '@/components/premium/UpgradeGate';
import { formatClock, isTaskTimerLive, workSecondsFor } from '@/lib/focusTimer';
import { cn } from '@/lib/utils';

const useNow = () => {
  const [n, setN] = useState(() => new Date());
  useEffect(() => { const id = setInterval(() => setN(new Date()), 1000); return () => clearInterval(id); }, []);
  return n;
};

const Clock = () => {
  const f = useFocus();
  const { entitlement } = useEntitlement();
  const { tasks, getPersonalTasks, toggleTaskComplete } = useTaskContext();
  const { openGate, handleError } = useUpgradeGate();
  const clock = useNow();
  const isPro = entitlement.isPro;
  const pending = getPersonalTasks().filter((t) => !t.isCompleted);

  const openProGate = () =>
    openGate({ kind: 'feature', name: 'Task Pomodoro', description: 'Pomodoro sessions are linked to your tasks and save their focus state, so they are part of Pro. The Clock and Stopwatch are free for everyone.' });

  const modes: Array<{ key: FocusMode; label: string; icon: typeof Timer; locked?: boolean }> = [
    { key: 'clock', label: 'Clock', icon: ClockIcon },
    { key: 'pomodoro', label: 'Pomodoro', icon: Brain, locked: !isPro },
    { key: 'stopwatch', label: 'Stopwatch', icon: Timer },
  ];

  const pipBtn = f.pip.supported && (
    <button type="button" onClick={f.pip.toggle} className={btnSecondary} aria-pressed={f.pip.active}>
      <PictureInPicture2 className="h-4 w-4" aria-hidden="true" />
      <span className="max-sm:sr-only">{f.pip.active ? 'Close mini window' : 'Picture-in-Picture'}</span>
    </button>
  );

  const pomoLocked = f.mode === 'pomodoro' && !isPro;
  const running = f.mode === 'pomodoro' ? f.pomo.status === 'running' : f.sw.status === 'running';
  const phaseTotal = f.pomo.totalSec || 1;
  const progress = Math.min(1, Math.max(0, 1 - f.pomo.secondsLeft / phaseTotal));
  const R = 88;

  return (
    <AppLayout title="Focus" actions={pipBtn}>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Panel className="overflow-hidden">
          <div role="tablist" aria-label="Focus mode" className="flex border-b border-slate-200 dark:border-white/10">
            {modes.map(({ key, label, icon: Icon, locked }) => (
              <button
                key={key}
                role="tab"
                aria-selected={f.mode === key}
                onClick={() => f.setMode(key)}
                className={cn(
                  'relative flex h-12 flex-1 items-center justify-center gap-2 text-sm font-medium transition-colors',
                  f.mode === key ? 'text-slate-900 dark:text-white' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200',
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
                {locked && <span className="flex items-center gap-1 rounded bg-[#7a54b8]/10 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-[#6a47a6] dark:bg-[#b79cff]/10 dark:text-[#b79cff]"><Lock className="h-3 w-3" aria-label="Pro" /><span className="max-sm:hidden">PRO</span></span>}
                {f.mode === key && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#7a54b8] dark:bg-[#b79cff]" />}
              </button>
            ))}
          </div>

          <div role="tabpanel" className="flex min-h-[360px] flex-col items-center justify-center px-6 py-10">
            {f.mode === 'clock' && (
              <div className="text-center">
                <p className="text-[64px] font-semibold leading-none tracking-tight tabular-nums text-slate-900 dark:text-white sm:text-[88px]" aria-live="off">
                  {clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </p>
                <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">{clock.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
              </div>
            )}

            {f.mode === 'stopwatch' && (
              <div className="flex w-full flex-col items-center">
                <p className="text-[64px] font-semibold leading-none tracking-tight tabular-nums text-slate-900 dark:text-white sm:text-[88px]" data-testid="sw-time">{formatClock(f.sw.seconds)}</p>
                {f.sw.laps.length > 0 && (
                  <ol className="mt-6 max-h-32 w-full max-w-xs space-y-1 overflow-y-auto text-sm">
                    {[...f.sw.laps].reverse().map((lap, i) => (
                      <li key={i} className="flex justify-between rounded-md bg-slate-100 px-3 py-1.5 dark:bg-white/5"><span className="text-slate-500 dark:text-slate-400">Lap {f.sw.laps.length - i}</span><span className="tabular-nums font-medium">{formatClock(lap)}</span></li>
                    ))}
                  </ol>
                )}
              </div>
            )}

            {f.mode === 'pomodoro' && !pomoLocked && (
              <div className="flex flex-col items-center gap-4">
                <div className="relative h-[210px] w-[210px]">
                  <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90" aria-hidden="true">
                    <circle cx="100" cy="100" r={R} fill="none" strokeWidth="8" className="stroke-slate-200 dark:stroke-white/10" />
                    <circle cx="100" cy="100" r={R} fill="none" strokeWidth="8" strokeLinecap="round" stroke="#7a54b8" strokeDasharray={2 * Math.PI * R} strokeDashoffset={2 * Math.PI * R * (1 - progress)} />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-[40px] font-semibold tabular-nums leading-none tracking-tight text-slate-900 dark:text-white" data-testid="pomo-time">{formatClock(f.pomo.secondsLeft)}</span>
                    <span className="mt-2 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300" data-testid="pomo-phase">{f.pomo.phase === 'work' ? 'Focus' : 'Break'}</span>
                  </div>
                </div>
                {f.pomo.task ? (
                  <p className="max-w-xs truncate text-center text-sm text-slate-600 dark:text-slate-300">{f.pomo.task.title}</p>
                ) : (
                  <p className="text-sm text-slate-500 dark:text-slate-400">Pick a task to focus on</p>
                )}
                {f.pomoBlockedByPhone && <p role="status" className="max-w-xs text-center text-[13px] text-amber-700 dark:text-amber-300">This task's timer is already running in the TaskMate app.</p>}
              </div>
            )}

            {pomoLocked && (
              <div className="flex max-w-sm flex-col items-center text-center">
                <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[#7a54b8]/10 text-[#7a54b8] dark:bg-[#b79cff]/10 dark:text-[#b79cff]"><Lock className="h-5 w-5" aria-hidden="true" /></span>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Task Pomodoro is part of Pro</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">Pomodoro sessions are linked to your tasks and sync their focus state with the app. The Clock and the Stopwatch are free for everyone.</p>
                <button type="button" onClick={openProGate} className={`${btnPrimary} mt-5`}>See what is in Pro</button>
              </div>
            )}
          </div>

          {f.mode !== 'clock' && !pomoLocked && (
            <div className="flex flex-wrap items-center justify-center gap-2 border-t border-slate-200 px-4 py-4 dark:border-white/10">
              <button type="button" className={btnSecondary} onClick={f.mode === 'pomodoro' ? f.resetPomo : f.resetSw}><RotateCcw className="h-4 w-4" aria-hidden="true" /> Reset</button>
              {f.mode === 'stopwatch' && <button type="button" className={btnSecondary} onClick={f.lapSw} disabled={!running}><Flag className="h-4 w-4" aria-hidden="true" /> Lap</button>}
              <button
                type="button"
                className={cn(btnPrimary, 'min-w-[110px]')}
                data-testid="start-pause"
                disabled={f.mode === 'pomodoro' && f.pomo.phase === 'work' && (!f.pomo.task || f.pomoBlockedByPhone)}
                onClick={running ? (f.mode === 'pomodoro' ? f.pausePomo : f.pauseSw) : (f.mode === 'pomodoro' ? f.startPomo : f.startSw)}
              >
                {running ? <><Pause className="h-4 w-4" aria-hidden="true" /> Pause</> : <><Play className="h-4 w-4" aria-hidden="true" /> Start</>}
              </button>
              {f.mode === 'pomodoro' && <button type="button" className={btnSecondary} onClick={f.addMinute}>+1 min</button>}
            </div>
          )}
        </Panel>

        <div className="space-y-6">
          {f.mode === 'pomodoro' && isPro && (
            <Panel>
              <PanelHeader title="Focus task" action={<span className="text-xs text-slate-500 dark:text-slate-400">{pending.length} pending</span>} />
              {pending.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">No pending tasks. Create one in the app or on the Tasks page.</p>
              ) : (
                <ul className="max-h-[320px] divide-y divide-slate-100 overflow-y-auto dark:divide-white/5" aria-label="Choose a task">
                  {pending.map((t) => {
                    const selected = f.pomo.task?.id === t.id;
                    const onPhone = isTaskTimerLive(t) && !(selected && f.pomo.status !== 'idle'); // our own running session is not "the phone"
                    return (
                      <li key={t.id}>
                        <button type="button" onClick={() => f.selectTask(t.id!)} disabled={f.pomo.status === 'running'} aria-pressed={selected} className={cn('flex w-full items-start gap-3 px-4 py-3 text-left disabled:opacity-60', selected ? 'bg-[#7a54b8]/[0.07] dark:bg-[#b79cff]/[0.08]' : 'hover:bg-slate-50 dark:hover:bg-white/[0.03]')}>
                          {selected ? <CheckCircle2 className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#7a54b8] dark:text-[#b79cff]" /> : <Circle className="mt-0.5 h-[18px] w-[18px] shrink-0 text-slate-400" />}
                          <span className="min-w-0">
                            <span className="block truncate text-[15px] font-medium text-slate-900 dark:text-slate-100">{t.title}</span>
                            <span className="block text-[13px] text-slate-500 dark:text-slate-400">{Math.round(workSecondsFor(t) / 60)} min session{onPhone ? ' · running in the app' : ''}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {f.pomo.task && (
                <div className="border-t border-slate-200 p-3 dark:border-white/10">
                  <button type="button" className={cn(btnSecondary, 'w-full')} onClick={() => void toggleTaskComplete(f.pomo.task!.id!).catch((e) => handleError(e))}>Mark task done</button>
                </div>
              )}
            </Panel>
          )}

          <Panel className="p-4">
            <h2 className="text-[13px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Today on this device</h2>
            <dl className="mt-3 grid grid-cols-2 gap-4">
              <div><dt className="text-[13px] text-slate-500 dark:text-slate-400">Sessions</dt><dd className="mt-0.5 text-2xl font-semibold tabular-nums" data-testid="today-sessions">{f.today?.sessions ?? 0}</dd></div>
              <div><dt className="text-[13px] text-slate-500 dark:text-slate-400">Focus time</dt><dd className="mt-0.5 text-2xl font-semibold tabular-nums">{f.today?.minutes ?? 0}m</dd></div>
            </dl>
            <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">Counted from completed Pomodoro sessions in this browser. Timers keep running while you use other pages.</p>
          </Panel>

          <Panel className="p-4">
            <h2 className="text-[13px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{f.mode === 'pomodoro' ? 'How it works' : f.mode === 'stopwatch' ? 'Stopwatch' : 'Clock'}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {f.mode === 'pomodoro' && 'Work in a focus session (25 minutes, or the length set on the task in the app), then take a 5-minute break. A finished session does not complete the task; use "Mark task done" when it is done. Starting a session marks the task as in focus in the TaskMate app.'}
              {f.mode === 'stopwatch' && 'Measures elapsed time and keeps running while you browse other pages. Use Lap for split times.'}
              {f.mode === 'clock' && 'Your local time. Open the mini window to keep it on screen above other apps.'}
            </p>
            {tasks.length === 0 && f.mode === 'pomodoro' && <p className="mt-2 text-xs text-slate-500">You have no tasks yet.</p>}
          </Panel>
        </div>
      </div>
    </AppLayout>
  );
};

export default Clock;
