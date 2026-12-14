import { describe, expect, it } from 'vitest';
import { discountPercent, formatDate, formatMoney, toNumber } from '../lib/money';

describe('formatMoney', () => {
  it('writes Arabic prices with the Egyptian pound and two decimals when there are piasters', () => {
    expect(formatMoney('1299.90', 'ar')).toBe('1,299.90 ج.م');
  });

  it('drops the decimals when the amount is whole', () => {
    expect(formatMoney('899.00', 'ar')).toBe('899 ج.م');
    expect(formatMoney('899.00', 'en')).toBe('EGP 899');
  });

  it('keeps two decimals when a caller asks for them', () => {
    expect(formatMoney('50', 'ar', { decimals: true })).toBe('50.00 ج.م');
  });

  it('never renders NaN to a shopper', () => {
    expect(formatMoney('not-money', 'ar')).toBe('—');
    expect(formatMoney('', 'en')).toBe('—');
  });
});

describe('discountPercent', () => {
  it('reads the sale as a whole percentage', () => {
    expect(discountPercent('499.00', '399.00')).toBe(20);
    expect(discountPercent('1450.00', '1250.00')).toBe(14);
  });

  it('is null when there is nothing off', () => {
    expect(discountPercent('500.00', '500.00')).toBeNull();
    expect(discountPercent('500.00', '600.00')).toBeNull();
    expect(discountPercent('0', '0')).toBeNull();
  });
});

describe('formatDate', () => {
  it('writes a date in the shopper language', () => {
    expect(formatDate('2026-12-14T10:30:00.000Z', 'en')).toMatch(/2026/);
    expect(formatDate('2026-12-14T10:30:00.000Z', 'ar')).toMatch(/٢٠٢٦|2026/);
  });
});

describe('toNumber', () => {
  it('reads the API decimal strings as numbers', () => {
    expect(toNumber('1299.90')).toBe(1299.9);
    expect(toNumber(50)).toBe(50);
  });
});
