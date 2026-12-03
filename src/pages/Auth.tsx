import { FormEvent, ReactNode, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Loader2, MailCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import SEO from '@/components/SEO';
import AuthShell from '@/components/auth/AuthShell';
import { AuthAlert, Divider, Field, GoogleButton, PasswordField, PasswordStrength } from '@/components/auth/fields';
import { btnPrimary } from '@/components/landing/primitives';
import { getAuthErrorMessage } from '@/lib/authErrors';
import BootSplash from '@/components/auth/BootSplash';
import { getLastProvider, lastProviderLabel } from '@/lib/lastProvider';
import { takeSignedOut } from '@/lib/sessionHint';
import { routeForStep } from '@/lib/onboarding';

/**
 * Sign in / create account / forgot password / "check your email".
 * All real work is delegated to the existing AuthContext (Firebase Auth + Firestore profile sync);
 * this file is only presentation, validation and error explanation.
 */
type Mode = 'signin' | 'signup' | 'forgot';
type Alert = { tone: 'error' | 'success' | 'info'; text: string; action?: ReactNode } | null;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MSG = {
  exists: getAuthErrorMessage('auth/email-already-in-use'),
  noUser: getAuthErrorMessage('auth/user-not-found'),
  wrongPw: getAuthErrorMessage('auth/wrong-password'),
  invalid: getAuthErrorMessage('auth/invalid-credential'),
  popupClosed: getAuthErrorMessage('auth/popup-closed-by-user'),
  popupCancelled: getAuthErrorMessage('auth/cancelled-popup-request'),
};
const RESEND_SECONDS = 30;

const linkBtn = 'font-semibold text-[#6d48b8] hover:underline dark:text-[#b79cff]';

const Auth = () => {
  const { user, loading, profileReady, signInWithGoogle, signInWithEmail, signUpWithEmail, resetPassword } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();

  const mode: Mode = params.get('mode') === 'signup' ? 'signup' : params.get('mode') === 'forgot' ? 'forgot' : 'signin';
  const state = (location.state || null) as { from?: string; reason?: string } | null;
  const target = state?.from && state.from.startsWith('/') && !state.from.startsWith('/auth') ? state.from : '/dashboard';
  // Accounts still in onboarding resume their step; everyone else goes where they were heading.
  const afterSignIn = user?.onboardingDone === false ? routeForStep(user.onboardingStep) : target;
  const lastProvider = getLastProvider();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ name?: string; email?: string; password?: string }>({});
  const [alert, setAlert] = useState<Alert>(state?.reason === 'protected' ? { tone: 'info', text: 'Please sign in to continue.' } : null);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null); // set => "check your email" view
  const [cooldown, setCooldown] = useState(0);
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));

  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  // A signed-in user never sees this page. Wait for the profile first, so the onboarding state is known.
  useEffect(() => {
    if (user && profileReady) navigate(afterSignIn, { replace: true });
  }, [user, profileReady, navigate, afterSignIn]);

  // A deliberate sign-out is not an expired session, so it shows no "please sign in" notice.
  useEffect(() => {
    takeSignedOut();
  }, []);

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  // Move focus to the new heading when the view changes (screen readers + keyboard users).
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [mode, sentTo]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const go = (m: Mode) => {
    setAlert(null);
    setErrors({});
    setSentTo(null);
    if (m === 'signin') setParams({}, { replace: true });
    else setParams({ mode: m }, { replace: true });
  };

  /** Turn a thrown message into something actionable. */
  const explain = (message: string, ctx: Mode): Alert => {
    if (message === MSG.exists)
      return {
        tone: 'error',
        text: 'An account with this email already exists.',
        action: (
          <button type="button" className={linkBtn} onClick={() => go('signin')}>
            Sign in instead
          </button>
        ),
      };
    if (ctx === 'signin' && (message === MSG.invalid || message === MSG.wrongPw || message === MSG.noUser))
      return {
        tone: 'error',
        text: 'That email and password do not match.',
        action: (
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            <button type="button" className={linkBtn} onClick={() => go('forgot')}>
              Reset your password
            </button>
            <button type="button" className={linkBtn} onClick={() => go('signup')}>
              Create an account
            </button>
          </span>
        ),
      };
    if (message === MSG.popupClosed || message === MSG.popupCancelled) return { tone: 'info', text: 'Google sign-in was cancelled. You can try again whenever you are ready.' };
    return { tone: 'error', text: message };
  };

  const focusFirst = (e: typeof errors) => {
    if (e.name) nameRef.current?.focus();
    else if (e.email) emailRef.current?.focus();
    else if (e.password) passwordRef.current?.focus();
  };

  const validate = (m: Mode) => {
    const e: typeof errors = {};
    if (m === 'signup' && !name.trim()) e.name = 'Enter your name.';
    if (!email.trim()) e.email = 'Enter your email address.';
    else if (!EMAIL_RE.test(email.trim())) e.email = 'Enter a valid email address, like name@example.com.';
    if (m === 'signin' && !password) e.password = 'Enter your password.';
    if (m === 'signup') {
      if (!password) e.password = 'Choose a password.';
      else if (password.length < 6) e.password = 'Use at least 6 characters.';
    }
    setErrors(e);
    focusFirst(e);
    return Object.keys(e).length === 0;
  };

  const onSignIn = async (ev: FormEvent) => {
    ev.preventDefault();
    setAlert(null);
    if (!validate('signin')) return;
    try {
      setBusy(true);
      await signInWithEmail(email, password);
      // success: the effect above redirects once the session is established
    } catch (err) {
      setAlert(explain(err instanceof Error ? err.message : String(err), 'signin'));
      setBusy(false);
    }
  };

  const onSignUp = async (ev: FormEvent) => {
    ev.preventDefault();
    setAlert(null);
    if (!validate('signup')) return;
    try {
      setBusy(true);
      await signUpWithEmail(email, password, name);
    } catch (err) {
      setAlert(explain(err instanceof Error ? err.message : String(err), 'signup'));
      setBusy(false);
    }
  };

  const sendReset = async (address: string) => {
    setAlert(null);
    try {
      setBusy(true);
      await resetPassword(address);
      setSentTo(address.trim());
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      setAlert(explain(err instanceof Error ? err.message : String(err), 'forgot'));
    } finally {
      setBusy(false);
    }
  };

  const onForgot = (ev: FormEvent) => {
    ev.preventDefault();
    if (!validate('forgot')) return;
    void sendReset(email);
  };

  const onGoogle = async () => {
    setAlert(null);
    try {
      setGoogleBusy(true);
      await signInWithGoogle();
    } catch (err) {
      setAlert(explain(err instanceof Error ? err.message : String(err), mode));
    } finally {
      setGoogleBusy(false);
    }
  };

  const heading = (title: string, sub: ReactNode) => (
    <div className="mb-7">
      <h1 ref={headingRef} tabIndex={-1} className="font-display text-balance text-[1.9rem] font-semibold leading-tight tracking-tight text-slate-900 outline-none dark:text-white">
        {title}
      </h1>
      <p className="mt-2 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">{sub}</p>
    </div>
  );

  /* ───────── session check / redirecting ───────── */
  if (loading || user) {
    return (
      <>
        <SEO title="Sign in | TaskMate AI" description="Sign in to TaskMate." noIndex />
        <BootSplash label={user ? 'Signing you in' : 'Checking your session'} />
      </>
    );
  }

  // Shown above each form while the browser is offline. Firebase's own network error still appears if a request fails.
  const offlineNotice = !online ? (
    <AuthAlert tone="info">You are offline. Reconnect to the internet to sign in or create an account.</AuthAlert>
  ) : null;

  return (
    <AuthShell>
      <SEO
        title={mode === 'signup' ? 'Create your TaskMate account' : mode === 'forgot' ? 'Reset your password | TaskMate' : 'Sign in to TaskMate'}
        description="Sign in or create a free TaskMate account to manage your tasks, reminders and goals."
        noIndex
      />

      {/* ───── check your email ───── */}
      {sentTo ? (
        <div>
          <span className="mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-[#4ABFB8]/15">
            <MailCheck className="h-6 w-6 text-[#23857f] dark:text-[#4ABFB8]" aria-hidden="true" />
          </span>
          {heading('Check your email', <>If an account exists for <strong className="font-semibold text-slate-900 dark:text-white">{sentTo}</strong>, we have sent a link to reset your password. It can take a minute, and it may land in spam.</>)}
          <div className="space-y-3">
            {alert && <AuthAlert tone={alert.tone} action={alert.action}>{alert.text}</AuthAlert>}
            <button type="button" onClick={() => sendReset(sentTo)} disabled={busy || cooldown > 0} className={`${btnPrimary} w-full`}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              {cooldown > 0 ? `Resend email in ${cooldown}s` : busy ? 'Sending...' : 'Resend email'}
            </button>
            <button type="button" onClick={() => { setSentTo(null); setParams({ mode: 'forgot' }, { replace: true }); }} className="mk-press w-full rounded-full px-4 py-2.5 text-sm font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
              Use a different email
            </button>
          </div>
          <p className="mt-8 text-sm text-slate-600 dark:text-slate-400">
            <button type="button" onClick={() => go('signin')} className={`inline-flex items-center gap-1.5 ${linkBtn}`}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to sign in
            </button>
          </p>
        </div>
      ) : mode === 'forgot' ? (
        /* ───── forgot password ───── */
        <div>
          {heading('Reset your password', "Enter the email you signed up with and we'll send you a link to choose a new password.")}
          <form onSubmit={onForgot} noValidate className="space-y-5">
            {offlineNotice}
            {alert && <AuthAlert tone={alert.tone} action={alert.action}>{alert.text}</AuthAlert>}
            <Field ref={emailRef} id="reset-email" label="Email address" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} placeholder="you@example.com" />
            <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {busy ? 'Sending link...' : 'Send reset link'}
            </button>
          </form>
          <p className="mt-8 text-sm">
            <button type="button" onClick={() => go('signin')} className={`inline-flex items-center gap-1.5 ${linkBtn}`}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to sign in
            </button>
          </p>
        </div>
      ) : mode === 'signup' ? (
        /* ───── create account ───── */
        <div>
          {heading('Create your account', 'Free on Android, Web and Windows. No credit card.')}
          <form onSubmit={onSignUp} noValidate className="space-y-5">
            {offlineNotice}
            {alert && <AuthAlert tone={alert.tone} action={alert.action}>{alert.text}</AuthAlert>}
            <Field ref={nameRef} id="su-name" label="Your name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} placeholder="Your name" maxLength={60} />
            <Field ref={emailRef} id="su-email" label="Email address" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} placeholder="you@example.com" />
            <div>
              <PasswordField ref={passwordRef} id="su-password" label="Password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} hint="At least 6 characters." placeholder="Choose a password" />
              <PasswordStrength value={password} />
            </div>
            <button type="submit" disabled={busy || googleBusy} className={`${btnPrimary} w-full`}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {busy ? 'Creating your account...' : 'Create account'}
            </button>
          </form>
          <div className="my-6"><Divider>or</Divider></div>
          <GoogleButton busy={googleBusy} disabled={busy} onClick={onGoogle} />
          <p className="mt-6 text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">
            By creating an account you agree to our <Link to="/terms" className="underline hover:text-slate-900 dark:hover:text-white">Terms</Link> and <Link to="/privacy" className="underline hover:text-slate-900 dark:hover:text-white">Privacy Policy</Link>.
          </p>
          <p className="mt-6 text-sm text-slate-600 dark:text-slate-400">
            Already have an account?{' '}
            <button type="button" onClick={() => go('signin')} className={linkBtn}>Sign in</button>
          </p>
        </div>
      ) : (
        /* ───── sign in ───── */
        <div>
          {heading('Welcome back', "Sign in to see today's tasks and reminders.")}
          {lastProvider && (
            <p className="-mt-4 mb-6 text-[13px] text-slate-500 dark:text-slate-400" data-testid="last-provider">
              You used {lastProviderLabel(lastProvider)} last time.
            </p>
          )}
          <form onSubmit={onSignIn} noValidate className="space-y-5">
            {offlineNotice}
            {alert && <AuthAlert tone={alert.tone} action={alert.action}>{alert.text}</AuthAlert>}
            <Field ref={emailRef} id="si-email" label="Email address" type="email" inputMode="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} placeholder="you@example.com" />
            <PasswordField
              ref={passwordRef}
              id="si-password"
              label="Password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
              placeholder="Your password"
              action={<button type="button" onClick={() => go('forgot')} className="text-[13px] font-semibold text-[#6d48b8] hover:underline dark:text-[#b79cff]">Forgot password?</button>}
            />
            <button type="submit" disabled={busy || googleBusy} className={`${btnPrimary} w-full`}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {busy ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
          <div className="my-6"><Divider>or</Divider></div>
          <GoogleButton busy={googleBusy} disabled={busy} onClick={onGoogle} />
          <p className="mt-8 text-sm text-slate-600 dark:text-slate-400">
            New to TaskMate?{' '}
            <button type="button" onClick={() => go('signup')} className={linkBtn}>Create an account</button>
          </p>
        </div>
      )}
    </AuthShell>
  );
};

export default Auth;
