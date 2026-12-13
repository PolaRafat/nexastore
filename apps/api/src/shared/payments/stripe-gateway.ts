import Stripe from 'stripe';
import { Prisma } from '@prisma/client';
import { AppError } from '../errors/app-error.js';
import { ERROR_CODES } from '../errors/error-codes.js';
import {
  fromMinorUnits,
  toMinorUnits,
  type PaymentGateway,
  type ProviderEvent,
  type RefundInput,
  type RefundResult,
  type RemotePayment,
  type StartedPayment,
  type StartPaymentInput,
} from './payment-gateway.js';

/**
 * Stripe, in test mode or live, through the official SDK.
 *
 * The store uses hosted Checkout Sessions: the shopper leaves for Stripe's page,
 * pays, and comes back. That keeps card data away from this API entirely, which is
 * the main reason to prefer it over collecting a card on our own form.
 *
 * Everything here is a translation layer: our order becomes a Checkout Session,
 * Stripe's events become a ProviderEvent in our vocabulary, and Stripe's errors
 * become one AppError the error handler already knows how to send.
 */

type CheckoutSessionLike = {
  id: string;
  status?: string | null;
  payment_status?: string | null;
  payment_intent?: string | { id?: string | null } | null;
  amount_total?: number | null;
  url?: string | null;
};

type PaymentIntentLike = {
  id: string;
  status: string;
  amount?: number | null;
  last_payment_error?: { code?: string | null; message?: string | null } | null;
};

type ChargeLike = {
  id: string;
  payment_intent?: string | { id?: string | null } | null;
  amount_refunded?: number | null;
  amount?: number | null;
  refunded?: boolean | null;
};

function idOf(value: string | { id?: string | null } | null | undefined): string | null {
  if (!value) return null;
  return typeof value === 'string' ? value : (value.id ?? null);
}

function moneyOrNull(minor: number | null | undefined): Prisma.Decimal | null {
  return typeof minor === 'number' ? fromMinorUnits(minor) : null;
}

/** One sentence, no Stripe jargon, and never the key or the raw request. */
function providerFailure(action: string, error: unknown): AppError {
  const code =
    error instanceof Stripe.errors.StripeError
      ? (error.code ?? error.type)
      : error instanceof Error
        ? error.name
        : 'unknown';

  return new AppError(
    502,
    ERROR_CODES.PAYMENT_PROVIDER_ERROR,
    `The card processor could not ${action} right now. Nothing was charged; try again in a moment.`,
    { provider: 'STRIPE', code },
  );
}

