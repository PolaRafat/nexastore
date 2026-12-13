import { describe, expect, it } from 'vitest';
import Stripe from 'stripe';
import { Prisma } from '@prisma/client';
import { createStripeGateway } from '../../src/shared/payments/stripe-gateway.js';
import { AppError } from '../../src/shared/errors/app-error.js';
import { toMinorUnits, fromMinorUnits } from '../../src/shared/payments/payment-gateway.js';

/**
 * The Stripe adapter, exercised without a Stripe account.
 *
 * The SDK is real; only its transport is replaced, so these tests check the
 * request this API would actually send (amount in piastres, idempotency key,
 * metadata) and how it reads Stripe's answer. What they cannot prove is that
 * Stripe accepts it, which needs test keys.
 */

type Recorded = {
  method: string;
  path: string;
  headers: Record<string, string>;
  body: URLSearchParams;
};

function fakeHttp(handler: (request: Recorded) => { status: number; body: unknown }) {
  const requests: Recorded[] = [];

  const client = {
    getClientName: () => 'fake',
    makeRequest: async (
      _host: string,
      _port: string,
      path: string,
      method: string,
      headers: Record<string, string>,
      requestData: string,
    ) => {
      const request: Recorded = {
        method,
        path,
        headers,
        body: new URLSearchParams(requestData ?? ''),
      };
      requests.push(request);

      const response = handler(request);
      return {
        getStatusCode: () => response.status,
        getHeaders: () => ({ 'request-id': 'req_fake' }),
        getRawResponse: () => response.body,
        toStream: () => {
          throw new Error('streaming is not used in these tests');
        },
        toJSON: async () => response.body,
      };
    },
  };

  return { requests, client };
}

const WEBHOOK_SECRET = 'whsec_unit_test_secret';

function gatewayWith(handler: (request: Recorded) => { status: number; body: unknown }) {
  const { requests, client } = fakeHttp(handler);
  const stripe = new Stripe('sk_test_unit', {
    httpClient: client as unknown as Stripe.HttpClient,
    maxNetworkRetries: 0,
  });

  return {
    requests,
    stripe,
    gateway: createStripeGateway({
      secretKey: 'sk_test_unit',
      webhookSecret: WEBHOOK_SECRET,
      client: stripe,
    }),
  };
}

const startInput = {
  orderId: 'b0f4c0de-0000-4000-8000-000000000001',
  orderNumber: 'NX-20261214-001000',
  paymentId: 'b0f4c0de-0000-4000-8000-000000000002',
  amount: new Prisma.Decimal('1299.90'),
  currency: 'EGP',
  customerEmail: 'pola@example.com',
  description: 'NexaStore order NX-20261214-001000',
  successUrl: 'http://localhost:5173/orders/1?payment=success',
  cancelUrl: 'http://localhost:5173/orders/1?payment=cancelled',
};

describe('money in the smallest unit', () => {
  it('turns 1299.90 EGP into 129990 piastres and back', () => {
    expect(toMinorUnits(new Prisma.Decimal('1299.90'))).toBe(129990);
    expect(toMinorUnits(new Prisma.Decimal('0.05'))).toBe(5);
    expect(fromMinorUnits(129990).toFixed(2)).toBe('1299.90');
  });
});

describe('createStripeGateway.start', () => {
  it('opens a Checkout Session with the amount in piastres and our order in metadata', async () => {
    const { gateway, requests } = gatewayWith(() => ({
      status: 200,
      body: {
        id: 'cs_test_123',
        object: 'checkout.session',
        url: 'https://checkout.stripe.com/c/pay/cs_test_123',
        payment_intent: 'pi_test_123',
      },
    }));

    const started = await gateway.start(startInput);

    expect(started).toEqual({
      providerRef: 'pi_test_123',
      checkoutSessionId: 'cs_test_123',
      redirectUrl: 'https://checkout.stripe.com/c/pay/cs_test_123',
    });

    expect(requests).toHaveLength(1);
    const [request] = requests;
    expect(request?.method).toBe('POST');
    expect(request?.path).toBe('/v1/checkout/sessions');
    expect(request?.body.get('mode')).toBe('payment');
    expect(request?.body.get('line_items[0][price_data][unit_amount]')).toBe('129990');
    expect(request?.body.get('line_items[0][price_data][currency]')).toBe('egp');
    expect(request?.body.get('line_items[0][quantity]')).toBe('1');
    expect(request?.body.get('metadata[orderId]')).toBe(startInput.orderId);
    expect(request?.body.get('metadata[paymentId]')).toBe(startInput.paymentId);
    expect(request?.body.get('payment_intent_data[metadata][orderNumber]')).toBe(startInput.orderNumber);
    expect(request?.body.get('success_url')).toBe(startInput.successUrl);
    expect(request?.body.get('cancel_url')).toBe(startInput.cancelUrl);
    // One attempt is one session, so a retried request cannot open a second page.
    expect(request?.headers['Idempotency-Key']).toBe(`checkout-session:${startInput.paymentId}`);
  });

  it('turns a provider error into one 502 with no Stripe detail in the message', async () => {
    const { gateway } = gatewayWith(() => ({
      status: 500,
      body: { error: { type: 'api_error', message: 'Stripe is down, and this text must not reach a shopper.' } },
    }));

    await expect(gateway.start(startInput)).rejects.toMatchObject({
      status: 502,
      code: 'PAYMENT_PROVIDER_ERROR',
    });

    await gateway.start(startInput).catch((error: AppError) => {
      expect(error.message).not.toContain('Stripe is down');
      expect(error.details).toMatchObject({ provider: 'STRIPE' });
    });
  });
});

