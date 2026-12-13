import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type request from 'supertest';
import { Prisma } from '@prisma/client';
import { AppError } from '../../src/shared/errors/app-error.js';
import { ERROR_CODES } from '../../src/shared/errors/error-codes.js';
import type {
  PaymentGateway,
  ProviderEvent,
  RefundInput,
  RemotePayment,
  RemotePaymentState,
  StartPaymentInput,
} from '../../src/shared/payments/payment-gateway.js';
import { prisma } from './db.js';

type Api = ReturnType<typeof import('./app.js').createTestApp>['api'];

export const TEST_WEBHOOK_SECRET = 'whsec_test_only_secret_for_the_suite';

/**
 * A gateway that behaves like a card processor without being one: it hands out
 * fake session ids, remembers what it was asked, and lets a test decide what the
 * provider will report next. Everything above it is the real checkout, the real
 * database and the real webhook route.
 */
export type FakeStripeGateway = PaymentGateway & {
  starts: StartPaymentInput[];
  refunds: RefundInput[];
  fetches: Array<{ providerRef: string | null; checkoutSessionId: string | null }>;
  /** What the provider will report for the next fetch. */
  remote: RemotePayment;
  /** Make the next start() fail the way a provider outage does. */
  failNextStart: boolean;
  setRemote(state: RemotePaymentState, extra?: Partial<RemotePayment>): void;
};

export function createFakeStripeGateway(webhookSecret = TEST_WEBHOOK_SECRET): FakeStripeGateway {
  let counter = 0;

  const gateway: FakeStripeGateway = {
    provider: 'STRIPE',
    configured: true,
    starts: [],
    refunds: [],
    fetches: [],
    remote: { state: 'PENDING', redirectUrl: 'https://checkout.stripe.test/session', failureCode: null },
    failNextStart: false,

    setRemote(state, extra = {}) {
      gateway.remote = {
        state,
        redirectUrl: state === 'PENDING' ? 'https://checkout.stripe.test/session' : null,
        failureCode: state === 'FAILED' ? 'card_declined' : null,
        ...extra,
      };
    },

    async start(input) {
      if (gateway.failNextStart) {
        gateway.failNextStart = false;
        throw new AppError(
          502,
          ERROR_CODES.PAYMENT_PROVIDER_ERROR,
          'The card processor could not start this payment right now.',
        );
      }

      gateway.starts.push(input);
      counter += 1;
      return {
        providerRef: `pi_fake_${counter}`,
        checkoutSessionId: `cs_fake_${counter}`,
        redirectUrl: `https://checkout.stripe.test/cs_fake_${counter}`,
      };
    },

    async fetch(payment) {
      gateway.fetches.push(payment);
      return gateway.remote;
    },

    async refund(input) {
      gateway.refunds.push(input);
      counter += 1;
      return { refundRef: `re_fake_${counter}`, amount: input.amount };
    },

    parseWebhook(rawBody, signature) {
      const payload = rawBody.toString('utf8');
      const expected = signWebhook(payload, webhookSecret);

      // Constant-time, like a real verifier, and a missing or wrong signature is a
      // 400 rather than a quietly applied event.
      const given = Buffer.from(signature);
      const wanted = Buffer.from(expected);
      if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
        throw new AppError(400, ERROR_CODES.WEBHOOK_SIGNATURE_INVALID, 'This webhook could not be verified.');
      }

      const body = JSON.parse(payload) as {
        id: string;
        type: string;
        kind: ProviderEvent['kind'];
        providerRef?: string | null;
        checkoutSessionId?: string | null;
        amount?: string | number | null;
        failureCode?: string | null;
        occurredAt?: string;
      };

      return {
        id: body.id,
        type: body.type,
        kind: body.kind,
        providerRef: body.providerRef ?? null,
        checkoutSessionId: body.checkoutSessionId ?? null,
        amount: body.amount === undefined || body.amount === null ? null : new Prisma.Decimal(body.amount),
        failureCode: body.failureCode ?? null,
        occurredAt: body.occurredAt ? new Date(body.occurredAt) : new Date(),
      };
    },
  };

  return gateway;
}

/** t=<seconds>,v1=<hmac_sha256(secret, "t.payload")>, the shape Stripe signs with. */
export function signWebhook(payload: string, secret = TEST_WEBHOOK_SECRET): string {
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
  return `t=${timestamp},v1=${signature}`;
}

/** Posts a webhook event exactly as the route receives it: raw bytes plus a signature. */
export function postWebhook(api: Api, event: Record<string, unknown>, options: { signature?: string } = {}) {
  const payload = JSON.stringify(event);
  return api
    .post('/api/v1/payments/stripe/webhook')
    .set('content-type', 'application/json')
    .set('stripe-signature', options.signature ?? signWebhook(payload))
    .send(payload);
}

export function addToCart(api: Api, token: string, variantId: string, quantity = 1) {
  return api
    .post('/api/v1/cart/items')
    .set('Authorization', `Bearer ${token}`)
    .send({ variantId, quantity });
}

export function checkout(
  api: Api,
  token: string,
  body: Record<string, unknown>,
  idempotencyKey: string = randomUUID(),
): request.Test {
  return api
    .post('/api/v1/orders')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', idempotencyKey)
    .send(body);
}

export type AddressPayload = {
  recipient: string;
  phone: string;
  region: string;
  city: string;
  line1: string;
};

export function addressPayload(overrides: Partial<AddressPayload> = {}): AddressPayload {
  return {
    recipient: 'عميل تجريبي',
    phone: '+201000000000',
    region: 'القاهرة',
    city: 'القاهرة',
    line1: '١٢ شارع المثال',
    ...overrides,
  };
}

export async function variantStock(variantId: string) {
  const variant = await prisma.productVariant.findUniqueOrThrow({
    where: { id: variantId },
    select: { stockOnHand: true, stockReserved: true },
  });
  return { onHand: variant.stockOnHand, reserved: variant.stockReserved };
}

export async function movementsFor(orderId: string) {
  return prisma.inventoryTransaction.findMany({
    where: { orderItem: { orderId } },
    orderBy: { createdAt: 'asc' },
    select: { kind: true, onHandDelta: true, reservedDelta: true, operationKey: true },
  });
}

export function orderOf(response: request.Response) {
  return response.body.order as Record<string, any>;
}
