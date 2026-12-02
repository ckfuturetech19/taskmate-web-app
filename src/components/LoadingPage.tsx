import TaskMateLoader from '@/components/loader/TaskMateLoader';

/** Full-page loading state (Suspense fallback and session check). Deliberately plain. */
const LoadingPage = () => (
  <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 dark:bg-[#0c0c11]" role="status" aria-live="polite">
    <TaskMateLoader size={112} />
    <p className="text-sm font-medium text-slate-600 dark:text-slate-400">Loading TaskMate</p>
  </div>
);

export default LoadingPage;