describe('createStripeGateway.fetch', () => {
  function sessionGateway(session: Record<string, unknown>) {
    return gatewayWith(() => ({ status: 200, body: { object: 'checkout.session', ...session } }));
  }

  it('reads a paid session as PAID', async () => {
    const { gateway, requests } = sessionGateway({ id: 'cs_test_1', status: 'complete', payment_status: 'paid' });

    const remote = await gateway.fetch({ providerRef: null, checkoutSessionId: 'cs_test_1' });

    expect(remote.state).toBe('PAID');
    expect(requests[0]?.path).toBe('/v1/checkout/sessions/cs_test_1');
    expect(requests[0]?.method).toBe('GET');
  });

  it('reads an expired session as EXPIRED', async () => {
    const { gateway } = sessionGateway({ id: 'cs_test_1', status: 'expired', payment_status: 'unpaid' });
    expect((await gateway.fetch({ providerRef: null, checkoutSessionId: 'cs_test_1' })).state).toBe('EXPIRED');
  });

  it('keeps an open session pending and hands its url back', async () => {
    const { gateway } = sessionGateway({
      id: 'cs_test_1',
      status: 'open',
      payment_status: 'unpaid',
      url: 'https://checkout.stripe.com/c/pay/cs_test_1',
    });

    const remote = await gateway.fetch({ providerRef: null, checkoutSessionId: 'cs_test_1' });

    expect(remote).toMatchObject({ state: 'PENDING', redirectUrl: 'https://checkout.stripe.com/c/pay/cs_test_1' });
  });

  it('reads a failed PaymentIntent, with its decline code', async () => {
    const { gateway } = gatewayWith(() => ({
      status: 200,
      body: {
        id: 'pi_test_1',
        object: 'payment_intent',
        status: 'requires_payment_method',
        last_payment_error: { code: 'card_declined' },
      },
    }));

    const remote = await gateway.fetch({ providerRef: 'pi_test_1', checkoutSessionId: null });

    expect(remote).toMatchObject({ state: 'FAILED', failureCode: 'card_declined' });
  });
});

describe('createStripeGateway.refund', () => {
  it('refunds against the payment intent, with the idempotency key it was given', async () => {
    const { gateway, requests } = gatewayWith(() => ({
      status: 200,
      body: { id: 're_test_1', object: 'refund', amount: 50000, status: 'succeeded' },
    }));

    const result = await gateway.refund({
      providerRef: 'pi_test_1',
      amount: new Prisma.Decimal('500.00'),
      currency: 'EGP',
      reason: 'Customer changed their mind',
      idempotencyKey: 'refund:payment-1:500.00',
    });

    expect(result.refundRef).toBe('re_test_1');
    expect(result.amount.toFixed(2)).toBe('500.00');
    expect(requests[0]?.path).toBe('/v1/refunds');
    expect(requests[0]?.body.get('payment_intent')).toBe('pi_test_1');
    expect(requests[0]?.body.get('amount')).toBe('50000');
    expect(requests[0]?.headers['Idempotency-Key']).toBe('refund:payment-1:500.00');
  });
});

