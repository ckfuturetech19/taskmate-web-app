import { describe, expect, it } from 'vitest';
import { checkGstinInput, formatPlanPrice, isIndiaTimeZone, isValidGstin, orgProActive } from './orgBilling';

describe('Org Pro price text', () => {
  it('shows the amount in rupees and how often it is charged', () => {
    expect(formatPlanPrice({ amount: 49900, currency: 'INR', period: 'monthly', every: 1 })).toBe('₹499 every month');
    expect(formatPlanPrice({ amount: 299900, currency: 'INR', period: 'monthly', every: 6 })).toBe('₹2,999 every 6 months');
    expect(formatPlanPrice({ amount: 499900, currency: 'INR', period: 'yearly', every: 1 })).toBe('₹4,999 every year');
  });
});

describe('India detection by browser timezone', () => {
  it('treats Kolkata and Calcutta as India', () => {
    expect(isIndiaTimeZone('Asia/Kolkata')).toBe(true);
    expect(isIndiaTimeZone('Asia/Calcutta')).toBe(true);
  });

  it('does not treat other timezones, or an unknown one, as India', () => {
    expect(isIndiaTimeZone('Asia/Dubai')).toBe(false);
    expect(isIndiaTimeZone('Europe/London')).toBe(false);
    expect(isIndiaTimeZone('Asia/Kolkata ')).toBe(false);
    expect(isIndiaTimeZone(undefined)).toBe(false);
    expect(isIndiaTimeZone(null)).toBe(false);
  });
});

describe('GSTIN', () => {
  it('accepts the published sample and rejects a wrong check character', () => {
    expect(isValidGstin('27AAPFU0939F1ZV')).toBe(true);
    expect(isValidGstin('27AAPFU0939F1ZW')).toBe(false);
  });

  it('rejects the wrong shape', () => {
    expect(isValidGstin('27AAPFU0939F1V')).toBe(false);
    expect(isValidGstin('27AAPFU0939F1AV')).toBe(false);
  });

  it('empty input means no GSTIN and is not an error', () => {
    expect(checkGstinInput('')).toEqual({ value: null });
    expect(checkGstinInput('   ')).toEqual({ value: null });
  });

  it('trims and upper-cases valid input', () => {
    expect(checkGstinInput('  27aapfu0939f1zv ')).toEqual({ value: '27AAPFU0939F1ZV' });
  });

  it('reports an error for an invalid value', () => {
    const result = checkGstinInput('27AAPFU0939F1ZW');
    expect(result.value).toBeNull();
    expect(result.error).toBeTruthy();
  });
});

describe('Org Pro is active only while the paid period lasts', () => {
  const now = new Date('2030-01-15T00:00:00Z');
  const later = new Date('2030-02-15T00:00:00Z');
  const earlier = new Date('2029-12-15T00:00:00Z');

  it('is active for org_pro with an end date in the future', () => {
    expect(orgProActive('org_pro', later, now)).toBe(true);
  });

  it('is not active once the end date has passed, or with no end date', () => {
    expect(orgProActive('org_pro', earlier, now)).toBe(false);
    expect(orgProActive('org_pro', null, now)).toBe(false);
    expect(orgProActive('org_pro', undefined, now)).toBe(false);
  });

  it('is not active for any other plan value', () => {
    expect(orgProActive('free', later, now)).toBe(false);
    expect(orgProActive(undefined, later, now)).toBe(false);
  });
});
