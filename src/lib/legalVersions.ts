/**
 * The versions of the Terms of Service and the Privacy Policy that people accept. These must equal TERMS_VERSION and
 * PRIVACY_VERSION in functions/src/modules/legal/legalAcceptance.ts (lib/legalVersions.test.ts checks that they match).
 * Change both when the text changes in a way that matters to people; everyone is then asked to accept the new version once.
 */
export const TERMS_VERSION = '2026-12-04';
export const PRIVACY_VERSION = '2026-12-04';

/** Whether a stored acceptance (user_profiles/{uid}.legal) covers the current versions. */
export function acceptanceIsCurrent(legal: { termsVersion?: string; privacyVersion?: string } | null | undefined): boolean {
  return !!legal && legal.termsVersion === TERMS_VERSION && legal.privacyVersion === PRIVACY_VERSION;
}
