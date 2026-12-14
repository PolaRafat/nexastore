import type { Locale } from './i18n';

/**
 * Prices arrive as decimal strings ("1299.90") because the API never lets money
 * become a float. They are formatted here, never summed in the browser: every
 * total the shopper sees comes from the server.
 */
export function formatMoney(value: string | number, locale: Locale, options: { decimals?: boolean } = {}): string {
  // An empty string is "no amount", not zero: Number('') is 0 and would print a
  // price the API never sent.
  const amount = typeof value === 'number' ? value : value.trim() === '' ? Number.NaN : Number(value);
  if (!Number.isFinite(amount)) return '—';

  const decimals = options.decimals ?? !Number.isInteger(amount);
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: decimals ? 2 : 0,
  }).format(amount);

  return locale === 'ar' ? `${formatted} ج.م` : `EGP ${formatted}`;
}

export function toNumber(value: string | number): number {
  return typeof value === 'number' ? value : Number(value);
}

export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US').format(value);
}

export function formatDate(iso: string, locale: Locale, withTime = false): string {
  const date = new Date(iso);
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    dateStyle: 'medium',
    ...(withTime ? { timeStyle: 'short' } : {}),
  }).format(date);
}

/** "خصم 20%" — how much came off, when the variant has a sale price. */
export function discountPercent(listPrice: string, unitPrice: string): number | null {
  const list = toNumber(listPrice);
  const paid = toNumber(unitPrice);
  if (!Number.isFinite(list) || !Number.isFinite(paid) || list <= 0 || paid >= list) return null;
  return Math.round(((list - paid) / list) * 100);
}
