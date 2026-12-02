import { useEffect, useMemo, useRef, useState, KeyboardEvent } from 'react';
import { useTheme } from '@/contexts/ThemeContext';
import { CheckSquare, Repeat, Users, Timer, Target, Play, Pause, RotateCcw, Check, Mic, CalendarDays, ArrowDown } from 'lucide-react';
import dashboardDark from '@/assets/marketing/dashboard-dark.webp';
import dashboardLight from '@/assets/marketing/dashboard-light.webp';
import { Container, Section, SectionHead, Reveal, card } from './primitives';

/* ───────────── live demo: recurring dates ───────────── */

type Repeat = 'daily' | 'weekly' | 'monthly' | 'yearly';
const addUnit = (d: Date, type: Repeat, n: number) => {
  const r = new Date(d);
  if (type === 'daily') r.setDate(r.getDate() + n);
  if (type === 'weekly') r.setDate(r.getDate() + 7 * n);
  if (type === 'monthly') r.setMonth(r.getMonth() + n);
  if (type === 'yearly') r.setFullYear(r.getFullYear() + n);
  return r;
};

const RecurringDemo = () => {
  const [type, setType] = useState<Repeat>('monthly');
  const [every, setEvery] = useState(1);
  const dates = useMemo(() => {
    const start = new Date();
    start.setHours(9, 0, 0, 0);
    return Array.from({ length: 5 }, (_, i) => addUnit(start, type, every * (i + 1)));
  }, [type, every]);
  const fmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <div className={`${card} p-5 sm:p-6`}>
      <p className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">Pay rent</p>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
          Every
          <input
            type="number"
            min={1}
            max={12}
            value={every}
            onChange={(e) => setEvery(Math.max(1, Math.min(12, parseInt(e.target.value, 10) || 1)))}
            className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 dark:border-white/15 dark:bg-white/5 dark:text-white"
            aria-label="Repeat interval"
          />
        </label>
        <div role="radiogroup" aria-label="Repeat unit" className="flex rounded-lg border border-slate-300 p-0.5 dark:border-white/15">
          {(['daily', 'weekly', 'monthly', 'yearly'] as Repeat[]).map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={type === t}
              onClick={() => setType(t)}
              className={`mk-press rounded-md px-3 py-1.5 text-xs font-semibold capitalize ${
                type === t ? 'bg-[#7a54b8] text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {t === 'daily' ? 'Day' : t === 'weekly' ? 'Week' : t === 'monthly' ? 'Month' : 'Year'}
            </button>
          ))}
        </div>
      </div>
      <p className="mb-2 mt-6 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Next reminders</p>
      <ol className="space-y-2" aria-live="polite">
        {dates.map((d) => (
          <li key={d.toISOString()} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5 text-sm dark:bg-white/[0.04]">
            <span className="text-slate-800 dark:text-slate-200">{fmt.format(d)}</span>
            <span className="text-xs text-slate-500 dark:text-slate-400">9:00 am</span>
          </li>
        ))}
      </ol>
    </div>
  );
};

/* ───────────── live demo: focus timer ───────────── */

const FocusDemo = () => {
  const [minutes, setMinutes] = useState(25);
  const [left, setLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const done = left === 0;

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setLeft((s) => (s <= 1 ? 0 : s - 1)), 1000);
    return () => clearInterval(id);
  }, [running]);
  useEffect(() => {
    if (left === 0) setRunning(false);
  }, [left]);

  const pick = (m: number) => {
    setMinutes(m);
    setLeft(m * 60);
    setRunning(false);
  };
  const mm = String(Math.floor(left / 60)).padStart(2, '0');
  const ss = String(left % 60).padStart(2, '0');
  const progress = 1 - left / (minutes * 60);

  return (
    <div className={`${card} p-6 text-center sm:p-8`}>
      <div className="mb-5 flex justify-center gap-2" role="group" aria-label="Timer length">
        {[15, 25, 45].map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => pick(m)}
            aria-pressed={minutes === m}
            className={`mk-press rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
              minutes === m ? 'border-[#8B65C8] bg-[#8B65C8]/10 text-[#6d48b8] dark:text-[#b79cff]' : 'border-slate-300 text-slate-600 hover:border-slate-400 dark:border-white/15 dark:text-slate-400'
            }`}
          >
            {m} min
          </button>
        ))}
      </div>
      <div className="relative mx-auto h-44 w-44">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="50" cy="50" r="45" fill="none" strokeWidth="4" className="stroke-slate-200 dark:stroke-white/10" />
          <circle
            cx="50"
            cy="50"
            r="45"
            fill="none"
            strokeWidth="4"
            strokeLinecap="round"
            className={done ? 'stroke-[#4ABFB8]' : 'stroke-[#8B65C8]'}
            strokeDasharray={2 * Math.PI * 45}
            strokeDashoffset={2 * Math.PI * 45 * (1 - progress)}
            style={{ transition: 'stroke-dashoffset 1s linear' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-4xl font-semibold tabular-nums text-slate-900 dark:text-white" role="timer" aria-live="off">
            {mm}:{ss}
          </span>
          {done && (
            <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-[#2f9d96] dark:text-[#4ABFB8]">
              <Check className="h-3.5 w-3.5" aria-hidden="true" /> Session done
            </span>
          )}
        </div>
      </div>
      <div className="mt-6 flex justify-center gap-3">
        <button
          type="button"
          onClick={() => (done ? pick(minutes) : setRunning((r) => !r))}
          className="mk-press inline-flex items-center gap-2 rounded-full bg-[#7a54b8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#6a47a6]"
        >
          {done ? <RotateCcw className="h-4 w-4" aria-hidden="true" /> : running ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
          {done ? 'Restart' : running ? 'Pause' : 'Start'}
        </button>
        {!done && left !== minutes * 60 && (
          <button type="button" onClick={() => pick(minutes)} className="mk-press rounded-full border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/5">
            Reset
          </button>
        )}
      </div>
    </div>
  );
};

/* ───────────── live demo: days until ───────────── */

const CountdownDemo = () => {
  const [label, setLabel] = useState('Final exam');
  const [date, setDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 45);
    return d.toISOString().slice(0, 10);
  });
  const days = Math.ceil((new Date(date + 'T00:00:00').getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000);
  return (
    <div className={`${card} p-5 sm:p-6`}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          Goal
          <input value={label} onChange={(e) => setLabel(e.target.value.slice(0, 40))} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/15 dark:bg-white/5 dark:text-white" />
        </label>
        <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          Date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/15 dark:bg-white/5 dark:text-white" />
        </label>
      </div>
      <div className="mt-6 rounded-xl bg-slate-50 p-5 text-center dark:bg-white/[0.04]" aria-live="polite">
        <p className="font-display text-5xl font-semibold tabular-nums text-slate-900 dark:text-white">{Number.isFinite(days) ? Math.abs(days) : '–'}</p>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {Number.isFinite(days) ? (days >= 0 ? `days until ${label || 'your goal'}` : `days since ${label || 'your goal'}`) : 'Pick a date'}
        </p>
      </div>
    </div>
  );
};


/* ───────────── labelled examples (what the Android app produces; NOT live demos) ───────────── */

const ExampleBadge = () => (
  <span className="rounded-full border border-slate-300 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:border-white/15 dark:text-slate-400">
    Example · Android app
  </span>
);

const VoiceAiExample = () => (
  <div className={`${card} p-5 sm:p-6`}>
    <div className="mb-5 flex items-center justify-between">
      <span className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
        <Mic className="h-4 w-4 text-[#7a54b8] dark:text-[#b79cff]" aria-hidden="true" /> Voice task
      </span>
      <ExampleBadge />
    </div>
    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">You say</p>
    <p className="mt-2 rounded-xl bg-slate-50 px-4 py-3 text-[15px] italic leading-relaxed text-slate-700 dark:bg-white/[0.04] dark:text-slate-300">
      “Remind me to renew the car insurance on 20 December. I need to gather the documents first.”
    </p>
    <div className="my-3 flex justify-center text-slate-400" aria-hidden="true"><ArrowDown className="h-5 w-5" /></div>
    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">TaskMate fills in</p>
    <div className="mt-2 rounded-xl border border-slate-200 p-4 dark:border-white/10">
      <p className="font-semibold text-slate-900 dark:text-white">Renew car insurance</p>
      <p className="mt-1 text-[13px] text-slate-600 dark:text-slate-400">Due 20 Dec</p>
      <ul className="mt-3 space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
        <li className="flex items-center gap-2"><span className="h-4 w-4 rounded-full border-2 border-[#7a54b8]/50" aria-hidden="true" />Gather the documents</li>
      </ul>
    </div>
    <p className="mt-4 text-[12.5px] leading-relaxed text-slate-500 dark:text-slate-400">
      The fields are suggested by AI from what you say, so check them before saving. AI runs in the cloud: free accounts get a few AI credits, Pro is unlimited.
    </p>
  </div>
);

const CalendarExample = () => (
  <div className={`${card} p-5 sm:p-6`}>
    <div className="mb-5 flex items-center justify-between">
      <span className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
        <CalendarDays className="h-4 w-4 text-[#7a54b8] dark:text-[#b79cff]" aria-hidden="true" /> Thursday
      </span>
      <ExampleBadge />
    </div>
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">From your phone's calendar</p>
        <ul className="space-y-2">
          {[['10:30', 'Dentist'], ['15:00', 'Team call']].map(([t, e]) => (
            <li key={e} className="flex items-center gap-3 rounded-lg bg-slate-50 px-3 py-2.5 text-sm dark:bg-white/[0.04]">
              <span className="w-11 text-xs tabular-nums text-slate-500 dark:text-slate-400">{t}</span>
              <span className="text-slate-800 dark:text-slate-200">{e}</span>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Your TaskMate tasks</p>
        <ul className="space-y-2">
          {['Submit assignment', 'Pay rent'].map((e) => (
            <li key={e} className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-sm dark:border-white/10">
              <span className="h-4 w-4 shrink-0 rounded-full border-2 border-[#7a54b8]/50" aria-hidden="true" />
              <span className="text-slate-800 dark:text-slate-200">{e}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
    <p className="mt-4 text-[12.5px] leading-relaxed text-slate-500 dark:text-slate-400">
      TaskMate asks for calendar permission first. It prefers your Google calendars when the phone has them.
    </p>
  </div>
);

/* ───────────── tour definition ───────────── */

interface Tab {
  id: string;
  label: string;
  icon: typeof CheckSquare;
  title: string;
  points: string[];
  where: string;
  visual: React.ReactNode;
}

const ProductTour = () => {
  const { theme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [active, setActive] = useState('tasks');
  const listRef = useRef<HTMLDivElement>(null);

  const tabs: Tab[] = [
    {
      id: 'tasks',
      label: 'Tasks',
      icon: CheckSquare,
      title: 'Tasks and reminders that find you',
      points: [
        'Add a due date, priority, category and subtasks to any task.',
        'Choose when to be reminded and get a push notification at that time.',
        'Today, upcoming and overdue views keep the day in focus.',
      ],
      where: 'Android, Web, Windows',
      visual: (
        <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-white/10">
          <div className="aspect-[16/9] w-full">
            {mounted && <img src={theme === 'dark' ? dashboardDark : dashboardLight} alt="TaskMate web dashboard with today's tasks, overdue and upcoming tabs, focus timers and weekly analytics" width={1600} height={900} loading="lazy" decoding="async" className="block h-auto w-full" />}
          </div>
        </div>
      ),
    },
    {
      id: 'voice',
      label: 'Voice & AI',
      icon: Mic,
      title: 'Say it, snap it, or ask for help',
      points: [
        'Speak a task on the Android app. Your speech becomes text, then AI picks out the title, due date and subtasks.',
        'Turn a photo or a document into a list of tasks.',
        'Chat with the AI Coach to plan your day.',
        'AI features run in the cloud. Free accounts get a few credits and Pro is unlimited.',
      ],
      where: 'Android',
      visual: <VoiceAiExample />,
    },
    {
      id: 'repeat',
      label: 'Repeats',
      icon: Repeat,
      title: 'Set it once. It comes back on schedule.',
      points: [
        'Repeat daily, weekly (on the days you pick), monthly or yearly.',
        'Perfect for rent, subscriptions, medicines and weekly routines.',
        'Every new occurrence arrives with its own reminder.',
      ],
      where: 'Android, Web, Windows',
      visual: <RecurringDemo />,
    },
    {
      id: 'calendar',
      label: 'Calendar',
      icon: CalendarDays,
      title: 'Your tasks and your calendar, side by side',
      points: [
        "See events from your phone's calendar, Google Calendar included, next to your tasks.",
        'Add TaskMate items to your calendar so meetings and reminders live in one place.',
        'TaskMate asks for calendar permission before it reads or writes anything.',
      ],
      where: 'Android',
      visual: <CalendarExample />,
    },
    {
      id: 'share',
      label: 'Notes & groups',
      icon: Users,
      title: 'Notes and tasks you can share',
      points: [
        'Keep personal notes, or share a note with the people who need it.',
        'Create a group, invite people with a code and share group tasks.',
        'Everyone sees the same list, so nothing gets lost in a chat.',
      ],
      where: 'Android, Web, Windows',
      visual: (
        <div className={`${card} divide-y divide-slate-200 dark:divide-white/10`}>
          {[
            ['Personal notes', 'Only you can see them'],
            ['Shared notes', 'Invite people to read or edit'],
            ['Group tasks', 'Assign and track together, join with an invite code'],
          ].map(([t, d]) => (
            <div key={t} className="flex items-start gap-3 p-4">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#4ABFB8]" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{t}</p>
                <p className="text-sm text-slate-600 dark:text-slate-400">{d}</p>
              </div>
            </div>
          ))}
        </div>
      ),
    },
    {
      id: 'focus',
      label: 'Focus timer',
      icon: Timer,
      title: 'Start a focus session from any task',
      points: [
        'Run a timer for the task in front of you and track your focus minutes.',
        'Weekly analytics show what you completed and how you worked.',
        'Try the timer on the right. It works the same in the app.',
      ],
      where: 'Android, Web, Windows',
      visual: <FocusDemo />,
    },
    {
      id: 'goals',
      label: 'Goals',
      icon: Target,
      title: 'Milestones for the goals that matter',
      points: [
        'Track life milestones, from exams to anniversaries, with reminders along the way.',
        'Achievements mark your progress as you build the habit.',
        'Free accounts include 1 milestone. Pro has no limit.',
      ],
      where: 'Android, Web',
      visual: <CountdownDemo />,
    },
  ];

  const current = tabs.find((t) => t.id === active)!;

  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    let next = i;
    if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    else return;
    e.preventDefault();
    setActive(tabs[next].id);
    (listRef.current?.querySelectorAll('[role="tab"]')[next] as HTMLElement | undefined)?.focus();
  };

  return (
    <Section id="features" alt>
      <Container>
        <SectionHead
          eyebrow="What you get"
          title="Everything you need to get it done, nothing you have to configure"
          lede="The repeat, timer and goal demos are live: try them. The voice and calendar tabs show what the Android app does, as labelled examples."
        />

        <Reveal>
          <div ref={listRef} role="tablist" aria-label="TaskMate features" className="-mx-5 mb-8 flex gap-1 overflow-x-auto px-5 pb-1 sm:mx-0 sm:px-0">
            {tabs.map((t, i) => {
              const Icon = t.icon;
              const on = t.id === active;
              return (
                <button
                  key={t.id}
                  id={`tab-${t.id}`}
                  role="tab"
                  type="button"
                  aria-selected={on}
                  aria-controls={`panel-${t.id}`}
                  tabIndex={on ? 0 : -1}
                  onClick={() => setActive(t.id)}
                  onKeyDown={(e) => onKey(e, i)}
                  className={`mk-press inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold ${
                    on
                      ? 'border-[#8B65C8] bg-[#7a54b8] text-white'
                      : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-white/10 dark:text-slate-400 dark:hover:border-white/25 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </Reveal>

        <div id={`panel-${current.id}`} role="tabpanel" aria-labelledby={`tab-${current.id}`} tabIndex={0} className="mk-focus">
          <div key={current.id} className="mk-fade grid items-center gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
              <div>
                <h3 className="font-display text-2xl font-semibold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-3xl">{current.title}</h3>
                <ul className="mt-6 space-y-3.5">
                  {current.points.map((p) => (
                    <li key={p} className="flex gap-3 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
                      <Check className="mt-1 h-4 w-4 shrink-0 text-[#4ABFB8]" aria-hidden="true" />
                      {p}
                    </li>
                  ))}
                </ul>
                <p className="mt-6 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Available on {current.where}</p>
              </div>
              <div className="min-w-0">{current.visual}</div>
                      </div>
        </div>

        {/* Also included */}
        <Reveal>
          <div className="mt-16 grid gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-white/10 dark:bg-white/10 sm:grid-cols-3">
            {[
              ['Home screen widgets', 'Tasks, milestones and notes widgets for your Android home screen.'],
              ['6 languages', 'English, Arabic, Spanish, French, Portuguese and Russian.'],
              ['Themes', 'Light, dark and colour themes. Some premium themes are Pro.'],
            ].map(([t, d]) => (
              <div key={t} className="bg-white p-5 dark:bg-[#101017]">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{t}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{d}</p>
              </div>
            ))}
          </div>
        </Reveal>
      </Container>
    </Section>
  );
};

export default ProductTour;
