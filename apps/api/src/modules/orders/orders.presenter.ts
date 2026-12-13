import type { Prisma } from '@prisma/client';
import { moneyString } from '../../shared/money.js';

/**
 * The shape every order response uses. One presenter, so the customer's order page,
 * the admin's order page and the checkout reply cannot drift apart.
 *
 * The product relation is read live only to give the storefront a link back to the
 * product page; everything a receipt must keep is the snapshot on the line itself.
 */
export const orderInclude = {
  items: {
    orderBy: [{ position: 'asc' }, { id: 'asc' }],
    include: { product: { select: { id: true, slug: true, name: true } } },
  },
  payments: { orderBy: { attempt: 'desc' } },
  statusEvents: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
} satisfies Prisma.OrderInclude;

export type OrderWithRelations = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

export type PresentedPayment = {
  provider: 'COD' | 'STRIPE';
  state: 'PENDING' | 'AUTHORIZED' | 'PAID' | 'FAILED' | 'REFUNDED' | 'CANCELLED';
  attempt: number;
  amount: string;
  currency: string;
  refundedAmount: string;
  failureCode: string | null;
  refundReason: string | null;
  settledAt: string | null;
  refundedAt: string | null;
  createdAt: string;
};

export type PresentedOrder = {
  id: string;
  number: string;
  status: string;
  paymentMethod: 'COD' | 'STRIPE';
  /** The newest payment attempt's state: what the customer needs to know first. */
  paymentState: PresentedPayment['state'] | null;
  placedAt: string;
  updatedAt: string;
  customer: { name: string; email: string; phone: string };
  shippingAddress: Prisma.JsonValue;
  couponCode: string | null;
  totals: {
    currency: string;
    subtotal: string;
    discount: string;
    shipping: string;
    total: string;
  };
  items: Array<{
    id: string;
    productId: string;
    variantId: string;
    productName: string;
    productSlug: string | null;
    variantLabel: string;
    sku: string;
    categoryName: string;
    unitPrice: string;
    quantity: number;
    lineTotal: string;
    /** Whether this line can still be reviewed (delivered, and not reviewed yet). */
    reviewable: boolean;
  }>;
  payment: PresentedPayment | null;
  /** Every attempt, newest first: a failed card attempt is part of the story. */
  paymentAttempts: PresentedPayment[];
  tracking: { carrier: string; number: string; shippedAt: string } | null;
  /** The order's own history, oldest first, which is what the customer's tracker shows. */
  timeline: Array<{
    status: string;
    at: string;
    reason: string | null;
    tracking: { carrier: string; number: string } | null;
  }>;
  /** Only present on the reply that opened a card payment. */
  redirectUrl?: string | null;
};

function toPayment(payment: OrderWithRelations['payments'][number]): PresentedPayment {
  return {
    provider: payment.provider,
    state: payment.state,
    attempt: payment.attempt,
    amount: moneyString(payment.amount),
    currency: payment.currency,
    refundedAmount: moneyString(payment.refundedAmount),
    failureCode: payment.failureCode,
    refundReason: payment.refundReason,
    settledAt: payment.settledAt ? payment.settledAt.toISOString() : null,
    refundedAt: payment.refundedAt ? payment.refundedAt.toISOString() : null,
    createdAt: payment.createdAt.toISOString(),
  };
}

export function toOrder(
  order: OrderWithRelations,
  options: { redirectUrl?: string | null; reviewedItemIds?: Set<string> } = {},
): PresentedOrder {
  const reviewed = options.reviewedItemIds ?? new Set<string>();
  const shippedEvent = [...order.statusEvents]
    .reverse()
    .find((event) => event.trackingNumber !== null && event.trackingCarrier !== null);

  return {
    id: order.id,
    number: order.number,
    status: order.status,
    paymentMethod: order.paymentMethod,
    paymentState: order.payments[0]?.state ?? null,
    placedAt: order.placedAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    customer: {
      name: order.customerName,
      email: order.emailSnapshot,
      phone: order.phoneSnapshot,
    },
    shippingAddress: order.shippingAddress,
    couponCode: order.couponCodeSnapshot,
    totals: {
      currency: order.currency,
      subtotal: moneyString(order.subtotal),
      discount: moneyString(order.discount),
      shipping: moneyString(order.shipping),
      total: moneyString(order.total),
    },
    items: order.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      variantId: item.variantId,
      productName: item.productName,
      productSlug: item.product?.slug ?? null,
      variantLabel: item.variantLabel,
      sku: item.skuSnapshot,
      categoryName: item.categoryName,
      unitPrice: moneyString(item.unitPrice),
      quantity: item.quantity,
      lineTotal: moneyString(item.lineSubtotal),
      reviewable: order.status === 'DELIVERED' && !reviewed.has(item.id),
    })),
    payment: order.payments[0] ? toPayment(order.payments[0]) : null,
    paymentAttempts: order.payments.map(toPayment),
    tracking:
      shippedEvent === undefined
        ? null
        : {
            carrier: shippedEvent.trackingCarrier as string,
            number: shippedEvent.trackingNumber as string,
            shippedAt: shippedEvent.createdAt.toISOString(),
          },
    timeline: order.statusEvents.map((event) => ({
      status: event.toStatus,
      at: event.createdAt.toISOString(),
      reason: event.reason,
      tracking:
        event.trackingCarrier !== null && event.trackingNumber !== null
          ? { carrier: event.trackingCarrier, number: event.trackingNumber }
          : null,
    })),
    ...(options.redirectUrl === undefined ? {} : { redirectUrl: options.redirectUrl }),
  };
}

/** The list does not need every line, but it does need the counts. */
export const orderSummaryInclude = {
  items: { select: { quantity: true } },
  payments: { orderBy: { attempt: 'desc' }, take: 1 },
} satisfies Prisma.OrderInclude;

export type OrderSummaryRow = Prisma.OrderGetPayload<{ include: typeof orderSummaryInclude }>;

export function toSummaryRow(order: OrderSummaryRow) {
  return {
    id: order.id,
    number: order.number,
    status: order.status,
    paymentMethod: order.paymentMethod,
    paymentState: order.payments[0]?.state ?? null,
    placedAt: order.placedAt.toISOString(),
    itemCount: order.items.reduce((total, item) => total + item.quantity, 0),
    total: moneyString(order.total),
    currency: order.currency,
    customerName: order.customerName,
    customerEmail: order.emailSnapshot,
  };
}
