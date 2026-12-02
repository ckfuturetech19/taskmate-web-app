import { createRoot, hydrateRoot } from "react-dom/client";
import App from "./App.tsx";
import ErrorBoundary from "./components/ErrorBoundary.tsx";
import "./index.css";

const rootEl = document.getElementById("root")!;
const app = (
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);

// The landing page ("/") ships prerendered (see scripts/prerender.mjs): adopt that markup instead of
// replacing it, so the early paint stays the final paint. Every other route renders normally.
if (rootEl.firstElementChild) {
  (window as unknown as { __hydrating?: boolean }).__hydrating = true;
  hydrateRoot(rootEl, app);
  // The flag only needs to be true during the first (hydrating) render pass.
  setTimeout(() => {
    (window as unknown as { __hydrating?: boolean }).__hydrating = false;
  }, 0);
} else {
  createRoot(rootEl).render(app);
}
