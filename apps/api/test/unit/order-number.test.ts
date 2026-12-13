import { describe, expect, it } from 'vitest';
import { formatOrderNumber } from '../../src/modules/orders/order-number.js';

describe('order numbers', () => {
  it('reads NX-<shop day>-<sequence>', () => {
    const at = new Date('2026-12-14T09:30:00.000Z');
    expect(formatOrderNumber(1000n, at, 'Africa/Cairo')).toBe('NX-20261214-001000');
  });

  it('uses the shop day, not the UTC day, in the evening', () => {
    // 22:30 UTC on the 13th is already the 14th in Cairo (UTC+2).
    const at = new Date('2026-12-13T22:30:00.000Z');
    expect(formatOrderNumber(42, at, 'Africa/Cairo')).toBe('NX-20261214-000042');
    expect(formatOrderNumber(42, at, 'UTC')).toBe('NX-20261213-000042');
  });

  it('pads the sequence so numbers sort as text', () => {
    expect(formatOrderNumber(7, new Date('2026-01-02T00:00:00.000Z'), 'UTC')).toBe('NX-20260102-000007');
    expect(formatOrderNumber(1234567, new Date('2026-01-02T00:00:00.000Z'), 'UTC')).toBe(
      'NX-20260102-1234567',
    );
  });

  it('falls back to the UTC day when the timezone is not a real one', () => {
    const at = new Date('2026-12-13T22:30:00.000Z');
    expect(formatOrderNumber(1, at, 'Not/AZone')).toBe('NX-20261213-000001');
  });
});
