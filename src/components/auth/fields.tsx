import { InputHTMLAttributes, ReactNode, forwardRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Info, Loader2 } from 'lucide-react';
import { btnOutline } from '@/components/landing/primitives';

const inputBase =
  'block w-full rounded-lg border bg-white px-4 py-3 text-[15px] text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 dark:bg-white/5 dark:text-white dark:placeholder:text-slate-500';
const inputOk = 'border-slate-300 focus:border-[#7a54b8] focus:ring-[#8B65C8]/25 dark:border-white/15 dark:focus:border-[#b79cff]';
const inputBad = 'border-[#d6335a] focus:border-[#d6335a] focus:ring-[#d6335a]/20 dark:border-[#ff7a93] dark:focus:border-[#ff7a93]';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  error?: string;
  hint?: ReactNode;
  action?: ReactNode; // right-aligned link next to the label (e.g. "Forgot password?")
  trailing?: ReactNode; // control inside the input on the right (e.g. show/hide)
}

/** Labelled input with inline error + hint, wired for assistive tech (aria-invalid, aria-describedby). */
export const Field = forwardRef<HTMLInputElement, FieldProps>(({ id, label, error, hint, action, trailing, className = '', ...rest }, ref) => {
  const describedBy = [error ? `${id}-error` : '', hint ? `${id}-hint` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-semibold text-slate-900 dark:text-white">
          {label}
        </label>
        {action}
      </div>
      <div className="relative mt-2">
        <input
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`${inputBase} ${error ? inputBad : inputOk} ${trailing ? 'pr-12' : ''} ${className}`}
          {...rest}
        />
        {trailing && <div className="absolute inset-y-0 right-1.5 flex items-center">{trailing}</div>}
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-2 flex items-start gap-1.5 text-[13px] text-[#c02650] dark:text-[#ff8aa0]">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {error}
        </p>
      )}
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-2 text-[13px] text-slate-500 dark:text-slate-400">
          {hint}
        </p>
      )}
    </div>
  );
});
Field.displayName = 'Field';

/** Password input with an accessible show/hide control. */
export const PasswordField = forwardRef<HTMLInputElement, Omit<FieldProps, 'type' | 'trailing'>>((props, ref) => {
  const [shown, setShown] = useState(false);
  return (
    <Field
      ref={ref}
      {...props}
      type={shown ? 'text' : 'password'}
      trailing={
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-pressed={shown}
          aria-label={shown ? 'Hide password' : 'Show password'}
          className="mk-press flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          {shown ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
        </button>
      }
    />
  );
});
PasswordField.displayName = 'PasswordField';

/** 3-step guidance meter for new passwords. Guidance only: the real rule is Firebase's 6-character minimum. */
export const PasswordStrength = ({ value }: { value: string }) => {
  if (!value) return null;
  const score = value.length >= 12 ? 3 : value.length >= 8 ? 2 : 1;
  const label = ['', 'Short. Longer is stronger', 'Good', 'Strong'][score];
  const color = ['', 'bg-[#f59e0b]', 'bg-[#4ABFB8]', 'bg-[#10b981]'][score];
  return (
    <div className="mt-3" aria-live="polite">
      <div className="flex gap-1.5" aria-hidden="true">
        {[1, 2, 3].map((i) => (
          <span key={i} className={`h-1 flex-1 rounded-full ${i <= score ? color : 'bg-slate-200 dark:bg-white/10'}`} />
        ))}
      </div>
      <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">Password strength: {label}</p>
    </div>
  );
};

type Tone = 'error' | 'success' | 'info';
const toneStyles: Record<Tone, string> = {
  error: 'border-[#d6335a]/40 bg-[#d6335a]/[0.07] dark:border-[#ff7a93]/40 dark:bg-[#ff7a93]/10',
  success: 'border-[#4ABFB8]/50 bg-[#4ABFB8]/10',
  info: 'border-[#8B65C8]/35 bg-[#8B65C8]/[0.07]',
};
const toneIcon: Record<Tone, ReactNode> = {
  error: <AlertCircle className="h-[18px] w-[18px] text-[#c02650] dark:text-[#ff8aa0]" aria-hidden="true" />,
  success: <CheckCircle2 className="h-[18px] w-[18px] text-[#23857f] dark:text-[#4ABFB8]" aria-hidden="true" />,
  info: <Info className="h-[18px] w-[18px] text-[#6d48b8] dark:text-[#b79cff]" aria-hidden="true" />,
};

/** Form-level message. Errors use role="alert" so screen readers announce them immediately. */
export const AuthAlert = ({ tone, children, action }: { tone: Tone; children: ReactNode; action?: ReactNode }) => (
  <div role={tone === 'error' ? 'alert' : 'status'} className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm text-slate-800 dark:text-slate-100 ${toneStyles[tone]}`}>
    <span className="mt-0.5 shrink-0">{toneIcon[tone]}</span>
    <div className="min-w-0 flex-1">
      <p className="leading-relaxed">{children}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  </div>
);

export const Divider = ({ children }: { children: ReactNode }) => (
  <div className="flex items-center gap-4" role="separator">
    <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
    <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">{children}</span>
    <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
  </div>
);

const GoogleG = () => (
  <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
  </svg>
);

export const GoogleButton = ({ busy, disabled, onClick }: { busy: boolean; disabled?: boolean; onClick: () => void }) => (
  <button type="button" onClick={onClick} disabled={busy || disabled} className={`${btnOutline} w-full !py-3 disabled:cursor-not-allowed disabled:opacity-60`}>
    {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <GoogleG />}
    {busy ? 'Connecting to Google...' : 'Continue with Google'}
  </button>
);
