import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Pause, Play, RotateCcw, Flag } from 'lucide-react';
import { useTaskContext } from '@/contexts/TaskContext';
import { useEntitlement } from '@/contexts/EntitlementContext';
import { useUpgradeGate } from '@/components/premium/UpgradeGate';
import { toast } from '@/hooks/use-toast';
import {
  BREAK_MINUTES, addSession, dayKey, elapsedSeconds, formatClock, isTaskTimerLive, remainingSeconds,
  runningFields, stoppedFields, workSecondsFor, type DayStats,
} from '@/lib/focusTimer';
import type { Task } from '@/types/task';

export type FocusMode = 'clock' | 'pomodoro' | 'stopwatch';
type Status = 'idle' | 'running' | 'paused';
type Phase = 'work' | 'break';

interface Pomo { phase: Phase; status: Status; endsAt: number | null; leftMs: number; totalSec: number; taskId: string | null }
interface Stopwatch { status: Status; startedAt: number | null; accMs: number; laps: number[] }

const STATS_KEY = 'taskmate_focus_today';
const MODE_KEY = 'focus_mode';

const readStats = (): DayStats | null => {
  try { const s = JSON.parse(localStorage.getItem(STATS_KEY) || 'null'); return s && s.date === dayKey() ? s : null; } catch { return null; }
};

interface FocusValue {
  mode: FocusMode;
  setMode: (m: FocusMode) => void;
  now: number;
  /** Pomodoro */
  pomo: { phase: Phase; status: Status; secondsLeft: number; totalSec: number; task: Task | null };
  pomoBlockedByPhone: boolean;
  selectTask: (id: string) => void;
  startPomo: () => void;
  pausePomo: () => void;
  resetPomo: () => void;
  addMinute: () => void;
  /** Stopwatch */
  sw: { status: Status; seconds: number; laps: number[] };
  startSw: () => void;
  pauseSw: () => void;
  resetSw: () => void;
  lapSw: () => void;
  today: DayStats | null;
  anyRunning: boolean;
  /** Picture-in-Picture */
  pip: { supported: boolean; active: boolean; toggle: () => void };
}

const Ctx = createContext<FocusValue | undefined>(undefined);
export const useFocus = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useFocus must be used within FocusProvider');
  return c;
};

/* ------------------------------------------------------------- PiP window */

const copyStyles = (from: Document, to: Document) => {
  to.documentElement.className = from.documentElement.className;
  [...from.styleSheets].forEach((sheet) => {
    try {
      const css = [...sheet.cssRules].map((r) => r.cssText).join('\n');
      const el = to.createElement('style');
      el.textContent = css;
      to.head.appendChild(el);
    } catch {
      if (sheet.href) {
        const l = to.createElement('link');
        l.rel = 'stylesheet';
        l.href = sheet.href;
        to.head.appendChild(l);
      }
    }
  });
};

type DocPip = { requestWindow: (o?: { width?: number; height?: number }) => Promise<Window> };
const docPipApi = (): DocPip | undefined => (typeof window !== 'undefined' ? (window as unknown as { documentPictureInPicture?: DocPip }).documentPictureInPicture : undefined);

/* ---------------------------------------------------------------- provider */

