import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { Suspense } from 'react';
import { ThemeProvider } from '@/contexts/ThemeContext';
import Index from './pages/Index';

/**
 * Build-time only (see scripts/prerender.mjs). Renders the landing page from the SAME component tree the
 * client uses (App -> ThemeProvider -> Router -> Suspense -> Routes -> Index), so React can hydrate it.
 * ErrorBoundary and the routing shell add no DOM of their own.
 */
export function render(): string {
  return renderToString(
    <ThemeProvider>
      <StaticRouter location="/">
        <Suspense fallback={null}>
          <Index />
        </Suspense>
      </StaticRouter>
    </ThemeProvider>
  );
}
