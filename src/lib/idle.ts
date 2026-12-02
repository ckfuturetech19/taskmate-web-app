/** Run `cb` once the page has loaded and the browser is idle (or after `timeout` ms at the latest). */
export function whenIdle(cb: () => void, timeout = 4000) {
  const run = () => {
    const w = window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(cb, { timeout });
    else window.setTimeout(cb, 1500);
  };
  if (document.readyState === 'complete') run();
  else window.addEventListener('load', run, { once: true });
}

/**
 * Run `cb` on the visitor's first interaction (scroll, tap, key, mouse) or after `fallbackMs`,
 * whichever comes first. Keeps third-party scripts off the critical path.
 */
export function onFirstInteraction(cb: () => void, fallbackMs = 8000) {
  let done = false;
  const events = ['pointerdown', 'keydown', 'scroll', 'touchstart', 'mousemove'] as const;
  const fire = () => {
    if (done) return;
    done = true;
    events.forEach((e) => window.removeEventListener(e, fire));
    window.clearTimeout(timer);
    cb();
  };
  const timer = window.setTimeout(fire, fallbackMs);
  events.forEach((e) => window.addEventListener(e, fire, { passive: true, once: true }));
}
