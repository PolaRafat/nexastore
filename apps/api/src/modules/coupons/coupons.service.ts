import { Prisma, type Coupon, type PrismaClient } from '@prisma/client';
import { AppError } from '../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../shared/errors/error-codes.js';
import { decimal, moneyString } from '../../shared/money.js';
import { checkCoupon, type CouponCheck } from './coupon-rules.js';
import type { CreateCouponInput, UpdateCouponInput } from './coupons.validators.js';

export type CouponsService = ReturnType<typeof createCouponsService>;

/** A redemption that still counts against a limit. A released one does not. */
const COUNTED_STATES = ['HELD', 'USED'] as const;

export function createCouponsService(prisma: PrismaClient) {
  /**
   * Checks a coupon against one cart. The limits are counted from the redemption
   * table, not from a number on the coupon, so two shoppers cannot both take the
   * last one: the count and the insert happen in the same transaction later, at
   * checkout, and the unique index on a used redemption is the backstop.
   */
  async function evaluate(input: {
    coupon: Coupon;
    subtotal: Prisma.Decimal;
    userId: string | null;
  }): Promise<CouponCheck> {
    const [totalRedemptions, perUserRedemptions] = await Promise.all([
      prisma.couponRedemption.count({
        where: { couponId: input.coupon.id, state: { in: [...COUNTED_STATES] } },
      }),
      input.userId === null
        ? Promise.resolve(0)
        : prisma.couponRedemption.count({
            where: {
              couponId: input.coupon.id,
              userId: input.userId,
              state: { in: [...COUNTED_STATES] },
            },
          }),
    ]);

    return checkCoupon({
      coupon: input.coupon,
      subtotal: input.subtotal,
      now: new Date(),
      signedIn: input.userId !== null,
      perUserRedemptions,
      totalRedemptions,
    });
  }

  /** A code that exists and can be used on this cart, or an error saying why not. */
  async function requireUsable(
    code: string,
    subtotal: Prisma.Decimal,
    userId: string | null,
  ): Promise<{ coupon: Coupon; discount: Prisma.Decimal }> {
    const coupon = await prisma.coupon.findUnique({ where: { code } });
    if (!coupon) throw AppError.notFound('That coupon code does not exist.');

    const check = await evaluate({ coupon, subtotal, userId });
    if (!check.ok) throw new AppError(422, check.code, check.message);

    return { coupon, discount: check.discount };
  }

  function toAdminCoupon(
    coupon: Coupon & { _count?: { redemptions: number } },
  ) {
    return {
      id: coupon.id,
      code: coupon.code,
      kind: coupon.kind,
      percentBps: coupon.percentBps,
      fixedAmount: coupon.fixedAmount === null ? null : moneyString(coupon.fixedAmount),
      minSubtotal: moneyString(coupon.minSubtotal),
      maxDiscount: coupon.maxDiscount === null ? null : moneyString(coupon.maxDiscount),
      startsAt: coupon.startsAt.toISOString(),
      endsAt: coupon.endsAt === null ? null : coupon.endsAt.toISOString(),
      globalLimit: coupon.globalLimit,
      perUserLimit: coupon.perUserLimit,
      isActive: coupon.isActive,
      redemptionCount: coupon._count?.redemptions ?? 0,
      createdAt: coupon.createdAt.toISOString(),
      updatedAt: coupon.updatedAt.toISOString(),
    };
  }

  async function list() {
    const coupons = await prisma.coupon.findMany({
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { redemptions: true } } },
    });
    return coupons.map(toAdminCoupon);
  }

  async function create(input: CreateCouponInput) {
    const coupon = await prisma.coupon.create({
      data: {
        code: input.code,
        kind: input.kind,
        percentBps: input.kind === 'PERCENT' ? input.percentBps ?? null : null,
        fixedAmount: input.kind === 'FIXED' ? decimal(input.fixedAmount ?? 0) : null,
        minSubtotal: decimal(input.minSubtotal),
        maxDiscount: input.maxDiscount === undefined || input.maxDiscount === null ? null : decimal(input.maxDiscount),
        startsAt: input.startsAt ?? new Date(),
        endsAt: input.endsAt ?? null,
        globalLimit: input.globalLimit ?? null,
        perUserLimit: input.perUserLimit ?? null,
        isActive: input.isActive,
      },
      include: { _count: { select: { redemptions: true } } },
    });
    return toAdminCoupon(coupon);
  }

  async function update(id: string, input: UpdateCouponInput) {
    const existing = await prisma.coupon.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw AppError.notFound('That coupon does not exist.');

    const coupon = await prisma.coupon.update({
      where: { id },
      data: {
        ...(input.minSubtotal === undefined ? {} : { minSubtotal: decimal(input.minSubtotal) }),
        ...(input.maxDiscount === undefined
          ? {}
          : { maxDiscount: input.maxDiscount === null ? null : decimal(input.maxDiscount) }),
        ...(input.startsAt === undefined ? {} : { startsAt: input.startsAt }),
        ...(input.endsAt === undefined ? {} : { endsAt: input.endsAt }),
        ...(input.globalLimit === undefined ? {} : { globalLimit: input.globalLimit }),
        ...(input.perUserLimit === undefined ? {} : { perUserLimit: input.perUserLimit }),
        ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
      },
      include: { _count: { select: { redemptions: true } } },
    });
    return toAdminCoupon(coupon);
  }

  /** Coupons are deactivated, never deleted: a past order still names the code. */
  async function deactivate(id: string) {
    const existing = await prisma.coupon.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw AppError.notFound('That coupon does not exist.');

    const coupon = await prisma.coupon.update({
      where: { id },
      data: { isActive: false },
      include: { _count: { select: { redemptions: true } } },
    });
    return toAdminCoupon(coupon);
  }

  return { evaluate, requireUsable, list, create, update, deactivate, toAdminCoupon };
}
