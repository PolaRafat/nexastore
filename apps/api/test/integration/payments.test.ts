import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma, resetDatabase } from '../helpers/db.js';
import { createTestApp } from '../helpers/app.js';
import {
  createBrand,
  createCategory,
  createProductOrThrow,
  productPayload,
  signInAsAdmin,
  type Brand,
  type Category,
} from '../helpers/catalog.js';
import { signInAsNewCustomer } from '../helpers/storefront.js';
import {
  addToCart,
  addressPayload,
  checkout,
  createFakeStripeGateway,
  movementsFor,
  orderOf,
  postWebhook,
  signWebhook,
  variantStock,
  type FakeStripeGateway,
} from '../helpers/orders.js';

const gateway: FakeStripeGateway = createFakeStripeGateway();
const app = createTestApp({}, { gateways: { stripe: gateway } });

let adminToken = '';
let clothing: Category;
let oryx: Brand;
let red = '';

async function createCatalog() {
  const product = await createProductOrThrow(
    app.api,
    adminToken,
    productPayload(clothing.id, oryx.id, {
      name: 'هودي واسع بقبعة',
      options: [{ name: 'اللون', values: ['أحمر', 'أزرق'] }],
      variants: [
        { sku: `PAY-RED-${process.pid}`, price: 500, stockOnHand: 10, optionValues: { اللون: 'أحمر' } },
        { sku: `PAY-BLUE-${process.pid}`, price: 550, stockOnHand: 3, optionValues: { اللون: 'أزرق' } },
      ],
    }),
  );
  red = product.variants[0].id;
}

