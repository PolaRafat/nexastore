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
  orderOf,
  variantStock,
  type FakeStripeGateway,
} from '../helpers/orders.js';

const gateway: FakeStripeGateway = createFakeStripeGateway();
const app = createTestApp({}, { gateways: { stripe: gateway } });

let adminToken = '';
let clothing: Category;
let oryx: Brand;
let productId = '';
let red = '';

beforeEach(async () => {
  await resetDatabase();
  gateway.starts = [];
  gateway.refunds = [];
  gateway.setRemote('PENDING');

  adminToken = await signInAsAdmin(app.api);
  clothing = await createCategory(app.api, adminToken, { name: 'ملابس', slug: 'clothing' });
  oryx = await createBrand(app.api, adminToken, { name: 'أوريكس', slug: 'oryx' });

  const product = await createProductOrThrow(
    app.api,
    adminToken,
    productPayload(clothing.id, oryx.id, {
      name: 'تيشيرت قطن أساسي',
      options: [{ name: 'اللون', values: ['أحمر', 'أزرق'] }],
      variants: [
        { sku: `ADM-RED-${process.pid}`, price: 500, stockOnHand: 10, optionValues: { اللون: 'أحمر' } },
        { sku: `ADM-BLUE-${process.pid}`, price: 550, stockOnHand: 3, optionValues: { اللون: 'أزرق' } },
      ],
    }),
  );
  productId = product.id;
  red = product.variants[0].id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

function setStatus(orderId: string, body: Record<string, unknown>, token = adminToken) {
  return app.api
    .post(`/api/v1/admin/orders/${orderId}/status`)
    .set('Authorization', `Bearer ${token}`)
    .send(body);
}

/**
 * A cash order, confirmed by the shop the way a real one is: it is created
 * PENDING, and every test that moves it along starts from the confirmation.
 */
async function codOrder(quantity = 1, options: { confirm?: boolean } = {}) {
  const customer = await signInAsNewCustomer(app.api);
  await addToCart(app.api, customer.token, red, quantity);
  const response = await checkout(app.api, customer.token, {
    paymentMethod: 'COD',
    address: addressPayload(),
  });
  expect(response.status).toBe(201);
  const order = orderOf(response);
  expect(order.status).toBe('PENDING');

  if (options.confirm === false) return { order, token: customer.token };

  const confirmed = await setStatus(order.id, { status: 'CONFIRMED', reason: 'أكدنا الطلب' });
  expect(confirmed.status).toBe(200);
  return { order: orderOf(confirmed), token: customer.token };
}

async function paidCardOrder() {
  const customer = await signInAsNewCustomer(app.api);
  await addToCart(app.api, customer.token, red, 1);
  const response = await checkout(app.api, customer.token, {
    paymentMethod: 'STRIPE',
    address: addressPayload(),
  });
  const order = orderOf(response);
  const payment = await prisma.payment.findFirstOrThrow({ where: { orderId: order.id } });
  await prisma.payment.update({
    where: { id: payment.id },
    data: { state: 'PAID', settledAt: new Date() },
  });
  await prisma.order.update({ where: { id: order.id }, data: { status: 'CONFIRMED', holdUntil: null } });
  return { order, token: customer.token };
}

describe('who may manage orders', () => {
  it('refuses a customer and a guest', async () => {
    const customer = await signInAsNewCustomer(app.api);
    const { order } = await codOrder();

    const asCustomer = await app.api
      .get('/api/v1/admin/orders')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(asCustomer.status).toBe(403);

    const asGuest = await app.api.get('/api/v1/admin/orders');
    expect(asGuest.status).toBe(401);

    const statusAsCustomer = await setStatus(order.id, { status: 'PROCESSING' }, customer.token);
    expect(statusAsCustomer.status).toBe(403);
  });
});

describe('the admin order list', () => {
  it('lists every order with its customer, and filters by status, text and date', async () => {
    const first = await codOrder();
    const second = await codOrder();

    await setStatus(first.order.id, { status: 'PROCESSING' }).expect(200);

    const all = await app.api.get('/api/v1/admin/orders').set('Authorization', `Bearer ${adminToken}`);
    expect(all.status).toBe(200);
    expect(all.body.total).toBe(2);
    expect(all.body.items[0]).toMatchObject({ number: second.order.number, customerName: expect.any(String) });

    const processing = await app.api
      .get('/api/v1/admin/orders?status=PROCESSING')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(processing.body.items.map((row: { id: string }) => row.id)).toEqual([first.order.id]);

    const byNumber = await app.api
      .get(`/api/v1/admin/orders?q=${encodeURIComponent(first.order.number)}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(byNumber.body.total).toBe(1);
    expect(byNumber.body.items[0].id).toBe(first.order.id);

    const future = await app.api
      .get('/api/v1/admin/orders?from=2099-01-01T00:00:00.000Z')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(future.body.total).toBe(0);
  });
});

describe('moving an order along', () => {
  it('packs, ships with tracking, and delivers: the stock leaves and the cash is collected', async () => {
    const { order, token } = await codOrder(2);

    await setStatus(order.id, { status: 'PROCESSING', reason: 'بدأنا التجهيز' }).expect(200);

    const noTracking = await setStatus(order.id, { status: 'SHIPPED' });
    expect(noTracking.status).toBe(422);
    expect(noTracking.body.error.code).toBe('TRACKING_REQUIRED');

    const shipped = await setStatus(order.id, {
      status: 'SHIPPED',
      trackingCarrier: 'Aramex',
      trackingNumber: 'ARX-2026-0001',
    });
    expect(shipped.status).toBe(200);
    expect(shipped.body.order).toMatchObject({
      status: 'SHIPPED',
      tracking: { carrier: 'Aramex', number: 'ARX-2026-0001' },
    });
    // Shipping takes the units off the shelf; the reservation is spent.
    expect(await variantStock(red)).toEqual({ onHand: 8, reserved: 0 });
    expect((await prisma.product.findUniqueOrThrow({ where: { id: productId } })).unitsSold).toBe(2);

    const delivered = await setStatus(order.id, { status: 'DELIVERED', collectionProofRef: 'COD-778' });
    expect(delivered.status).toBe(200);
    expect(delivered.body.order).toMatchObject({ status: 'DELIVERED', paymentState: 'PAID' });
    expect(delivered.body.order.timeline.map((entry: { status: string }) => entry.status)).toEqual([
      'PENDING',
      'CONFIRMED',
      'PROCESSING',
      'SHIPPED',
      'DELIVERED',
    ]);

    const payment = await prisma.payment.findFirstOrThrow({ where: { orderId: order.id } });
    expect(payment).toMatchObject({ state: 'PAID', collectionProofRef: 'COD-778' });
    expect(payment.settledAt).not.toBeNull();

    // The customer sees the tracking number on their own order page.
    const mine = await app.api.get(`/api/v1/orders/${order.id}`).set('Authorization', `Bearer ${token}`);
    expect(mine.body.order).toMatchObject({
      status: 'DELIVERED',
      tracking: { carrier: 'Aramex', number: 'ARX-2026-0001' },
      paymentState: 'PAID',
    });
    expect(mine.body.order.items[0].reviewable).toBe(true);
  });

  it('refuses a step the status machine does not allow', async () => {
    const { order } = await codOrder();

    const backwards = await setStatus(order.id, { status: 'DELIVERED' });
    expect(backwards.status).toBe(409);
    expect(backwards.body.error.code).toBe('INVALID_STATUS_TRANSITION');

    await setStatus(order.id, {
      status: 'SHIPPED',
      trackingCarrier: 'Aramex',
      trackingNumber: 'ARX-1',
    }).expect(200);

    const cancelledAfterShipping = await setStatus(order.id, { status: 'CANCELLED' });
    expect(cancelledAfterShipping.status).toBe(409);
  });

  it('refuses to confirm a card order that has not been paid', async () => {
    const customer = await signInAsNewCustomer(app.api);
    await addToCart(app.api, customer.token, red, 1);
    const placed = orderOf(
      await checkout(app.api, customer.token, { paymentMethod: 'STRIPE', address: addressPayload() }),
    );

    const response = await setStatus(placed.id, { status: 'CONFIRMED' });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('PAYMENT_NOT_SETTLED');
  });

  it('cancels an unpaid order and releases its stock and coupon', async () => {
    const { order } = await codOrder(3);

    const response = await setStatus(order.id, { status: 'CANCELLED', reason: 'العميل مش متاح' });

    expect(response.status).toBe(200);
    expect(response.body.order.status).toBe('CANCELLED');
    expect(await variantStock(red)).toEqual({ onHand: 10, reserved: 0 });
    expect((await prisma.payment.findFirstOrThrow({ where: { orderId: order.id } })).state).toBe('CANCELLED');
  });

  it('refuses to cancel an order that was paid, and points at the refund instead', async () => {
    const { order } = await paidCardOrder();

    const response = await setStatus(order.id, { status: 'CANCELLED' });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('ORDER_ALREADY_PAID');
  });
});

describe('refunds', () => {
  it('refunds a delivered cash order: money back, goods back on the shelf, count corrected', async () => {
    const { order } = await codOrder(2);
    await setStatus(order.id, { status: 'SHIPPED', trackingCarrier: 'Aramex', trackingNumber: 'ARX-2' }).expect(200);
    await setStatus(order.id, { status: 'DELIVERED' }).expect(200);

    const response = await app.api
      .post(`/api/v1/admin/orders/${order.id}/refund`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'المقاس مش مناسب' });

    expect(response.status).toBe(200);
    expect(response.body.order).toMatchObject({ status: 'REFUNDED', paymentState: 'REFUNDED' });
    expect(response.body.order.payment).toMatchObject({ refundedAmount: '1000.00', refundReason: 'المقاس مش مناسب' });

    expect(await variantStock(red)).toEqual({ onHand: 10, reserved: 0 });
    expect((await prisma.product.findUniqueOrThrow({ where: { id: productId } })).unitsSold).toBe(0);
    expect((await prisma.payment.findFirstOrThrow({ where: { orderId: order.id } })).refundRef).toMatch(/^cod-refund:/);
  });

  it('refunds a card order through the provider, for the amount asked', async () => {
    const { order } = await paidCardOrder();

    const response = await app.api
      .post(`/api/v1/admin/orders/${order.id}/refund`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: 200, reason: 'خصم متأخر' });

    expect(response.status).toBe(200);
    // Partial refund: the payment keeps its money record, the order is still open.
    expect(response.body.order.status).toBe('CONFIRMED');
    expect(response.body.order.payment).toMatchObject({
      state: 'PAID',
      amount: '500.00',
      refundedAmount: '200.00',
    });
    expect(gateway.refunds).toHaveLength(1);
    expect(gateway.refunds[0]?.amount.toFixed(2)).toBe('200.00');

    const rest = await app.api
      .post(`/api/v1/admin/orders/${order.id}/refund`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'باقي المبلغ' });

    expect(rest.body.order.status).toBe('REFUNDED');
    expect(rest.body.order.payment).toMatchObject({ state: 'REFUNDED', refundedAmount: '500.00' });
    // Never shipped, so the units go back on sale rather than onto the shelf.
    expect(await variantStock(red)).toEqual({ onHand: 10, reserved: 0 });
  });

  it('refuses to refund more than was collected, or an order with no payment', async () => {
    const { order } = await paidCardOrder();

    const tooMuch = await app.api
      .post(`/api/v1/admin/orders/${order.id}/refund`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: 900, reason: 'خطأ' });
    expect(tooMuch.status).toBe(422);
    expect(gateway.refunds).toHaveLength(0);

    const unpaid = await codOrder();
    const response = await app.api
      .post(`/api/v1/admin/orders/${unpaid.order.id}/refund`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'مفيش دفع' });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('PAYMENT_NOT_REFUNDABLE');
  });

  it('needs a reason, so a refund always has one on record', async () => {
    const { order } = await paidCardOrder();
    const response = await app.api
      .post(`/api/v1/admin/orders/${order.id}/refund`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(response.status).toBe(422);
  });
});
