import { Prisma } from '@prisma/client';
import { AppError } from '../errors/app-error.js';
import { ERROR_CODES } from '../errors/error-codes.js';

/**
 * Card payments sit behind this interface for the same reason product images sit
 * behind ImageStorage: everything above it (checkout, the webhook, refunds) talks
 * about orders and money, and nothing above it knows Stripe's vocabulary. Tests
 * run the whole flow through a fake gateway, and the Stripe implementation can be
 * replaced without touching a service.
 *
 * What the gateway does NOT decide: whether an order may be paid, whether stock
 * is available, or what a payment's state means for an order. Those are the
 * store's rules, and they live in the orders service.
 */

/** What the store asks the provider to collect. */
export type StartPaymentInput = {
  orderId: string;
  orderNumber: string;
  /** Our Payment row. It is the idempotency key of the provider call. */
  paymentId: string;
  amount: Prisma.Decimal;
  currency: string;
  customerEmail: string;
  /** One line on the provider's page, e.g. "NexaStore order NX-20261214-001000". */
  description: string;
  successUrl: string;
  cancelUrl: string;
};

export type StartedPayment = {
  /** The provider's payment id (a Stripe PaymentIntent), when there is one yet. */
  providerRef: string | null;
  /** The hosted checkout page the shopper is sent to, when the provider has one. */
  checkoutSessionId: string | null;
  redirectUrl: string | null;
};

export type RemotePaymentState = 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED';

export type RemotePayment = {
  state: RemotePaymentState;
  /** Still-open checkout page, so a retry can hand back the same link. */
  redirectUrl: string | null;
  failureCode: string | null;
};

export type RefundInput = {
  /** The provider payment id the refund is against. */
  providerRef: string;
  amount: Prisma.Decimal;
  currency: string;
  reason: string | null;
  /** Unique per logical refund, so a retried refund cannot return the money twice. */
  idempotencyKey: string;
};

export type RefundResult = {
  refundRef: string;
  amount: Prisma.Decimal;
};

/**
 * A verified webhook, in our words. The gateway has already checked that the
 * request really came from the provider before it returns one of these.
 */
export type ProviderEventKind = 'PAID' | 'FAILED' | 'EXPIRED' | 'REFUNDED' | 'IGNORED';

export type ProviderEvent = {
  /** The provider's event id; the database keeps it unique to drop replays. */
  id: string;
  type: string;
  kind: ProviderEventKind;
  providerRef: string | null;
  checkoutSessionId: string | null;
  /** Money moved, when the event says so. */
  amount: Prisma.Decimal | null;
  /** A short provider failure code, e.g. "card_declined". Never a message to show. */
  failureCode: string | null;
  occurredAt: Date;
};

export type PaymentGateway = {
  readonly provider: 'STRIPE';
  /** False when no keys are configured: the store then refuses card orders. */
  readonly configured: boolean;
  start(input: StartPaymentInput): Promise<StartedPayment>;
  fetch(payment: {
    providerRef: string | null;
    checkoutSessionId: string | null;
  }): Promise<RemotePayment>;
  refund(input: RefundInput): Promise<RefundResult>;
  /** Verifies the signature and translates the payload. Throws a 400 when it cannot. */
  parseWebhook(rawBody: Buffer, signature: string): ProviderEvent;
};

/**
 * What a store with no Stripe keys runs: card checkout answers 503 with a message
 * a person can act on, and cash on delivery keeps working. Nothing pretends to be
 * a payment.
 */
export function createUnconfiguredStripeGateway(): PaymentGateway {
  const unavailable = (): never => {
    throw new AppError(
      503,
      ERROR_CODES.PAYMENT_PROVIDER_UNAVAILABLE,
      'Card payments are not set up yet. Choose cash on delivery, or try again once the store has connected Stripe.',
    );
  };

  return {
    provider: 'STRIPE',
    configured: false,
    start: async () => unavailable(),
    fetch: async () => unavailable(),
    refund: async () => unavailable(),
    parseWebhook: () => unavailable(),
  };
}

/** 1299.90 EGP is 129990 piastres: providers count the smallest unit, never a decimal. */
export function toMinorUnits(amount: Prisma.Decimal): number {
  return amount.mul(100).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP).toNumber();
}

/** The other direction, for amounts a provider reports. */
export function fromMinorUnits(minor: number): Prisma.Decimal {
  return new Prisma.Decimal(minor).div(100);
}
