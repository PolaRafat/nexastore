import { Prisma, type Coupon } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { checkCoupon, couponDiscount } from '../../src/modules/coupons/coupon-rules.js';

const now = new Date('2026-06-01T12:00:00.000Z');

function coupon(overrides: Partial<Coupon> = {}): Coupon {
  return {
    id: 'coupon-1',
    code: 'TEST10',
    kind: 'PERCENT',
    percentBps: 1000,
    fixedAmount: null,
    minSubtotal: new Prisma.Decimal(0),
    maxDiscount: null,
    startsAt: new Date('2026-01-01T00:00:00.000Z'),
    endsAt: null,
    globalLimit: null,
    perUserLimit: null,
    isActive: true,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  } as Coupon;
}

const base = {
  now,
  signedIn: true,
  perUserRedemptions: 0,
  totalRedemptions: 0,
};

describe('couponDiscount', () => {
  it('takes a percentage of the subtotal', () => {
    expect(couponDiscount(coupon(), new Prisma.Decimal('1000')).toFixed(2)).toBe('100.00');
  });

  it('rounds to piasters', () => {
    expect(couponDiscount(coupon(), new Prisma.Decimal('129.99')).toFixed(2)).toBe('13.00');
  });

  it('stops at the cap', () => {
    const capped = coupon({ maxDiscount: new Prisma.Decimal('200') });
    expect(couponDiscount(capped, new Prisma.Decimal('3000')).toFixed(2)).toBe('200.00');
  });

  it('takes a fixed amount off, and never more than the subtotal', () => {
    const fixed = coupon({ kind: 'FIXED', percentBps: null, fixedAmount: new Prisma.Decimal('100') });
    expect(couponDiscount(fixed, new Prisma.Decimal('800')).toFixed(2)).toBe('100.00');
    expect(couponDiscount(fixed, new Prisma.Decimal('60')).toFixed(2)).toBe('60.00');
  });
});

describe('checkCoupon', () => {
  it('accepts a coupon that applies', () => {
    const result = checkCoupon({ ...base, coupon: coupon(), subtotal: new Prisma.Decimal('500') });
    expect(result).toEqual({ ok: true, discount: expect.anything() });
  });

  it('refuses an inactive coupon', () => {
    const result = checkCoupon({ ...base, coupon: coupon({ isActive: false }), subtotal: new Prisma.Decimal('500') });
    expect(result).toMatchObject({ ok: false, code: 'COUPON_INACTIVE' });
  });

  it('refuses a coupon that has not started, and one that has ended', () => {
    expect(
      checkCoupon({
        ...base,
        coupon: coupon({ startsAt: new Date('2026-07-01T00:00:00.000Z') }),
        subtotal: new Prisma.Decimal('500'),
      }),
    ).toMatchObject({ ok: false, code: 'COUPON_NOT_STARTED' });

    expect(
      checkCoupon({
        ...base,
        coupon: coupon({ endsAt: new Date('2026-05-01T00:00:00.000Z') }),
        subtotal: new Prisma.Decimal('500'),
      }),
    ).toMatchObject({ ok: false, code: 'COUPON_EXPIRED' });
  });

  it('refuses a cart below the minimum subtotal', () => {
    const result = checkCoupon({
      ...base,
      coupon: coupon({ minSubtotal: new Prisma.Decimal('800') }),
      subtotal: new Prisma.Decimal('799.99'),
    });
    expect(result).toMatchObject({ ok: false, code: 'COUPON_MIN_SUBTOTAL' });
  });

  it('refuses when the global limit is used up', () => {
    const result = checkCoupon({
      ...base,
      coupon: coupon({ globalLimit: 5 }),
      subtotal: new Prisma.Decimal('500'),
      totalRedemptions: 5,
    });
    expect(result).toMatchObject({ ok: false, code: 'COUPON_LIMIT_REACHED' });
  });

  it('refuses when this customer has used their share', () => {
    const result = checkCoupon({
      ...base,
      coupon: coupon({ perUserLimit: 1 }),
      subtotal: new Prisma.Decimal('500'),
      perUserRedemptions: 1,
    });
    expect(result).toMatchObject({ ok: false, code: 'COUPON_USER_LIMIT_REACHED' });
  });

  it('cannot check a per-customer limit for a guest, so it does not pretend to', () => {
    const result = checkCoupon({
      ...base,
      signedIn: false,
      coupon: coupon({ perUserLimit: 1 }),
      subtotal: new Prisma.Decimal('500'),
      perUserRedemptions: 1,
    });
    expect(result.ok).toBe(true);
  });

  it('refuses an empty cart', () => {
    const result = checkCoupon({ ...base, coupon: coupon(), subtotal: new Prisma.Decimal(0) });
    expect(result).toMatchObject({ ok: false, code: 'COUPON_EMPTY_CART' });
  });
});
