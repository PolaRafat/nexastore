import { z } from 'zod';
import { couponCodeSchema } from '../coupons/coupons.validators.js';

const trimmed = (min: number, max: number) => z.string().trim().min(min).max(max);

const phone = trimmed(6, 20).regex(
  /^\+?[0-9][0-9\s-]{5,19}$/,
  'Use digits, spaces or dashes, with an optional leading +.',
);

/** Money in the body is accepted as a decimal string or a number, then rounded to piasters. */
const money = z
  .union([z.string(), z.number()])
  .transform((value, ctx) => {
    const parsed = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) {
      ctx.addIssue({ code: 'custom', message: 'Use a positive amount, e.g. 250 or "250.00".' });
      return z.NEVER;
    }
    return Math.round(parsed * 100) / 100;
  });

/** A delivery address given at checkout, when the customer does not want to save it. */
export const checkoutAddressSchema = z.object({
  recipient: trimmed(2, 80),
  phone,
  country: z
    .string()
    .trim()
    .length(2, 'Use the two-letter country code, e.g. EG.')
    .transform((value) => value.toUpperCase())
    .default('EG'),
  region: trimmed(2, 80),
  city: trimmed(2, 80),
  line1: trimmed(4, 200),
  line2: trimmed(1, 200).nullable().optional(),
  postalCode: trimmed(1, 20).nullable().optional(),
});

export const checkoutBodySchema = z
  .object({
    paymentMethod: z.enum(['COD', 'STRIPE']),
    /** An address already saved on the account... */
    addressId: z.string().uuid().optional(),
    /** ...or one typed at checkout. Exactly one of the two. */
    address: checkoutAddressSchema.optional(),
    customerName: trimmed(2, 80).optional(),
    phone: phone.optional(),
    /** A code typed at checkout; the cart's own coupon is used when this is absent. */
    couponCode: couponCodeSchema.optional(),
  })
  .superRefine((value, ctx) => {
    const given = [value.addressId, value.address].filter((entry) => entry !== undefined).length;
    if (given !== 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['addressId'],
        message: 'Send either addressId or address, and only one of them.',
      });
    }
  });

export type CheckoutInput = z.infer<typeof checkoutBodySchema>;

export const orderParamsSchema = z.object({ orderId: z.string().uuid() });

export const orderListQuerySchema = z.object({
  status: z
    .enum(['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED'])
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(60).default(20),
});

export type OrderListQuery = z.infer<typeof orderListQuerySchema>;

export const cancelOrderBodySchema = z.object({
  reason: trimmed(3, 200).optional(),
});

export type CancelOrderInput = z.infer<typeof cancelOrderBodySchema>;

export const adminOrderListQuerySchema = orderListQuerySchema.extend({
  /** Matches the order number, the customer's email or their name. */
  q: trimmed(1, 120).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export type AdminOrderListQuery = z.infer<typeof adminOrderListQuerySchema>;

export const adminOrderStatusBodySchema = z.object({
  status: z.enum(['CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED']),
  reason: trimmed(3, 200).optional(),
  trackingCarrier: trimmed(2, 60).optional(),
  trackingNumber: trimmed(2, 60).optional(),
  /** Cash collected on delivery, when the courier's receipt has a reference. */
  collectionProofRef: trimmed(2, 120).optional(),
});

export type AdminOrderStatusInput = z.infer<typeof adminOrderStatusBodySchema>;

export const adminRefundBodySchema = z.object({
  /** Absent means refund whatever is still refundable. */
  amount: money.optional(),
  reason: trimmed(3, 200),
});

export type AdminRefundInput = z.infer<typeof adminRefundBodySchema>;

/** Idempotency-Key is a header, not a body field, so it is validated on its own. */
export const idempotencyKeySchema = z
  .string()
  .trim()
  .min(8, 'Use an Idempotency-Key of at least 8 characters, e.g. a UUID.')
  .max(120);
