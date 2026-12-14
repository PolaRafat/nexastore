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
  movementsFor,
  orderOf,
  variantStock,
} from '../helpers/orders.js';

const app = createTestApp();

let adminToken = '';
let clothing: Category;
let oryx: Brand;
let red = '';

beforeEach(async () => {
  await resetDatabase();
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
        { sku: `LST-RED-${process.pid}`, price: 500, stockOnHand: 10, optionValues: { اللون: 'أحمر' } },
        { sku: `LST-BLUE-${process.pid}`, price: 550, stockOnHand: 3, optionValues: { اللون: 'أزرق' } },
      ],
    }),
  );
  red = product.variants[0].id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function placeOrder(token: string, quantity = 1) {
  await addToCart(app.api, token, red, quantity);
  const response = await checkout(app.api, token, { paymentMethod: 'COD', address: addressPayload() });
  expect(response.status).toBe(201);
  return orderOf(response);
}

describe('the customer order list', () => {
  it('lists only the signed-in customer orders, newest first', async () => {
    const customer = await signInAsNewCustomer(app.api);
    const other = await signInAsNewCustomer(app.api);

    const first = await placeOrder(customer.token);
    const second = await placeOrder(customer.token);
    await placeOrder(other.token);

    const response = await app.api
      .get('/api/v1/orders')
      .set('Authorization', `Bearer ${customer.token}`);

    expect(response.status).toBe(200);
    expect(response.body.total).toBe(2);
    expect(response.body.items.map((order: { id: string }) => order.id)).toEqual([second.id, first.id]);
    expect(response.body.items[0]).toMatchObject({
      status: 'PENDING',
      paymentState: 'PENDING',
      itemCount: 1,
      total: '500.00',
      currency: 'EGP',
    });
  });

  it('filters by status and pages', async () => {
    const customer = await signInAsNewCustomer(app.api);
    const placed = await placeOrder(customer.token);
    await app.api
      .post(`/api/v1/orders/${placed.id}/cancel`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ reason: 'غيّرت رأيي' })
      .expect(200);
    await placeOrder(customer.token);

    const confirmed = await app.api
      .get('/api/v1/orders?status=PENDING')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(confirmed.body.total).toBe(1);

    const cancelled = await app.api
      .get('/api/v1/orders?status=CANCELLED')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(cancelled.body.items).toHaveLength(1);
    expect(cancelled.body.items[0].id).toBe(placed.id);

    const paged = await app.api
      .get('/api/v1/orders?limit=1&page=2')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(paged.body).toMatchObject({ page: 2, limit: 1, total: 2, totalPages: 2 });
    expect(paged.body.items).toHaveLength(1);
  });

  it('answers 422 for a status that does not exist', async () => {
    const customer = await signInAsNewCustomer(app.api);
    const response = await app.api
      .get('/api/v1/orders?status=LOST')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(response.status).toBe(422);
  });
});

describe('one customer order', () => {
  it('shows the receipt: items, totals, payment and history', async () => {
    const customer = await signInAsNewCustomer(app.api);
    const placed = await placeOrder(customer.token, 2);

    const response = await app.api
      .get(`/api/v1/orders/${placed.id}`)
      .set('Authorization', `Bearer ${customer.token}`);

    expect(response.status).toBe(200);
    expect(response.body.order).toMatchObject({
      id: placed.id,
      number: placed.number,
      status: 'PENDING',
      totals: { subtotal: '1000.00', total: '1000.00', currency: 'EGP' },
      payment: { provider: 'COD', state: 'PENDING', amount: '1000.00' },
      tracking: null,
    });
    expect(response.body.order.items[0]).toMatchObject({ quantity: 2, lineTotal: '1000.00' });
    expect(response.body.order.timeline).toHaveLength(1);
  });

  it('never shows another customer order', async () => {
    const customer = await signInAsNewCustomer(app.api);
    const other = await signInAsNewCustomer(app.api);
    const placed = await placeOrder(customer.token);

    const response = await app.api
      .get(`/api/v1/orders/${placed.id}`)
      .set('Authorization', `Bearer ${other.token}`);

    expect(response.status).toBe(404);
  });

  it('answers 422 for something that is not an order id', async () => {
    const customer = await signInAsNewCustomer(app.api);
    const response = await app.api
      .get('/api/v1/orders/not-a-uuid')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(response.status).toBe(422);
  });
});

describe('cancelling an order', () => {
  it('cancels an unpaid order, puts the stock back and releases the coupon', async () => {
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
    await addToCart(app.api, customer.token, red, 2);
    await app.api
      .put('/api/v1/cart/coupon')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ code: 'TENOFF' })
      .expect(200);

    const placed = orderOf(
      await checkout(app.api, customer.token, { paymentMethod: 'COD', address: addressPayload() }),
    );
    expect(await variantStock(red)).toEqual({ onHand: 10, reserved: 2 });

    const response = await app.api
      .post(`/api/v1/orders/${placed.id}/cancel`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ reason: 'غيّرت رأيي' });

    expect(response.status).toBe(200);
    expect(response.body.order).toMatchObject({ status: 'CANCELLED' });
    expect(response.body.order.timeline.at(-1)).toMatchObject({ status: 'CANCELLED', reason: 'غيّرت رأيي' });

    expect(await variantStock(red)).toEqual({ onHand: 10, reserved: 0 });
    expect((await movementsFor(placed.id)).map((move) => move.kind)).toEqual(['RESERVE', 'RELEASE']);
    expect(await prisma.couponRedemption.findFirstOrThrow({ where: { orderId: placed.id } })).toMatchObject({
      state: 'RELEASED',
    });

    // The coupon can be used again, because the order that held it is gone.
    await addToCart(app.api, customer.token, red, 1);
    await app.api
      .put('/api/v1/cart/coupon')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ code: 'TENOFF' })
      .expect(200);
  });

  it('refuses a second cancel', async () => {
    const customer = await signInAsNewCustomer(app.api);
    const placed = await placeOrder(customer.token);

    await app.api
      .post(`/api/v1/orders/${placed.id}/cancel`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({})
      .expect(200);

    const again = await app.api
      .post(`/api/v1/orders/${placed.id}/cancel`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({});

    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ORDER_NOT_CANCELLABLE');
  });

  it('refuses to cancel an order that already shipped', async () => {
    const customer = await signInAsNewCustomer(app.api);
    const placed = await placeOrder(customer.token);

    // A cash order starts pending: the shop confirms it, then ships it.
    await app.api
      .post(`/api/v1/admin/orders/${placed.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'CONFIRMED' })
      .expect(200);

    await app.api
      .post(`/api/v1/admin/orders/${placed.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SHIPPED', trackingCarrier: 'Aramex', trackingNumber: 'ARX-1' })
      .expect(200);

    const response = await app.api
      .post(`/api/v1/orders/${placed.id}/cancel`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({});

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('ORDER_NOT_CANCELLABLE');
    expect(await variantStock(red)).toEqual({ onHand: 9, reserved: 0 });
  });
});
