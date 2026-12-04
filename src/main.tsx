import { createRoot, hydrateRoot } from "react-dom/client";
import App from "./App.tsx";
import ErrorBoundary from "./components/ErrorBoundary.tsx";
import "./index.css";

// After a new deploy, a tab opened before it can still ask for chunk files that no longer exist. The server answers
// those with the app's HTML, so the import fails ("Failed to fetch dynamically imported module"). Reload once to get
// the current build. The timestamp stops a reload loop if the file is missing for good.
const CHUNK_RELOAD_KEY = "taskmate-chunk-reload-at";
window.addEventListener("vite:preloadError", (event) => {
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) ?? 0);
    if (Date.now() - last < 60_000) return;
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
  } catch {
    // Storage is blocked, so a reload could loop. Let the error screen show instead.
    return;
  }
  event.preventDefault();
  window.location.reload();
});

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
