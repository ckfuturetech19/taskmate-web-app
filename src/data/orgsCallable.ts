/**
 * Calls a Cloud Function of the organization modules (domains, invitations). The server checks the caller's role and
 * every input; a failure is rethrown with the server's own message, which is written for the person to read.
 */
export async function callOrgFunction<T>(name: string, data: Record<string, unknown>): Promise<T> {
  const [{ getFunctions, httpsCallable, connectFunctionsEmulator }, { default: app }] = await Promise.all([
    import('firebase/functions'),
    import('@/lib/firebase'),
  ]);
  const fns = getFunctions(app, 'us-central1');
  // Local testing only (npm run dev:auth-emulator): call the functions emulator, never the live project.
  if (import.meta.env.VITE_USE_AUTH_EMULATOR === 'true') {
    try {
      connectFunctionsEmulator(fns, '127.0.0.1', 5001);
    } catch {
      /* already connected (HMR) */
    }
  }
  try {
    const res = await httpsCallable<Record<string, unknown>, T>(fns, name)(data);
    return res.data;
  } catch (err) {
    const message = (err as { message?: unknown })?.message;
    throw new Error(typeof message === 'string' && message ? message : 'That did not work. Try again.');
  }
}
