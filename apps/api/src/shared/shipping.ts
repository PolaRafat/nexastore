import { Prisma } from '@prisma/client';
import { decimal, round2, zero } from './money.js';

/**
 * Delivery is one flat fee, and an order of goods worth enough ships free.
 *
 * The cart and the checkout both price shipping with this one function, so the
 * number the shopper sees in the cart is the number the order charges.
 */
export type ShippingRule = {
  /** The fee for an order that does not reach the free threshold, e.g. "50". */
  flatFee: string;
  /** Goods total from which delivery is free, e.g. "1000". Empty turns it off. */
  freeOver: string;
};

export type ShippingQuote = {
  fee: Prisma.Decimal;
  free: boolean;
  /** The amount that unlocks free delivery, or null when there is no threshold. */
  threshold: Prisma.Decimal | null;
};

export function shippingRuleFrom(config: { shippingFlatFee: string; shippingFreeOver: string }): ShippingRule {
  return { flatFee: config.shippingFlatFee, freeOver: config.shippingFreeOver };
}

/**
 * Prices delivery for the goods total: the subtotal after any coupon, which is
 * what the customer is actually paying for what is in the box. An empty order
 * ships nothing and costs nothing.
 */
export function quoteShipping(goodsTotal: Prisma.Decimal, rule: ShippingRule): ShippingQuote {
  const threshold = rule.freeOver === '' ? null : decimal(rule.freeOver);
  const fee = decimal(rule.flatFee);

  if (goodsTotal.lessThanOrEqualTo(0)) {
    return { fee: zero(), free: threshold !== null, threshold };
  }

  if (fee.lessThanOrEqualTo(0)) {
    return { fee: zero(), free: true, threshold };
  }

  if (threshold !== null && goodsTotal.greaterThanOrEqualTo(threshold)) {
    return { fee: zero(), free: true, threshold };
  }

  return { fee: round2(fee), free: false, threshold };
}
