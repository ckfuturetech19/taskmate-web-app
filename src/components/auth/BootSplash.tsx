import logo from '@/assets/marketing/logo-96.webp';

/** Shown while the app boots after sign-in: a centred logo and a small spinner. */
const BootSplash = ({ label = 'Opening TaskMate' }: { label?: string }) => (
  <div role="status" aria-live="polite" className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-white dark:bg-[#0a0a0f]">
    <img src={logo} alt="" width={56} height={56} className="h-14 w-14 rounded-2xl" />
    <span className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-400">
      <span className="tm-boot-spin h-4 w-4 rounded-full border-2 border-[#8B65C8] border-t-transparent" aria-hidden="true" />
      {label}
    </span>
    <style>{'@keyframes tm-boot-spin{to{transform:rotate(360deg)}}.tm-boot-spin{animation:tm-boot-spin .8s linear infinite}@media (prefers-reduced-motion:reduce){.tm-boot-spin{animation-duration:2.4s}}'}</style>
  </div>
);

export default BootSplash;
