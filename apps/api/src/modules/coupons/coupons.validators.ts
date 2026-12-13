import { z } from 'zod';

const trimmed = (min: number, max: number) => z.string().trim().min(min).max(max);

const money = z.coerce
  .number()
  .finite()
  .min(0)
  .max(9_999_999)
  .transform((value) => Math.round(value * 100) / 100);

/** Codes are matched in upper case, so a shopper can type "welcome10". */
export const couponCodeSchema = z
  .string()
  .trim()
  .min(3)
  .max(32)
  .regex(/^[A-Za-z0-9_-]+$/, 'Use letters, numbers, dash or underscore only.')
  .transform((value) => value.toUpperCase());

export const applyCouponBodySchema = z.object({ code: couponCodeSchema });

export const createCouponBodySchema = z
  .object({
    code: couponCodeSchema,
    kind: z.enum(['PERCENT', 'FIXED']),
    percentBps: z.coerce.number().int().min(1).max(10_000).optional(),
    fixedAmount: money.optional(),
    minSubtotal: money.default(0),
    maxDiscount: money.nullable().optional(),
    startsAt: z.coerce.date().optional(),
    endsAt: z.coerce.date().nullable().optional(),
    globalLimit: z.coerce.number().int().min(1).max(1_000_000).nullable().optional(),
    perUserLimit: z.coerce.number().int().min(1).max(1_000).nullable().optional(),
    isActive: z.boolean().default(true),
  })
  .superRefine((value, ctx) => {
    if (value.kind === 'PERCENT' && value.percentBps === undefined) {
      ctx.addIssue({ code: 'custom', path: ['percentBps'], message: 'A percent coupon needs percentBps.' });
    }
    if (value.kind === 'FIXED' && value.fixedAmount === undefined) {
      ctx.addIssue({ code: 'custom', path: ['fixedAmount'], message: 'A fixed coupon needs fixedAmount.' });
    }
    if (value.endsAt && value.startsAt && value.endsAt.getTime() <= value.startsAt.getTime()) {
      ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'endsAt must be after startsAt.' });
    }
  });

export const updateCouponBodySchema = z
  .object({
    minSubtotal: money.optional(),
    maxDiscount: money.nullable().optional(),
    startsAt: z.coerce.date().optional(),
    endsAt: z.coerce.date().nullable().optional(),
    globalLimit: z.coerce.number().int().min(1).max(1_000_000).nullable().optional(),
    perUserLimit: z.coerce.number().int().min(1).max(1_000).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'Send at least one field to change.' });

export type ApplyCouponInput = z.infer<typeof applyCouponBodySchema>;
export type CreateCouponInput = z.infer<typeof createCouponBodySchema>;
export type UpdateCouponInput = z.infer<typeof updateCouponBodySchema>;