export const FocusProvider = ({ children }: { children: ReactNode }) => {
  const { tasks, updateTask } = useTaskContext();
  const { can } = useEntitlement();
  const { gateFor, openGate } = useUpgradeGate();

  const [mode, setModeState] = useState<FocusMode>(() => {
    try { const m = localStorage.getItem(MODE_KEY); return m === 'pomodoro' || m === 'stopwatch' ? m : 'clock'; } catch { return 'clock'; }
  });
  const [now, setNow] = useState(() => Date.now());
  const [pomo, setPomo] = useState<Pomo>({ phase: 'work', status: 'idle', endsAt: null, leftMs: 25 * 60_000, totalSec: 25 * 60, taskId: null });
  const [swState, setSw] = useState<Stopwatch>({ status: 'idle', startedAt: null, accMs: 0, laps: [] });
  const [today, setToday] = useState<DayStats | null>(readStats);
  const [pipWin, setPipWin] = useState<Window | null>(null);
  const [videoPip, setVideoPip] = useState(false);

  const personal = useMemo(() => tasks.filter((t) => !t.groupId), [tasks]);
  const task = useMemo(() => personal.find((t) => t.id === pomo.taskId) ?? null, [personal, pomo.taskId]);
  const pomoRef = useRef(pomo); pomoRef.current = pomo;
  const taskRef = useRef(task); taskRef.current = task;

  const setMode = useCallback((m: FocusMode) => {
    setModeState(m);
    try { localStorage.setItem(MODE_KEY, m); } catch { /* ignore */ }
  }, []);

  /* ---- write the focus state to the task (same fields the Android app uses) ---- */
  const writeTask = useCallback((id: string | null, fields: Partial<Task>) => {
    if (!id) return;
    void updateTask(id, fields).catch(() => undefined); // timer keeps working locally if the write fails (offline)
  }, [updateTask]);

  /* ---- tick (only while something runs) ---- */
  const anyRunning = pomo.status === 'running' || swState.status === 'running';
  useEffect(() => {
    if (!anyRunning) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [anyRunning]);

  /* ---- Pomodoro completion ---- */
  const completePomo = useCallback(() => {
    const p = pomoRef.current;
    if (p.phase === 'work') {
      const next = addSession(readStats(), p.totalSec / 60);
      try { localStorage.setItem(STATS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      setToday(next);
      writeTask(p.taskId, stoppedFields); // the task itself is NOT completed
      toast({ title: 'Focus session complete', description: `${Math.round(p.totalSec / 60)} minutes on "${taskRef.current?.title ?? 'your task'}". Time for a ${BREAK_MINUTES}-minute break.` });
      setPomo({ ...p, phase: 'break', status: 'idle', endsAt: null, totalSec: BREAK_MINUTES * 60, leftMs: BREAK_MINUTES * 60_000 });
    } else {
      const sec = workSecondsFor(taskRef.current);
      toast({ title: 'Break over', description: 'Ready for the next session.' });
      setPomo({ ...p, phase: 'work', status: 'idle', endsAt: null, totalSec: sec, leftMs: sec * 1000 });
    }
  }, [writeTask]);

  useEffect(() => {
    if (pomo.status === 'running' && pomo.endsAt !== null && now >= pomo.endsAt) completePomo();
  }, [now, pomo.status, pomo.endsAt, completePomo]);

  /* ---- selected task vanished (deleted/completed elsewhere) ---- */
  useEffect(() => {
    if (pomo.taskId && !task && pomo.status !== 'idle') {
      setPomo((p) => ({ ...p, status: 'idle', endsAt: null, phase: 'work', taskId: null, totalSec: 25 * 60, leftMs: 25 * 60_000 }));
    }
  }, [task, pomo.taskId, pomo.status]);

  /* ---- Pomodoro actions ---- */
  const pomoBlockedByPhone = !!task && pomo.status === 'idle' && isTaskTimerLive(task, now);

  const selectTask = useCallback((id: string) => {
    const t = personal.find((x) => x.id === id);
    if (!t || pomoRef.current.status === 'running') return;
    const prev = pomoRef.current;
    if (prev.status === 'paused') writeTask(prev.taskId, stoppedFields);
    const sec = workSecondsFor(t);
    setPomo({ phase: 'work', status: 'idle', endsAt: null, leftMs: sec * 1000, totalSec: sec, taskId: id });
  }, [personal, writeTask]);

  const startPomo = useCallback(() => {
    const p = pomoRef.current;
    const d = can('task.update');
    if (!d.allowed) {
      if (d.reason === 'pro-only') return openGate({ kind: 'feature', name: 'Task Pomodoro', description: 'Pomodoro sessions are linked to your tasks and sync their focus state, so they are part of Pro. The Clock and Stopwatch are free.' });
      return gateFor('task.update', d);
    }
    if (p.phase === 'work' && !taskRef.current) return;
    if (p.phase === 'work' && taskRef.current && isTaskTimerLive(taskRef.current) && p.status === 'idle') {
      toast({ title: 'Already running on your phone', description: 'Stop the timer in the TaskMate app first, or pick another task.', variant: 'destructive' });
      return;
    }
    const t = Date.now();
    setNow(t);
    setPomo({ ...p, status: 'running', endsAt: t + p.leftMs });
    if (p.phase === 'work') writeTask(p.taskId, runningFields(Math.ceil(p.leftMs / 1000), t));
  }, [can, gateFor, openGate, writeTask]);

  const pausePomo = useCallback(() => {
    const p = pomoRef.current;
    if (p.status !== 'running' || p.endsAt === null) return;
    setPomo({ ...p, status: 'paused', leftMs: Math.max(0, p.endsAt - Date.now()), endsAt: null });
    if (p.phase === 'work') writeTask(p.taskId, stoppedFields);
  }, [writeTask]);

  const resetPomo = useCallback(() => {
    const p = pomoRef.current;
    if (p.phase === 'work' && p.status !== 'idle') writeTask(p.taskId, stoppedFields);
    const sec = workSecondsFor(taskRef.current);
    setPomo({ ...p, phase: 'work', status: 'idle', endsAt: null, totalSec: sec, leftMs: sec * 1000 });
  }, [writeTask]);

  const addMinute = useCallback(() => {
    setPomo((p) => ({ ...p, totalSec: p.totalSec + 60, leftMs: p.leftMs + 60_000, endsAt: p.endsAt !== null ? p.endsAt + 60_000 : null }));
  }, []);

  /* ---- Stopwatch actions (no data written, free for everyone) ---- */
  const startSw = useCallback(() => { const t = Date.now(); setNow(t); setSw((s) => ({ ...s, status: 'running', startedAt: t })); }, []);
  const pauseSw = useCallback(() => setSw((s) => (s.status === 'running' && s.startedAt !== null ? { ...s, status: 'paused', accMs: s.accMs + (Date.now() - s.startedAt), startedAt: null } : s)), []);
  const resetSw = useCallback(() => setSw({ status: 'idle', startedAt: null, accMs: 0, laps: [] }), []);
  const swSeconds = swState.status === 'running' && swState.startedAt !== null ? elapsedSeconds(swState.startedAt, swState.accMs, now) : Math.floor(swState.accMs / 1000);
  const lapSw = useCallback(() => setSw((s) => (s.status === 'running' && s.startedAt !== null ? { ...s, laps: [...s.laps, elapsedSeconds(s.startedAt, s.accMs, Date.now())] } : s)), []);

  /* ---- best-effort: release the task if the tab closes mid-session ---- */
  useEffect(() => {
    const onHide = () => {
      const p = pomoRef.current;
      if (p.status === 'running' && p.phase === 'work') writeTask(p.taskId, stoppedFields);
    };
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, [writeTask]);

  /* ---- derived display ---- */
  const secondsLeft = pomo.status === 'running' && pomo.endsAt !== null ? remainingSeconds(pomo.endsAt, now) : Math.ceil(pomo.leftMs / 1000);

  useEffect(() => {
    const base = document.title.replace(/^[\d:]+ · /, '');
    if (pomo.status === 'running') document.title = `${formatClock(secondsLeft)} · ${base}`;
    else if (swState.status === 'running') document.title = `${formatClock(swSeconds)} · ${base}`;
    else document.title = base;
    return () => { document.title = base; };
  }, [pomo.status, swState.status, secondsLeft, swSeconds]);

  /* ---- Picture-in-Picture ---- */
  const docApi = docPipApi();
  const supported = !!docApi || (typeof document !== 'undefined' && !!document.pictureInPictureEnabled);
  const videoRef = useRef<{ video: HTMLVideoElement; timer: ReturnType<typeof setInterval> } | null>(null);
  const frameRef = useRef<() => { title: string; time: string; sub: string }>(() => ({ title: '', time: '', sub: '' }));

  const frame = useCallback(() => {
    if (mode === 'pomodoro') return { title: pomo.phase === 'work' ? 'Focus' : 'Break', time: formatClock(secondsLeft), sub: task?.title ?? 'Pomodoro' };
    if (mode === 'stopwatch') return { title: 'Stopwatch', time: formatClock(swSeconds), sub: swState.status === 'running' ? 'Running' : 'Paused' };
    return { title: 'Clock', time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }), sub: new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' }) };
  }, [mode, pomo.phase, secondsLeft, task, swSeconds, swState.status, now]);
  frameRef.current = frame;

  const closeVideoPip = useCallback(() => {
    if (!videoRef.current) return;
    clearInterval(videoRef.current.timer);
    if (document.pictureInPictureElement) void document.exitPictureInPicture().catch(() => undefined);
    videoRef.current.video.remove();
    videoRef.current = null;
    setVideoPip(false);
  }, []);

  const toggle = useCallback(async () => {
    try {
      if (pipWin) { pipWin.close(); setPipWin(null); return; }
      if (videoRef.current) { closeVideoPip(); return; }
      if (docApi) {
        try {
          const w = await docApi.requestWindow({ width: 320, height: 190 });
          copyStyles(document, w.document);
          w.document.body.style.margin = '0';
          w.addEventListener('pagehide', () => setPipWin(null));
          setPipWin(w);
          return;
        } catch {
          /* window could not be created (blocked / embedded browser): fall back to video PiP below */
        }
      }
      // Fallback (video PiP): a canvas that is redrawn every 250 ms. Shows the time but has no buttons.
      const canvas = document.createElement('canvas');
      canvas.width = 480; canvas.height = 270;
      const ctx = canvas.getContext('2d')!;
      const draw = () => {
        const f = frameRef.current();
        ctx.fillStyle = '#0c0c11'; ctx.fillRect(0, 0, 480, 270);
        ctx.fillStyle = '#9ca3af'; ctx.font = '600 22px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(f.title.toUpperCase(), 240, 60);
        ctx.fillStyle = '#ffffff'; ctx.font = '700 84px sans-serif'; ctx.fillText(f.time, 240, 160);
        ctx.fillStyle = '#b79cff'; ctx.font = '500 22px sans-serif'; ctx.fillText(f.sub.slice(0, 34), 240, 215);
      };
      draw();
      const video = document.createElement('video');
      video.muted = true; video.srcObject = canvas.captureStream(4); video.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none';
      document.body.appendChild(video);
      await video.play();
      const timer = setInterval(draw, 250);
      videoRef.current = { video, timer };
      video.addEventListener('leavepictureinpicture', closeVideoPip, { once: true });
      await video.requestPictureInPicture();
      setVideoPip(true);
    } catch (e) {
      closeVideoPip();
      toast({ title: 'Picture-in-Picture is not available', description: e instanceof Error ? e.message : 'Your browser blocked it.', variant: 'destructive' });
    }
  }, [pipWin, docApi, closeVideoPip]);

  useEffect(() => () => { pipWin?.close(); }, [pipWin]);
  useEffect(() => () => closeVideoPip(), [closeVideoPip]);

  const value: FocusValue = {
    mode, setMode, now,
    pomo: { phase: pomo.phase, status: pomo.status, secondsLeft, totalSec: pomo.totalSec, task },
    pomoBlockedByPhone, selectTask, startPomo, pausePomo, resetPomo, addMinute,
    sw: { status: swState.status, seconds: swSeconds, laps: swState.laps },
    startSw, pauseSw, resetSw, lapSw, today, anyRunning,
    pip: { supported, active: !!pipWin || videoPip, toggle: () => void toggle() },
  };

  return (
    <Ctx.Provider value={value}>
      {children}
      {pipWin && createPortal(<PipView />, pipWin.document.body)}
    </Ctx.Provider>
  );
};

/* ---------------------------------------------------------- PiP window UI */

const pipBtn = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-white/15 px-3 text-sm font-medium text-white hover:bg-white/10';

const PipView = () => {
  const f = useFocus();
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => { const id = setInterval(() => setClock(new Date()), 1000); return () => clearInterval(id); }, []);

  const label = f.mode === 'pomodoro' ? (f.pomo.phase === 'work' ? 'Focus' : 'Break') : f.mode === 'stopwatch' ? 'Stopwatch' : 'Clock';
  const time = f.mode === 'pomodoro' ? formatClock(f.pomo.secondsLeft) : f.mode === 'stopwatch' ? formatClock(f.sw.seconds) : clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const sub = f.mode === 'pomodoro' ? f.pomo.task?.title ?? 'Pick a task in TaskMate' : f.mode === 'clock' ? clock.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' }) : '';
  const running = f.mode === 'pomodoro' ? f.pomo.status === 'running' : f.sw.status === 'running';

  return (
    <div style={{ background: '#0c0c11', color: '#fff', minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 12, fontFamily: 'Inter, system-ui, sans-serif' }}>
      <span style={{ fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', color: '#9ca3af', fontWeight: 600 }}>{label}</span>
      <span style={{ fontSize: 48, fontWeight: 700, fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{time}</span>
      <span style={{ fontSize: 13, color: '#b79cff', maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sub}</span>
      {f.mode !== 'clock' && (
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <button type="button" className={pipBtn} onClick={running ? (f.mode === 'pomodoro' ? f.pausePomo : f.pauseSw) : (f.mode === 'pomodoro' ? f.startPomo : f.startSw)} disabled={f.mode === 'pomodoro' && !f.pomo.task && f.pomo.phase === 'work'}>
            {running ? <><Pause size={15} /> Pause</> : <><Play size={15} /> Start</>}
          </button>
          {f.mode === 'stopwatch' && <button type="button" className={pipBtn} onClick={f.lapSw} disabled={!running}><Flag size={15} /> Lap</button>}
          <button type="button" className={pipBtn} onClick={f.mode === 'pomodoro' ? f.resetPomo : f.resetSw}><RotateCcw size={15} /> Reset</button>
        </div>
      )}
    </div>
  );
};
