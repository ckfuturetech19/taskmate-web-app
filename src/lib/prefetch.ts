/** Warm up the app shell (auth + dashboard code) when a visitor shows intent to sign in. */
let warmed = false;
export const prefetchApp = () => {
  if (warmed) return;
  warmed = true;
  void import('../AppShell');
};
