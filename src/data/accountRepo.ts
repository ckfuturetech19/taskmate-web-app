import { callOrgFunction } from './orgsCallable';

/**
 * Records that the person accepted the current Terms and Privacy Policy and confirmed their age. The server stores the
 * version it was given, and refuses a version that is no longer current.
 */
export async function acceptLegalTerms(input: { termsVersion: string; privacyVersion: string; adult: boolean }): Promise<void> {
  await callOrgFunction<{ termsVersion: string; privacyVersion: string }>('acceptLegalTerms', input);
}
