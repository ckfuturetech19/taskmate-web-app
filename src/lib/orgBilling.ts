/**
 * Org Pro billing helpers (pure, no network). The server checks everything again: the plan, the GSTIN and the role.
 */

/** Interval names the billing function accepts. Prices are set in Razorpay, not in the app. */
export const ORG_INTERVAL_OPTIONS = [
  { value: 'monthly', label: 'Monthly', note: 'Billed every month' },
  { value: 'six_month', label: 'Every 6 months', note: 'Billed every six months' },
  { value: 'yearly', label: 'Yearly', note: 'Billed once a year' },
] as const;

export type OrgInterval = (typeof ORG_INTERVAL_OPTIONS)[number]['value'];

/** Browser timezones inside India. The optional GSTIN field is shown only for these. */
export const INDIA_TIME_ZONES: readonly string[] = ['Asia/Kolkata', 'Asia/Calcutta'];

/** True when the browser's timezone is in India. An unknown timezone counts as not India. */
export function isIndiaTimeZone(timeZone: string | null | undefined): boolean {
  return typeof timeZone === 'string' && INDIA_TIME_ZONES.includes(timeZone);
}

/** The timezone of the browser the page is open in, or undefined when the browser does not report one. */
export function browserTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

const GSTIN_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * India GSTIN: 2-digit state code, 10-character PAN, 1 entity digit, the letter Z, and a check character (GST mod-36).
 * Same rule as the server (functions/src/modules/billing/orgBillingRules.ts).
 */
export function isValidGstin(value: string): boolean {
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const factor = i % 2 === 0 ? 1 : 2;
    const product = GSTIN_CHARS.indexOf(value[i]) * factor;
    sum += Math.floor(product / 36) + (product % 36);
  }
  const check = (36 - (sum % 36)) % 36;
  return GSTIN_CHARS[check] === value[14];
}

/**
 * The GSTIN the person typed, cleaned up: trimmed and upper-cased. Empty means "none".
 * Returns { value } when it is acceptable, or { error } with a message to show.
 */
export function checkGstinInput(raw: string): { value: string | null; error?: string } {
  const cleaned = raw.trim().toUpperCase();
  if (cleaned === '') return { value: null };
  if (!isValidGstin(cleaned)) {
    return { value: null, error: 'Enter a valid 15-character GSTIN, or leave the field empty.' };
  }
  return { value: cleaned };
}

/** Org Pro is active only when the plan says so and the paid period has not ended. */
export function orgProActive(plan: unknown, planExpiresAt: Date | null | undefined, now: Date): boolean {
  return plan === 'org_pro' && !!planExpiresAt && planExpiresAt.getTime() > now.getTime();
}

/** A price as Razorpay stores it: the amount in the currency's smallest unit (paise for INR). */
export interface OrgPlanPrice {
  amount: number;
  currency: string;
  period: 'monthly' | 'yearly';
  /** How many periods between charges: 6 with "monthly" means every six months. */
  every: number;
}

/** One Org Pro option from the server: its price, or unavailable when Razorpay could not give one. */
export type OrgPlanOffer = ({ interval: OrgInterval; available: true } & OrgPlanPrice) | { interval: OrgInterval; available: false };

/** The price text, such as "₹499 every month" or "₹2,999 every 6 months". Decimals follow the currency's own rule. */
export function formatPlanPrice(price: OrgPlanPrice): string {
  const digits = new Intl.NumberFormat('en-IN', { style: 'currency', currency: price.currency }).resolvedOptions().maximumFractionDigits ?? 2;
  const money = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: price.currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  }).format(price.amount / 10 ** digits);
  const unit = price.period === 'monthly' ? 'month' : 'year';
  const when = price.every === 1 ? `every ${unit}` : `every ${price.every} ${unit}s`;
  return `${money} ${when}`;
}
