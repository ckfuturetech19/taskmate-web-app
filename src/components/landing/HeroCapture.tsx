import { savePendingCapture } from '@/lib/pendingCapture';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mic, MicOff, CalendarDays, Repeat, Bell, Flag, Check, ArrowRight, Sparkles } from 'lucide-react';
import { parseCapture, formatDue } from '@/lib/quickCapture';
import { btnPrimary } from './primitives';
import { prefetchApp } from '@/lib/prefetch';

const EXAMPLES = [
  'Pay electricity bill every 5th, remind me 2 days before',
  'Submit assignment by Friday 5pm, high priority',
  'Take medicine every day at 8am',
  'Call mom tomorrow evening; buy milk, eggs and bread',
];

// Minimal typing for the browser Web Speech API (Chrome, Edge, Safari). Hidden where unsupported.
interface SpeechRec {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type SpeechRecCtor = new () => SpeechRec;

const getRecognition = (): SpeechRecCtor | null => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: SpeechRecCtor; webkitSpeechRecognition?: SpeechRecCtor };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
};

const Chip = ({ icon, children, tone = 'slate' }: { icon: React.ReactNode; children: React.ReactNode; tone?: 'slate' | 'violet' | 'teal' | 'rose' }) => {
  const tones = {
    slate: 'bg-slate-100 text-slate-600 dark:bg-white/5 dark:text-slate-300',
    violet: 'bg-[#8B65C8]/10 text-[#8B65C8] dark:text-[#C4B8E8]',
    teal: 'bg-[#4ABFB8]/10 text-[#2f9d96] dark:text-[#4ABFB8]',
    rose: 'bg-[#F0607A]/10 text-[#F0607A]',
  };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${tones[tone]}`}>
      {icon}
      {children}
    </span>
  );
};

export default function HeroCapture() {
  const navigate = useNavigate();
  const [text, setText] = useState(EXAMPLES[0]);
  const [debounced, setDebounced] = useState(EXAMPLES[0]);
  const [listening, setListening] = useState(false);
  // Results depend on today's date, so they are computed after mount. The server/static first render is identical for everyone.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [voiceError, setVoiceError] = useState('');
  const recRef = useRef<SpeechRec | null>(null);
  const [canListen, setCanListen] = useState(false); // decided after mount so server and client first render match
  useEffect(() => setCanListen(!!getRecognition()), []);

  // Re-parse shortly after typing stops
  useEffect(() => {
    const t = setTimeout(() => setDebounced(text), 220);
    return () => clearTimeout(t);
  }, [text]);

  const tasks = useMemo(() => (ready ? parseCapture(debounced) : []), [debounced, ready]);

  useEffect(() => () => recRef.current?.stop(), []);

  const toggleVoice = () => {
    setVoiceError('');
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const SR = getRecognition();
    if (!SR) return;
    const rec = new SR();
    rec.lang = navigator.language || 'en-US';
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (e) => {
      const heard = Array.from(e.results).map((r) => r[0].transcript).join(' ');
      setText(heard);
    };
    rec.onerror = (e) => {
      setListening(false);
      setVoiceError(e?.error === 'not-allowed' ? 'Microphone access was blocked.' : 'Could not hear that. Try again or type it.');
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  const handleAdd = () => {
    try {
      savePendingCapture(text);
    } catch {
      /* storage unavailable: continue anyway */
    }
    navigate('/auth');
  };

  return (
    <div className="mx-auto w-full max-w-xl text-left">
      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_20px_50px_-24px_rgba(80,50,140,0.35)] dark:border-white/10 dark:bg-[#12121a] dark:shadow-none sm:p-4">
        {/* Input */}
        <div className="relative">
          <label htmlFor="hero-capture" className="sr-only">
            Tell TaskMate what is on your mind
          </label>
          <textarea
            id="hero-capture"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={2}
            maxLength={280}
            placeholder="Type or say what's on your mind…"
            className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 pr-14 text-[15px] leading-relaxed text-slate-800 outline-none transition focus:border-[#8B65C8] focus:ring-2 focus:ring-[#8B65C8]/20 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-slate-500"
          />
          {canListen && (
            <button
              type="button"
              onClick={toggleVoice}
              aria-label={listening ? 'Stop listening' : 'Speak your task'}
              className={`absolute right-3 top-3 mk-press flex h-9 w-9 items-center justify-center rounded-lg text-white transition ${
                listening ? 'animate-pulse bg-[#F0607A]' : 'bg-[#7a54b8] hover:bg-[#6a47a6]'
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
          )}
        </div>
        {voiceError && <p className="mt-2 px-1 text-xs text-[#F0607A]">{voiceError}</p>}

        {/* Examples */}
        <div className="mt-3 flex flex-wrap gap-2 px-0.5">
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => setText(ex)}
              className={`rounded-full border px-3 py-1.5 text-[11px] font-medium transition ${
                text === ex
                  ? 'border-[#8B65C8] bg-[#8B65C8]/10 text-[#8B65C8] dark:text-[#C4B8E8]'
                  : 'border-slate-200 text-slate-500 hover:border-[#8B65C8]/50 hover:text-slate-800 dark:border-white/10 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {ex.length > 38 ? ex.slice(0, 36) + '…' : ex}
            </button>
          ))}
        </div>

        {/* Result */}
        <div className="mt-4 min-h-[150px]" aria-live="polite">
          <div className="mb-2 flex items-center gap-2 px-1 text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
            <Sparkles className="h-3 w-3 text-[#8B65C8]" /> TaskMate understood
          </div>
          {tasks.length === 0 ? (
            <p className="px-1 py-5 text-sm text-slate-500 dark:text-slate-400">Start typing and your tasks will appear here.</p>
          ) : (
            tasks.map((t, i) => (
              <div
                  key={`${i}-${t.title}`}
                  style={{ animationDelay: `${i * 50}ms` }}
                  className="mk-pop mb-2 flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-white/[0.04]"
                >
                  <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2 border-[#8B65C8]/40 text-transparent">
                    <Check className="h-3 w-3" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{t.title}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <Chip icon={<CalendarDays className="h-3 w-3" />} tone={t.due ? 'violet' : 'slate'}>
                        {formatDue(t)}
                      </Chip>
                      {t.repeat && (
                        <Chip icon={<Repeat className="h-3 w-3" />} tone="violet">
                          {t.repeat}
                        </Chip>
                      )}
                      {t.reminder && (
                        <Chip icon={<Bell className="h-3 w-3" />} tone="slate">
                          Reminder: {t.reminder}
                        </Chip>
                      )}
                      {t.priority && (
                        <Chip icon={<Flag className="h-3 w-3" />} tone="rose">
                          {t.priority === 'high' ? 'High priority' : t.priority === 'medium' ? 'Medium priority' : 'Low priority'}
                        </Chip>
                      )}
                    </div>
                  </div>
                </div>
            ))
          )}
        </div>

        {/* Action */}
        <div className="mt-2 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="px-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">Preview runs on your device. Nothing you type here is sent anywhere.</p>
          <button type="button" onPointerEnter={prefetchApp} onClick={handleAdd} disabled={tasks.length === 0} className={`${btnPrimary} whitespace-nowrap`}>
            Add these, it is free
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
