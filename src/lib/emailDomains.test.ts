import { describe, expect, it } from 'vitest';
import { BUILT_IN_PUBLIC_EMAIL_DOMAINS, emailDomainOf, isPublicEmail, isPublicEmailDomain, mergePublicDomains } from './emailDomains';

describe('emailDomainOf', () => {
  it('reads the domain after the last @, trimmed and lowercase', () => {
    expect(emailDomainOf('Mei@Acme.COM')).toBe('acme.com');
    expect(emailDomainOf('a@b@acme.io')).toBe('acme.io');
    expect(emailDomainOf('no-at-sign')).toBe('');
  });
});

describe('public providers', () => {
  it('treats the common providers as public, including country variants and subdomains', () => {
    for (const email of ['x@gmail.com', 'x@Outlook.com', 'x@yahoo.co.uk', 'x@icloud.com', 'x@proton.me', 'x@mail.yahoo.com', 'x@gmx.net', 'x@hotmail.co.uk']) {
      expect(isPublicEmail(email), email).toBe(true);
    }
  });

  it('treats a company domain as custom', () => {
    expect(isPublicEmail('mei@acme.com')).toBe(false);
    expect(isPublicEmail('mei@acme.co.uk')).toBe(false);
    expect(isPublicEmail('mei@example-company.io')).toBe(false);
  });

  it('treats an empty or unusable domain as public, so it never joins anyone', () => {
    expect(isPublicEmail('nodomain')).toBe(true);
    expect(isPublicEmailDomain('')).toBe(true);
    expect(isPublicEmailDomain('localhost')).toBe(true);
  });

  it('a configured list adds providers, and the built-in list is never shrunk', () => {
    const merged = mergePublicDomains(['Example-Mail.TEST', '  ', 'not-a-string' as unknown as string]);
    expect(merged.has('example-mail.test')).toBe(true);
    expect(merged.has('gmail.com')).toBe(true);
    expect(isPublicEmailDomain('corp.example-mail.test', merged)).toBe(true);
    expect(isPublicEmailDomain('acme.com', merged)).toBe(false);
  });

  it('the built-in list has no duplicates and is lowercase', () => {
    const set = new Set(BUILT_IN_PUBLIC_EMAIL_DOMAINS);
    expect(set.size).toBe(BUILT_IN_PUBLIC_EMAIL_DOMAINS.length);
    for (const d of BUILT_IN_PUBLIC_EMAIL_DOMAINS) expect(d).toBe(d.toLowerCase());
  });
});
