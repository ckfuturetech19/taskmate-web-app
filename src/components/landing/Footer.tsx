import { Link } from 'react-router-dom';
import logo from '@/assets/marketing/logo-96.webp';
import { LINKS } from './primitives';
import { openCookieSettings } from '@/lib/consent';

const linkCls = 'inline-block py-1 text-sm text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-white';

const Footer = () => (
  <footer className="mk border-t border-slate-200 bg-slate-50/60 dark:border-white/10 dark:bg-[#08080c]">
    <div className="mx-auto max-w-6xl px-5 py-14 sm:px-6">
      <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1fr]">
        <div>
          <Link to="/" className="inline-flex items-center gap-2.5" aria-label="TaskMate AI home">
            <img src={logo} alt="" width={32} height={32} className="h-8 w-8 rounded-lg" loading="lazy" />
            <span className="font-display text-lg font-semibold text-slate-900 dark:text-white">TaskMate AI</span>
          </Link>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Tasks, reminders and goals that keep up with real life. Free on Android, Web and Windows.
          </p>
        </div>

        <nav aria-label="Product">
          <h2 className="mb-4 text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">Product</h2>
          <ul className="space-y-1">
            <li><a href="/#features" className={linkCls}>Features</a></li>
            <li><a href="/#how-it-works" className={linkCls}>How it works</a></li>
            <li><a href="/#pricing" className={linkCls}>Pricing</a></li>
            <li><a href="/#faq" className={linkCls}>FAQ</a></li>
          </ul>
        </nav>

        <nav aria-label="Get the app">
          <h2 className="mb-4 text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">Get TaskMate</h2>
          <ul className="space-y-1">
            <li><a href={LINKS.playStore} target="_blank" rel="noopener noreferrer" className={linkCls}>Android (Google Play)</a></li>
            <li><Link to="/auth" className={linkCls}>Web app</Link></li>
            <li><a href={LINKS.windows} download className={linkCls}>Windows</a></li>
          </ul>
        </nav>

        <nav aria-label="Company">
          <h2 className="mb-4 text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">Company</h2>
          <ul className="space-y-1">
            <li><Link to="/about" className={linkCls}>About</Link></li>
            <li><Link to="/contact" className={linkCls}>Contact</Link></li>
          </ul>
        </nav>

        <nav aria-label="Legal">
          <h2 className="mb-4 text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">Legal</h2>
          <ul className="space-y-1">
            <li><Link to="/privacy" className={linkCls}>Privacy Policy</Link></li>
            <li><Link to="/terms" className={linkCls}>Terms of Service</Link></li>
            <li><Link to="/refunds" className={linkCls}>Refund Policy</Link></li>
            <li><Link to="/cookies" className={linkCls}>Cookie Policy</Link></li>
            <li><Link to="/dpa" className={linkCls}>Data Processing</Link></li>
            <li><Link to="/subprocessors" className={linkCls}>Sub-processors</Link></li>
            <li><Link to="/security" className={linkCls}>Security</Link></li>
            <li><button type="button" onClick={openCookieSettings} className={`${linkCls} text-left`}>Cookie settings</button></li>
          </ul>
        </nav>
      </div>

      <div className="mt-12 flex flex-col gap-2 border-t border-slate-200 pt-6 text-[13px] text-slate-500 dark:border-white/10 dark:text-slate-400 sm:flex-row sm:items-center sm:justify-between">
        <p>© <span suppressHydrationWarning>{new Date().getFullYear()}</span> TaskMate AI. All rights reserved.</p>
        <p>Made in India.</p>
      </div>
    </div>
  </footer>
);

export default Footer;
