// @vitest-environment node
import { describe, expect, it } from 'vitest';
import * as web from './legalVersions';
import * as server from '../../../taskmate/functions/src/modules/legal/legalAcceptance';

describe('legal versions', () => {
  it('match the versions the server records, so the gate and the record never disagree', () => {
    expect(web.TERMS_VERSION).toBe(server.TERMS_VERSION);
    expect(web.PRIVACY_VERSION).toBe(server.PRIVACY_VERSION);
  });

  it('count a stored acceptance as current only when it covers both current versions', () => {
    expect(web.acceptanceIsCurrent(undefined)).toBe(false);
    expect(web.acceptanceIsCurrent({ termsVersion: web.TERMS_VERSION })).toBe(false);
    expect(web.acceptanceIsCurrent({ termsVersion: '2020-01-01', privacyVersion: web.PRIVACY_VERSION })).toBe(false);
    expect(web.acceptanceIsCurrent({ termsVersion: web.TERMS_VERSION, privacyVersion: web.PRIVACY_VERSION })).toBe(true);
  });
});
