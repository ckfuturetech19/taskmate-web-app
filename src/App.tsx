import { useEffect, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { ThemeProvider } from '@/contexts/ThemeContext';
import LoadingPage from '@/components/LoadingPage';
import Index from './pages/Index';
import { onFirstInteraction } from '@/lib/idle';
import CookieBanner from '@/components/consent/CookieBanner';

/**
 * Two bundles on purpose:
 *  - PUBLIC (this file): landing, about, contact, privacy, terms. No Firebase, no auth, no providers.
 *  - APP SHELL (lazy): auth, dashboard and every signed-in route, with all providers.
 */
const About = lazy(() => import('./pages/About'));
const Contact = lazy(() => import('./pages/Contact'));
const Privacy = lazy(() => import('./pages/Privacy'));
const Terms = lazy(() => import('./pages/Terms'));
const Refunds = lazy(() => import('./pages/Refunds'));
const Cookies = lazy(() => import('./pages/Cookies'));
const DataProcessing = lazy(() => import('./pages/DataProcessing'));
const Subprocessors = lazy(() => import('./pages/Subprocessors'));
const Security = lazy(() => import('./pages/Security'));
const AppShell = lazy(() => import('./AppShell'));
// Booking pages talk to Firestore, so they load on their own and never sit in the public bundle.
const BookingPage = lazy(() => import('./pages/BookingPage'));
const BookingCancelPage = lazy(() => import('./pages/BookingPage').then((m) => ({ default: m.BookingCancelPage })));

const PUBLIC_PATHS = ['/', '/about', '/contact', '/privacy', '/terms', '/refunds', '/cookies', '/dpa', '/subprocessors', '/security'];

/** Page-view analytics for public pages: loaded on the first interaction (or after 8s), never on the critical path. */
const PublicAnalytics = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    // Public pages paint their own background; the app area keeps the global one (see index.css .mk-public).
    document.documentElement.classList.toggle('mk-public', PUBLIC_PATHS.includes(pathname));
    if (!PUBLIC_PATHS.includes(pathname)) return;
    onFirstInteraction(() => void import('@/lib/publicAnalytics'), 8000);
  }, [pathname]);
  return null;
};

const App = () => (
  <ThemeProvider>
    <BrowserRouter>
      <PublicAnalytics />
      <CookieBanner />
      <Suspense fallback={<LoadingPage />}>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/refunds" element={<Refunds />} />
          <Route path="/cookies" element={<Cookies />} />
          <Route path="/dpa" element={<DataProcessing />} />
          <Route path="/subprocessors" element={<Subprocessors />} />
          <Route path="/security" element={<Security />} />
          <Route path="/book/cancel/:requestId" element={<BookingCancelPage />} />
          <Route path="/book/:slug" element={<BookingPage />} />
          <Route path="/*" element={<AppShell />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  </ThemeProvider>
);

export default App;
