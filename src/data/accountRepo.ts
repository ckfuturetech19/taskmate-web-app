import { callOrgFunction } from './orgsCallable';

/**
 * Deletes the signed-in person's account and their data. The server checks the typed confirmation, refuses while the person
 * still owns an organization, removes the data, and deletes the sign-in last.
 */
export async function deleteMyAccount(): Promise<void> {
  await callOrgFunction<{ deleted: boolean }>('deleteMyAccount', { confirm: 'DELETE' });
}

/**
 * Everything TaskMate holds about the signed-in person, as JSON (the right of access and portability). Secrets such as
 * linked Google Calendar tokens and sign-in sessions are not included; see the notice inside the file.
 */
export async function exportMyData(): Promise<unknown> {
  return callOrgFunction<unknown>('exportMyData', {});
}

/**
 * Records that the person accepted the current Terms and Privacy Policy and confirmed their age. The server stores the
 * version it was given, and refuses a version that is no longer current.
 */
export async function acceptLegalTerms(input: { termsVersion: string; privacyVersion: string; adult: boolean }): Promise<void> {
  await callOrgFunction<{ termsVersion: string; privacyVersion: string }>('acceptLegalTerms', input);
}