describe('createStripeGateway.parseWebhook', () => {
  function signed(payload: unknown, secret = WEBHOOK_SECRET) {
    const body = JSON.stringify(payload);
    return {
      body: Buffer.from(body),
      header: (new Stripe('sk_test_unit').webhooks as unknown as {
        generateTestHeaderString: (options: { payload: string; secret: string }) => string;
      }).generateTestHeaderString({ payload: body, secret }),
    };
  }

  function parse(payload: unknown, secret?: string) {
    const { gateway } = gatewayWith(() => ({ status: 200, body: {} }));
    const { body, header } = signed(payload, secret);
    return gateway.parseWebhook(body, header);
  }

  it('verifies the signature and reads a paid checkout session', () => {
    const event = parse({
      id: 'evt_1',
      object: 'event',
      type: 'checkout.session.completed',
      created: 1_766_000_000,
      data: {
        object: {
          id: 'cs_test_1',
          object: 'checkout.session',
          payment_status: 'paid',
          payment_intent: 'pi_test_1',
          amount_total: 129990,
        },
      },
    });

    expect(event).toMatchObject({
      id: 'evt_1',
      kind: 'PAID',
      providerRef: 'pi_test_1',
      checkoutSessionId: 'cs_test_1',
    });
    expect(event.amount?.toFixed(2)).toBe('1299.90');
    expect(event.occurredAt.toISOString()).toBe(new Date(1_766_000_000_000).toISOString());
  });

  it('reads a failed payment intent with its decline code', () => {
    const event = parse({
      id: 'evt_2',
      object: 'event',
      type: 'payment_intent.payment_failed',
      created: 1_766_000_100,
      data: {
        object: { id: 'pi_test_2', object: 'payment_intent', last_payment_error: { code: 'card_declined' } },
      },
    });

    expect(event).toMatchObject({ kind: 'FAILED', providerRef: 'pi_test_2', failureCode: 'card_declined' });
  });

  it('reads an expired session as EXPIRED and an unrelated event as IGNORED', () => {
    const expired = parse({
      id: 'evt_3',
      object: 'event',
      type: 'checkout.session.expired',
      created: 1_766_000_200,
      data: { object: { id: 'cs_test_3', object: 'checkout.session', payment_intent: 'pi_test_3' } },
    });
    expect(expired.kind).toBe('EXPIRED');

    const other = parse({
      id: 'evt_4',
      object: 'event',
      type: 'customer.created',
      created: 1_766_000_300,
      data: { object: { id: 'cus_1', object: 'customer' } },
    });
    expect(other.kind).toBe('IGNORED');
  });

  it('treats a partial refund as nothing to apply, and a full one as REFUNDED', () => {
    const partial = parse({
      id: 'evt_5',
      object: 'event',
      type: 'charge.refunded',
      created: 1_766_000_400,
      data: {
        object: { id: 'ch_1', object: 'charge', payment_intent: 'pi_5', refunded: false, amount_refunded: 100 },
      },
    });
    expect(partial.kind).toBe('IGNORED');

    const full = parse({
      id: 'evt_6',
      object: 'event',
      type: 'charge.refunded',
      created: 1_766_000_500,
      data: {
        object: { id: 'ch_2', object: 'charge', payment_intent: 'pi_6', refunded: true, amount_refunded: 50000 },
      },
    });
    expect(full.kind).toBe('REFUNDED');
    expect(full.amount?.toFixed(2)).toBe('500.00');
  });

  it('still stores an event that carries no created time', () => {
    const event = parse({
      id: 'evt_no_time',
      object: 'event',
      type: 'payment_intent.succeeded',
      data: { object: { id: 'pi_no_time', object: 'payment_intent', amount: 1000 } },
    });

    expect(event.kind).toBe('PAID');
    expect(event.occurredAt).toBeInstanceOf(Date);
    expect(Number.isNaN(event.occurredAt.getTime())).toBe(false);
  });

  it('refuses a signed payload that is not an event at all', () => {
    expect(() => parse({ type: 'payment_intent.succeeded', data: { object: {} } })).toThrowError(AppError);
  });

  it('refuses a payload signed with another secret, and one that was altered', () => {
    const { gateway } = gatewayWith(() => ({ status: 200, body: {} }));
    const { body, header } = signed({ id: 'evt_7', type: 'checkout.session.completed' }, 'whsec_other');

    expect(() => gateway.parseWebhook(body, header)).toThrowError(AppError);

    const good = signed({ id: 'evt_8', type: 'checkout.session.completed' });
    const tampered = Buffer.from(
      JSON.stringify({ id: 'evt_8', type: 'checkout.session.completed', data: { object: {} } }),
    );
    expect(() => gateway.parseWebhook(tampered, good.header)).toThrowError(AppError);

    try {
      gateway.parseWebhook(body, header);
    } catch (error) {
      expect(error).toMatchObject({ status: 400, code: 'WEBHOOK_SIGNATURE_INVALID' });
    }
  });
});
