import type { Coupon, Prisma } from '@prisma/client';
import { ERROR_CODES, type ErrorCode } from '../../shared/errors/error-codes.js';
import { decimal, moneyString, round2, zero } from '../../shared/money.js';

/**
 * The rules a coupon is checked against, as pure functions. No database, no
 * HTTP: given a coupon row, a subtotal and the counts already in the database,
 * they decide whether the coupon applies and how much it takes off. Keeping them
 * here is what makes "why was my coupon refused" answerable and testable.
 */

export type CouponCheckInput = {
  coupon: Coupon;
  subtotal: Prisma.Decimal;
  now: Date;
  /** A guest cart can be priced, but the per-customer limit needs a customer. */
  signedIn: boolean;
  /** Redemptions this customer already holds or used, for this coupon. */
  perUserRedemptions: number;
  /** Redemptions held or used by everyone, for this coupon. */
  totalRedemptions: number;
};

export type CouponCheck =
  | { ok: true; discount: Prisma.Decimal }
  | { ok: false; code: ErrorCode; message: string };

/** The discount this coupon gives on this subtotal, before any limit is applied. */
export function couponDiscount(coupon: Coupon, subtotal: Prisma.Decimal): Prisma.Decimal {
  let discount =
    coupon.kind === 'PERCENT'
      ? round2(subtotal.mul(decimal(coupon.percentBps ?? 0)).div(10_000))
      : round2(decimal(coupon.fixedAmount ?? 0));

  if (coupon.maxDiscount !== null) {
    const cap = decimal(coupon.maxDiscount);
    if (discount.greaterThan(cap)) discount = cap;
  }

  // Never more than the basket is worth, and never negative.
  if (discount.greaterThan(subtotal)) discount = subtotal;
  return discount.lessThan(0) ? zero() : discount;
}

export function checkCoupon(input: CouponCheckInput): CouponCheck {
  const { coupon, subtotal, now } = input;

  if (!coupon.isActive) {
    return { ok: false, code: ERROR_CODES.COUPON_INACTIVE, message: 'That coupon is no longer available.' };
  }

  if (coupon.startsAt.getTime() > now.getTime()) {
    return { ok: false, code: ERROR_CODES.COUPON_NOT_STARTED, message: 'That coupon is not active yet.' };
  }

  if (coupon.endsAt !== null && coupon.endsAt.getTime() <= now.getTime()) {
    return { ok: false, code: ERROR_CODES.COUPON_EXPIRED, message: 'That coupon has expired.' };
  }

  if (subtotal.lessThanOrEqualTo(0)) {
    return {
      ok: false,
      code: ERROR_CODES.COUPON_EMPTY_CART,
      message: 'Add something to your cart before applying a coupon.',
    };
  }

  const minSubtotal = decimal(coupon.minSubtotal);
  if (subtotal.lessThan(minSubtotal)) {
    return {
      ok: false,
      code: ERROR_CODES.COUPON_MIN_SUBTOTAL,
      message: `That coupon needs a subtotal of at least ${moneyString(minSubtotal)} EGP.`,
    };
  }

  if (coupon.globalLimit !== null && input.totalRedemptions >= coupon.globalLimit) {
    return {
      ok: false,
      code: ERROR_CODES.COUPON_LIMIT_REACHED,
      message: 'That coupon has been used the maximum number of times.',
    };
  }

  if (
    coupon.perUserLimit !== null &&
    input.signedIn &&
    input.perUserRedemptions >= coupon.perUserLimit
  ) {
    return {
      ok: false,
      code: ERROR_CODES.COUPON_USER_LIMIT_REACHED,
      message: 'You have already used that coupon as many times as it allows.',
    };
  }

  const discount = couponDiscount(coupon, subtotal);
  if (discount.lessThanOrEqualTo(0)) {
    return {
      ok: false,
      code: ERROR_CODES.COUPON_EMPTY_CART,
      message: 'That coupon takes nothing off this cart.',
    };
  }

  return { ok: true, discount };
}