export function createStripeGateway(options: {
  secretKey: string;
  webhookSecret: string;
  /** Tests pass a client with a fake transport; production builds its own. */
  client?: Stripe;
}): PaymentGateway {
  const stripe =
    options.client ??
    new Stripe(options.secretKey, {
      maxNetworkRetries: 2,
      timeout: 20_000,
      appInfo: { name: 'NexaStore', version: '0.1.0' },
    });

  const metadataOf = (input: StartPaymentInput) => ({
    orderId: input.orderId,
    orderNumber: input.orderNumber,
    paymentId: input.paymentId,
  });

  async function start(input: StartPaymentInput): Promise<StartedPayment> {
    try {
      const session = (await stripe.checkout.sessions.create(
        {
          mode: 'payment',
          customer_email: input.customerEmail,
          client_reference_id: input.orderId,
          // One line for the whole order: the receipt is ours, the Stripe page only
          // has to show the right amount and what it is for.
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: input.currency.toLowerCase(),
                unit_amount: toMinorUnits(input.amount),
                product_data: { name: input.description },
              },
            },
          ],
          metadata: metadataOf(input),
          payment_intent_data: { description: input.description, metadata: metadataOf(input) },
          success_url: input.successUrl,
          cancel_url: input.cancelUrl,
        },
        // One payment attempt is one session: a retried request returns the same
        // session instead of opening a second one the shopper could pay twice.
        { idempotencyKey: `checkout-session:${input.paymentId}` },
      )) as unknown as CheckoutSessionLike;

      return {
        providerRef: idOf(session.payment_intent),
        checkoutSessionId: session.id,
        redirectUrl: session.url ?? null,
      };
    } catch (error) {
      throw providerFailure('start this payment', error);
    }
  }

  async function fetch(payment: {
    providerRef: string | null;
    checkoutSessionId: string | null;
  }): Promise<RemotePayment> {
    try {
      if (payment.checkoutSessionId) {
        const session = (await stripe.checkout.sessions.retrieve(
          payment.checkoutSessionId,
        )) as unknown as CheckoutSessionLike;

        if (session.status === 'expired') {
          return { state: 'EXPIRED', redirectUrl: null, failureCode: null };
        }
        if (session.status === 'complete' && session.payment_status === 'paid') {
          return { state: 'PAID', redirectUrl: null, failureCode: null };
        }
        // "complete" with an unpaid session is an asynchronous method still
        // clearing; it is not a failure and not money yet.
        return { state: 'PENDING', redirectUrl: session.url ?? null, failureCode: null };
      }

      if (payment.providerRef) {
        const intent = (await stripe.paymentIntents.retrieve(
          payment.providerRef,
        )) as unknown as PaymentIntentLike;

        if (intent.status === 'succeeded') {
          return { state: 'PAID', redirectUrl: null, failureCode: null };
        }
        if (intent.status === 'canceled') {
          return { state: 'EXPIRED', redirectUrl: null, failureCode: null };
        }
        if (intent.status === 'requires_payment_method' && intent.last_payment_error) {
          return {
            state: 'FAILED',
            redirectUrl: null,
            failureCode: intent.last_payment_error.code ?? null,
          };
        }
        return { state: 'PENDING', redirectUrl: null, failureCode: null };
      }

      return { state: 'PENDING', redirectUrl: null, failureCode: null };
    } catch (error) {
      throw providerFailure('check this payment', error);
    }
  }

  async function refund(input: RefundInput): Promise<RefundResult> {
    try {
      const refund = (await stripe.refunds.create(
        {
          payment_intent: input.providerRef,
          amount: toMinorUnits(input.amount),
          reason: 'requested_by_customer',
          metadata: { note: input.reason ?? '' },
        },
        { idempotencyKey: input.idempotencyKey },
      )) as unknown as { id: string; amount: number };

      return { refundRef: refund.id, amount: fromMinorUnits(refund.amount) };
    } catch (error) {
      throw providerFailure('refund this payment', error);
    }
  }

  function parseWebhook(rawBody: Buffer, signature: string): ProviderEvent {
    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(rawBody, signature, options.webhookSecret);
    } catch {
      // A payload we cannot verify is not from Stripe, whatever it claims.
      throw new AppError(
        400,
        ERROR_CODES.WEBHOOK_SIGNATURE_INVALID,
        'This webhook could not be verified.',
      );
    }

    const object = event.data.object as unknown as Record<string, unknown>;

    // A signed event still has to carry an id and a time we can store. Anything
    // else is refused here rather than failing later inside a transaction.
    if (typeof event.id !== 'string' || event.id === '' || typeof event.type !== 'string') {
      throw new AppError(400, ERROR_CODES.WEBHOOK_SIGNATURE_INVALID, 'This webhook could not be verified.');
    }

    const base = {
      id: event.id,
      type: event.type,
      occurredAt:
        typeof event.created === 'number' && Number.isFinite(event.created)
          ? new Date(event.created * 1000)
          : new Date(),
    };

    const ignored = (): ProviderEvent => ({
      ...base,
      kind: 'IGNORED',
      providerRef: null,
      checkoutSessionId: null,
      amount: null,
      failureCode: null,
    });

    switch (event.type) {
      case 'checkout.session.completed': {
        const session = object as unknown as CheckoutSessionLike;
        if (session.payment_status !== 'paid') return ignored();
        return {
          ...base,
          kind: 'PAID',
          providerRef: idOf(session.payment_intent),
          checkoutSessionId: session.id,
          amount: moneyOrNull(session.amount_total),
          failureCode: null,
        };
      }

      case 'checkout.session.async_payment_succeeded': {
        const session = object as unknown as CheckoutSessionLike;
        return {
          ...base,
          kind: 'PAID',
          providerRef: idOf(session.payment_intent),
          checkoutSessionId: session.id,
          amount: moneyOrNull(session.amount_total),
          failureCode: null,
        };
      }

      case 'checkout.session.async_payment_failed': {
        const session = object as unknown as CheckoutSessionLike;
        return {
          ...base,
          kind: 'FAILED',
          providerRef: idOf(session.payment_intent),
          checkoutSessionId: session.id,
          amount: null,
          failureCode: 'async_payment_failed',
        };
      }

      case 'checkout.session.expired': {
        const session = object as unknown as CheckoutSessionLike;
        return {
          ...base,
          kind: 'EXPIRED',
          providerRef: idOf(session.payment_intent),
          checkoutSessionId: session.id,
          amount: null,
          failureCode: null,
        };
      }

      case 'payment_intent.succeeded': {
        const intent = object as unknown as PaymentIntentLike;
        return {
          ...base,
          kind: 'PAID',
          providerRef: intent.id,
          checkoutSessionId: null,
          amount: moneyOrNull(intent.amount),
          failureCode: null,
        };
      }

      case 'payment_intent.payment_failed': {
        const intent = object as unknown as PaymentIntentLike;
        return {
          ...base,
          kind: 'FAILED',
          providerRef: intent.id,
          checkoutSessionId: null,
          amount: null,
          failureCode: intent.last_payment_error?.code ?? 'payment_failed',
        };
      }

      case 'charge.refunded': {
        const charge = object as unknown as ChargeLike;
        // A partial refund leaves the order paid; only a full one is a refunded order.
        if (!charge.refunded) return ignored();
        return {
          ...base,
          kind: 'REFUNDED',
          providerRef: idOf(charge.payment_intent),
          checkoutSessionId: null,
          amount: moneyOrNull(charge.amount_refunded ?? charge.amount),
          failureCode: null,
        };
      }

      default:
        return ignored();
    }
  }

  return {
    provider: 'STRIPE',
    configured: true,
    start,
    fetch,
    refund,
    parseWebhook,
  };
}
