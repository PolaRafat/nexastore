/**
 * Order numbers people read out loud: NX-20261214-001000.
 *
 * The date part is the shop's own day (STORE_TIMEZONE), not UTC, because "today's
 * orders" is a question a shop owner asks in the evening, when UTC has already
 * moved to tomorrow. The number part comes from a database sequence, so two
 * checkouts in the same millisecond cannot be given the same number.
 */
export function formatOrderNumber(sequence: bigint | number | string, at: Date, timeZone: string): string {
  return `NX-${dayIn(timeZone, at)}-${String(sequence).padStart(6, '0')}`;
}

function dayIn(timeZone: string, at: Date): string {
  try {
    // en-CA formats a date as 2026-12-14; the number keeps the digits only.
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .format(at)
      .replace(/-/g, '');
  } catch {
    return at.toISOString().slice(0, 10).replace(/-/g, '');
  }
}