beforeEach(async () => {
  await resetDatabase();
  gateway.starts = [];
  gateway.refunds = [];
  gateway.fetches = [];
  gateway.failNextStart = false;
  gateway.setRemote('PENDING');

  adminToken = await signInAsAdmin(app.api);
  clothing = await createCategory(app.api, adminToken, { name: 'ملابس', slug: 'clothing' });
  oryx = await createBrand(app.api, adminToken, { name: 'أوريكس', slug: 'oryx' });
  await createCatalog();
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function cardOrder(): Promise<{ token: string; order: Record<string, any>; paymentId: string }> {
  const customer = await signInAsNewCustomer(app.api);
  await addToCart(app.api, customer.token, red, 1);
  const response = await checkout(app.api, customer.token, {
    paymentMethod: 'STRIPE',
    address: addressPayload(),
  });
  expect(response.status).toBe(201);

  const order = orderOf(response);
  const payment = await prisma.payment.findFirstOrThrow({ where: { orderId: order.id } });
  return { token: customer.token, order, paymentId: payment.id };
}

describe('paying by card', () => {
  it('places a pending order and sends the shopper to the provider with the right amount', async () => {
    const { order, paymentId } = await cardOrder();

    expect(order).toMatchObject({ status: 'PENDING', paymentMethod: 'STRIPE', paymentState: 'PENDING' });
    expect(order.redirectUrl).toMatch(/^https:\/\/checkout\.stripe\.test\//);
    expect(order.payment).toMatchObject({ provider: 'STRIPE', state: 'PENDING', attempt: 1, amount: '500.00' });

    expect(gateway.starts).toHaveLength(1);
    expect(gateway.starts[0]).toMatchObject({
      orderId: order.id,
      orderNumber: order.number,
      paymentId,
      currency: 'EGP',
    });
    expect(gateway.starts[0]?.amount.toFixed(2)).toBe('500.00');
    expect(gateway.starts[0]?.successUrl).toContain(`/orders/${order.id}`);

    const stored = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
    expect(stored.providerRef).toBe('pi_fake_1');
    expect(stored.checkoutSessionId).toBe('cs_fake_1');

    // The stock is held while the shopper pays, and released if they never do.
    expect(await variantStock(red)).toEqual({ onHand: 10, reserved: 1 });
    const dbOrder = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(dbOrder.holdUntil).not.toBeNull();
    expect(dbOrder.holdUntil!.getTime()).toBeGreaterThan(Date.now() + 25 * 60_000);
  });

  it('confirms the order when the provider says the payment succeeded', async () => {
    const { order, paymentId, token } = await cardOrder();
    const payment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });

    const response = await postWebhook(app.api, {
      id: 'evt_paid_1',
      type: 'checkout.session.completed',
      kind: 'PAID',
      providerRef: payment.providerRef,
      checkoutSessionId: payment.checkoutSessionId,
      amount: '500.00',
    });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ received: true, duplicate: false, applied: 'APPLIED', paymentState: 'PAID' });

    const reread = await app.api
      .get(`/api/v1/orders/${order.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(reread.body.order).toMatchObject({ status: 'CONFIRMED', paymentState: 'PAID' });
    expect(reread.body.order.timeline.map((entry: { status: string }) => entry.status)).toEqual([
      'PENDING',
      'CONFIRMED',
    ]);

    const updated = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(updated.status).toBe('CONFIRMED');
    expect(updated.holdUntil).toBeNull();

    const paid = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
    expect(paid.state).toBe('PAID');
    expect(paid.settledAt).not.toBeNull();

    const events = await prisma.orderStatusEvent.findMany({
      where: { orderId: order.id },
      orderBy: { createdAt: 'asc' },
      select: { toStatus: true, reason: true },
    });
    expect(events.map((event) => event.toStatus)).toEqual(['PENDING', 'CONFIRMED']);

    const stored = await prisma.paymentEvent.findUniqueOrThrow({ where: { providerEventId: 'evt_paid_1' } });
    expect(stored).toMatchObject({ processingState: 'APPLIED', paymentId });
  });

  it('uses the coupon hold once the payment lands', async () => {
    await prisma.coupon.create({
      data: {
        code: 'TENOFF',
        kind: 'PERCENT',
        percentBps: 1000,
        minSubtotal: 0,
        startsAt: new Date('2020-01-01T00:00:00.000Z'),
        isActive: true,
      },
    });

    const customer = await signInAsNewCustomer(app.api);
    await addToCart(app.api, customer.token, red, 1);
    await app.api
      .put('/api/v1/cart/coupon')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ code: 'TENOFF' })
      .expect(200);

    const response = await checkout(app.api, customer.token, {
      paymentMethod: 'STRIPE',
      address: addressPayload(),
    });
    const order = orderOf(response);
    const payment = await prisma.payment.findFirstOrThrow({ where: { orderId: order.id } });

    expect(await prisma.couponRedemption.findFirstOrThrow({ where: { orderId: order.id } })).toMatchObject({
      state: 'HELD',
    });

    await postWebhook(app.api, {
      id: 'evt_paid_coupon',
      type: 'checkout.session.completed',
      kind: 'PAID',
      providerRef: payment.providerRef,
      checkoutSessionId: payment.checkoutSessionId,
    }).expect(200);

    expect(await prisma.couponRedemption.findFirstOrThrow({ where: { orderId: order.id } })).toMatchObject({
      state: 'USED',
    });
  });

  it('applies the same event only once', async () => {
    const { order, paymentId } = await cardOrder();
    const payment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
    const event = {
      id: 'evt_paid_twice',
      type: 'payment_intent.succeeded',
      kind: 'PAID',
      providerRef: payment.providerRef,
      amount: '500.00',
    };

    const first = await postWebhook(app.api, event);
    const second = await postWebhook(app.api, event);

    expect(first.body).toMatchObject({ duplicate: false, applied: 'APPLIED' });
    expect(second.body).toMatchObject({ duplicate: true });
    expect(await prisma.paymentEvent.count({ where: { providerEventId: 'evt_paid_twice' } })).toBe(1);

    const events = await prisma.orderStatusEvent.count({ where: { orderId: order.id } });
    expect(events).toBe(2);
  });

  it('refuses a webhook whose signature does not match, and changes nothing', async () => {
    const { paymentId } = await cardOrder();
    const payment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });

    const body = JSON.stringify({
      id: 'evt_forged',
      type: 'checkout.session.completed',
      kind: 'PAID',
      providerRef: payment.providerRef,
    });

    const response = await app.api
      .post('/api/v1/payments/stripe/webhook')
      .set('content-type', 'application/json')
      .set('stripe-signature', signWebhook(body, 'whsec_attacker'))
      .send(body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('WEBHOOK_SIGNATURE_INVALID');
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).state).toBe('PENDING');
    expect(await prisma.paymentEvent.count()).toBe(0);
  });

  it('answers 200 and records an event that belongs to no payment of ours', async () => {
    const response = await postWebhook(app.api, {
      id: 'evt_unknown',
      type: 'payment_intent.succeeded',
      kind: 'PAID',
      providerRef: 'pi_not_ours',
    });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ received: true, applied: 'IGNORED' });
    expect(await prisma.paymentEvent.findUniqueOrThrow({ where: { providerEventId: 'evt_unknown' } })).toMatchObject({
      processingState: 'IGNORED',
    });
  });

  it('keeps the order pending when the card is declined, and lets the shopper try again', async () => {
    const { order, paymentId, token } = await cardOrder();
    const first = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });

    await postWebhook(app.api, {
      id: 'evt_declined',
      type: 'payment_intent.payment_failed',
      kind: 'FAILED',
      providerRef: first.providerRef,
      failureCode: 'card_declined',
    }).expect(200);

    const declined = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
    expect(declined).toMatchObject({ state: 'FAILED', failureCode: 'card_declined' });
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('PENDING');

    const retry = await app.api
      .post(`/api/v1/orders/${order.id}/payment`)
      .set('Authorization', `Bearer ${token}`);

    expect(retry.status).toBe(200);
    expect(retry.body.redirectUrl).toMatch(/^https:\/\/checkout\.stripe\.test\//);
    expect(retry.body.order.paymentAttempts).toHaveLength(2);
    expect(retry.body.order.paymentState).toBe('PENDING');
    expect(retry.body.order.status).toBe('PENDING');
    expect(gateway.starts).toHaveLength(2);
    expect(await prisma.order.count()).toBe(1);
  });

  it('hands back the same checkout page when a payment is still open', async () => {
    const { order, token } = await cardOrder();
    gateway.setRemote('PENDING', { redirectUrl: 'https://checkout.stripe.test/still-open' });

    const retry = await app.api
      .post(`/api/v1/orders/${order.id}/payment`)
      .set('Authorization', `Bearer ${token}`);

    expect(retry.status).toBe(200);
    expect(retry.body.redirectUrl).toBe('https://checkout.stripe.test/still-open');
    expect(retry.body.order.paymentAttempts).toHaveLength(1);
    expect(gateway.starts).toHaveLength(1);
  });

  it('closes a dead attempt before opening a new one', async () => {
    const { order, paymentId, token } = await cardOrder();
    gateway.setRemote('EXPIRED');

    const retry = await app.api
      .post(`/api/v1/orders/${order.id}/payment`)
      .set('Authorization', `Bearer ${token}`);

    expect(retry.status).toBe(200);
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).state).toBe('CANCELLED');
    expect(gateway.starts).toHaveLength(2);
  });

  it('confirms the order when the shopper checks a payment the webhook has not reported', async () => {
    const { order, paymentId, token } = await cardOrder();
    gateway.setRemote('PAID');

    const response = await app.api
      .post(`/api/v1/orders/${order.id}/payment/sync`)
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.order.status).toBe('CONFIRMED');
    expect(response.body.order.paymentState).toBe('PAID');
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).state).toBe('PAID');
  });

  it('cancels an order whose payment window closed, and puts the stock back', async () => {
    const { order, paymentId } = await cardOrder();
    await prisma.order.update({
      where: { id: order.id },
      data: { holdUntil: new Date(Date.now() - 60_000) },
    });

    const sweep = await app.api
      .post('/api/v1/admin/orders/expire-holds')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(sweep.status).toBe(200);
    expect(sweep.body).toMatchObject({ checked: 1, cancelled: 1 });

    const cancelled = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(cancelled.status).toBe('CANCELLED');
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).state).toBe('CANCELLED');
    expect(await variantStock(red)).toEqual({ onHand: 10, reserved: 0 });
    expect((await movementsFor(order.id)).map((move) => move.kind)).toEqual(['RESERVE', 'RELEASE']);
  });

  it('saves the order and says so when the provider cannot start a payment', async () => {
    const customer = await signInAsNewCustomer(app.api);
    await addToCart(app.api, customer.token, red, 1);
    gateway.failNextStart = true;

    const response = await checkout(app.api, customer.token, {
      paymentMethod: 'STRIPE',
      address: addressPayload(),
    });

    expect(response.status).toBe(502);
    expect(response.body.error.code).toBe('PAYMENT_PROVIDER_ERROR');
    const orderId = response.body.error.details.orderId as string;

    const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { payments: true } });
    expect(order.status).toBe('PENDING');
    expect(order.payments[0]).toMatchObject({ state: 'FAILED', failureCode: 'provider_unavailable' });
    expect(await variantStock(red)).toEqual({ onHand: 10, reserved: 1 });

    // The order it saved is payable once the provider is back.
    const retry = await app.api
      .post(`/api/v1/orders/${orderId}/payment`)
      .set('Authorization', `Bearer ${customer.token}`);
    expect(retry.status).toBe(200);
    expect(retry.body.redirectUrl).toMatch(/^https:\/\/checkout\.stripe\.test\//);
  });

  it('confirms a zero-total order without asking the provider for money', async () => {
    await prisma.coupon.create({
      data: {
        code: 'FREE500',
        kind: 'FIXED',
        fixedAmount: 500,
        minSubtotal: 0,
        startsAt: new Date('2020-01-01T00:00:00.000Z'),
        isActive: true,
      },
    });

    const customer = await signInAsNewCustomer(app.api);
    await addToCart(app.api, customer.token, red, 1);

    const response = await checkout(app.api, customer.token, {
      paymentMethod: 'STRIPE',
      address: addressPayload(),
      couponCode: 'FREE500',
    });

    expect(response.status).toBe(201);
    expect(orderOf(response)).toMatchObject({ status: 'CONFIRMED', paymentState: 'PAID' });
    expect(orderOf(response).totals.total).toBe('0.00');
    expect(gateway.starts).toHaveLength(0);
  });
});
