/**
 * Email domains: which ones are public providers (anyone may hold an address there, so they never prove a company) and
 * which are custom company domains. Pure functions, unit tested in emailDomains.test.ts.
 *
 * The built-in list is a fallback. The live list is system_configs/emailDomains (field `publicDomains`), which the
 * backend reads too, so it can be extended without a release. Both lists are merged; the built-in one never shrinks.
 */

/** Public email providers, lowercase. Extend in system_configs/emailDomains rather than here when you can. */
export const BUILT_IN_PUBLIC_EMAIL_DOMAINS: readonly string[] = [
  'gmail.com', 'googlemail.com',
  'yahoo.com', 'yahoo.co.uk', 'yahoo.co.in', 'yahoo.fr', 'yahoo.de', 'ymail.com', 'rocketmail.com',
  'outlook.com', 'outlook.in', 'outlook.co.uk', 'live.com', 'live.co.uk', 'live.in', 'msn.com',
  'hotmail.com', 'hotmail.co.uk', 'hotmail.fr', 'hotmail.de',
  'icloud.com', 'me.com', 'mac.com',
  'aol.com', 'verizon.net', 'att.net', 'comcast.net', 'sbcglobal.net', 'cox.net', 'charter.net', 'earthlink.net', 'bellsouth.net',
  'proton.me', 'protonmail.com', 'protonmail.ch', 'pm.me', 'tutanota.com', 'tutamail.com',
  'gmx.com', 'gmx.net', 'gmx.de', 'web.de', 'mail.com', 'zoho.com', 'zohomail.com',
  'yandex.com', 'yandex.ru', 'mail.ru', 'inbox.com', 'fastmail.com', 'fastmail.fm', 'hey.com', 'duck.com',
  'qq.com', '163.com', '126.com', 'sina.com', 'naver.com', 'daum.net', 'hanmail.net', 'rediffmail.com',
  'laposte.net', 'orange.fr', 'free.fr', 'sfr.fr', 'wanadoo.fr', 't-online.de', 'libero.it', 'virgilio.it',
  'bol.com.br', 'uol.com.br', 'terra.com.br', 'ig.com.br', 'seznam.cz', 'wp.pl', 'o2.pl', 'onet.pl',
];

/** The domain part of an address, trimmed and lowercase. Empty when there is no usable domain. */
export const emailDomainOf = (email: string): string => {
  const at = email.lastIndexOf('@');
  if (at < 0) return '';
  return email.slice(at + 1).trim().toLowerCase();
};

/** Merges the built-in list with a configured one (extra entries only add; nothing is removed). */
export const mergePublicDomains = (configured: readonly string[] = []): Set<string> => {
  const out = new Set(BUILT_IN_PUBLIC_EMAIL_DOMAINS);
  for (const d of configured) {
    const domain = typeof d === 'string' ? d.trim().toLowerCase() : '';
    if (domain) out.add(domain);
  }
  return out;
};

/**
 * True when the domain belongs to a public provider, or is empty or unusable. Subdomains of a public provider count too
 * (mail.yahoo.com is Yahoo's). Unknown domains are custom: the caller still has to verify them before any auto-join.
 */
export const isPublicEmailDomain = (domain: string, publicDomains: ReadonlySet<string> = mergePublicDomains()): boolean => {
  const d = domain.trim().toLowerCase();
  if (d === '' || !d.includes('.')) return true;
  const parts = d.split('.');
  for (let i = 0; i < parts.length - 1; i += 1) {
    if (publicDomains.has(parts.slice(i).join('.'))) return true;
  }
  return false;
};

/** Whether an address is at a public provider (or has no usable domain). */
export const isPublicEmail = (email: string, publicDomains?: ReadonlySet<string>): boolean =>
  isPublicEmailDomain(emailDomainOf(email), publicDomains);
