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
  variantStock,
} from '../helpers/orders.js';

const app = createTestApp();
const cardApp = createTestApp({}, { gateways: { stripe: createFakeStripeGateway() } });

let adminToken = '';
let clothing: Category;
let oryx: Brand;
let productId = '';
let red = '';
let blue = '';

/** أحمر: 500.00 with ten on the shelf. أزرق: 550.00 on sale at 450.00, only two. */
async function createCatalog() {
  const product = await createProductOrThrow(
    app.api,
    adminToken,
    productPayload(clothing.id, oryx.id, {
      name: 'تيشيرت قطن أساسي',
      options: [{ name: 'اللون', values: ['أحمر', 'أزرق'] }],
      variants: [
        { sku: `ORD-RED-${process.pid}`, price: 500, stockOnHand: 10, optionValues: { اللون: 'أحمر' } },
        {
          sku: `ORD-BLUE-${process.pid}`,
          price: 550,
          salePrice: 450,
          stockOnHand: 2,
          optionValues: { اللون: 'أزرق' },
        },
      ],
    }),
  );

  productId = product.id;
  red = product.variants[0].id;
  blue = product.variants[1].id;
}

beforeEach(async () => {
  await resetDatabase();
  adminToken = await signInAsAdmin(app.api);
  clothing = await createCategory(app.api, adminToken, { name: 'ملابس', slug: 'clothing' });
  oryx = await createBrand(app.api, adminToken, { name: 'أوريكس', slug: 'oryx' });
  await createCatalog();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('POST /api/v1/orders', () => {
  it('needs a signed-in customer', async () => {
    const response = await app.api
      .post('/api/v1/orders')
      .set('Idempotency-Key', 'guest-attempt-1')
      .send({ paymentMethod: 'COD', address: addressPayload() });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('refuses a checkout without an Idempotency-Key', async () => {
    const customer = await signInAsNewCustomer(app.api);
    await addToCart(app.api, customer.token, red, 1);

    const response = await app.api
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ paymentMethod: 'COD', address: addressPayload() });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
    expect(await prisma.order.count()).toBe(0);
  });

  it('leaves a cash order pending until the shop confirms it', async () => {
    const customer = await signInAsNewCustomer(app.api);
    await addToCart(app.api, customer.token, red, 1);

    const order = orderOf(
      await checkout(app.api, customer.token, { paymentMethod: 'COD', address: addressPayload() }),
    );
    expect(order.status).toBe('PENDING');
    expect(order.paymentState).toBe('PENDING');

    // Nothing is collected and nothing is confirmed until a person at the shop says so.
    const confirmed = await app.api
      .post(`/api/v1/admin/orders/${order.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'CONFIRMED', reason: 'كدنا الطلب بالتليفون' });

    expect(confirmed.status).toBe(200);
    expect(confirmed.body.order.status).toBe('CONFIRMED');
    expect(confirmed.body.order.timeline.map((entry: { status: string }) => entry.status)).toEqual([
      'PENDING',
      'CONFIRMED',
    ]);
  });

  it('refuses an empty cart', async () => {
    const customer = await signInAsNewCustomer(app.api);

    const response = await checkout(app.api, customer.token, {
      paymentMethod: 'COD',
      address: addressPayload(),
    });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('CART_EMPTY');
    expect(await prisma.order.count()).toBe(0);
  });

  it('needs exactly one delivery address, saved or typed', async () => {
    const customer = await signInAsNewCustomer(app.api);
    await addToCart(app.api, customer.token, red, 1);

    const neither = await checkout(app.api, customer.token, { paymentMethod: 'COD' });
    expect(neither.status).toBe(422);
    expect(neither.body.error.code).toBe('VALIDATION_FAILED');

    const both = await checkout(app.api, customer.token, {
      paymentMethod: 'COD',
      address: addressPayload(),
      addressId: 'b0f4c0de-0000-4000-8000-000000000001',
    });
    expect(both.status).toBe(422);
  });

  it('never uses an address that belongs to another customer', async () => {
    const other = await signInAsNewCustomer(app.api);
    const saved = await app.api
      .post('/api/v1/addresses')
      .set('Authorization', `Bearer ${other.token}`)
      .send({ ...addressPayload(), label: 'البيت' });

    const customer = await signInAsNewCustomer(app.api);
    await addToCart(app.api, customer.token, red, 1);

    const response = await checkout(app.api, customer.token, {
      paymentMethod: 'COD',
      addressId: saved.body.address.id,
    });

    expect(response.status).toBe(404);
    expect(await prisma.order.count()).toBe(0);
  });

  it('places a cash-on-delivery order: snapshots, stock reserved, cart emptied', async () => {
    const customer = await signInAsNewCustomer(app.api);
    await addToCart(app.api, customer.token, red, 2);
    await addToCart(app.api, customer.token, blue, 1);

    const response = await checkout(app.api, customer.token, {
      paymentMethod: 'COD',
      address: addressPayload(),
    });

    expect(response.status).toBe(201);
    const order = orderOf(response);

    expect(order.number).toMatch(/^NX-\d{8}-\d{6}$/);
    // A cash order waits for the shop to confirm it; nothing is collected yet.
    expect(order.status).toBe('PENDING');
    expect(order.paymentMethod).toBe('COD');
    expect(order.paymentState).toBe('PENDING');
    expect(order.totals).toEqual({
      currency: 'EGP',
      subtotal: '1450.00',
      discount: '0.00',
      shipping: '0.00',
      total: '1450.00',
    });
    expect(order.items).toHaveLength(2);
    expect(order.items[0]).toMatchObject({
      productName: 'تيشيرت قطن أساسي',
      variantLabel: 'أحمر',
      unitPrice: '500.00',
      quantity: 2,
      lineTotal: '1000.00',
      productSlug: expect.any(String),
    });
    expect(order.items[1]).toMatchObject({ variantLabel: 'أزرق', unitPrice: '450.00', lineTotal: '450.00' });
    expect(order.shippingAddress).toMatchObject({ city: 'القاهرة', line1: '١٢ شارع المثال' });
    expect(order.customer).toMatchObject({ email: customer.email });
    expect(order.timeline).toHaveLength(1);
    expect(order.timeline[0]).toMatchObject({ status: 'PENDING' });
    expect(order.payment).toMatchObject({ provider: 'COD', state: 'PENDING', amount: '1450.00', attempt: 1 });

    // Stock is held, not taken: the units are still on the shelf until they ship.
    expect(await variantStock(red)).toEqual({ onHand: 10, reserved: 2 });
    expect(await variantStock(blue)).toEqual({ onHand: 2, reserved: 1 });

    const moves = await movementsFor(order.id);
    expect(moves).toHaveLength(2);
    expect(moves.map((move) => [move.kind, move.onHandDelta, move.reservedDelta]).sort()).toEqual([
      ['RESERVE', 0, 1],
      ['RESERVE', 0, 2],
    ]);
    for (const move of moves) expect(move.operationKey).toContain(':reserve:');

    const cart = await app.api.get('/api/v1/cart').set('Authorization', `Bearer ${customer.token}`);
    expect(cart.body.cart.items).toEqual([]);
    expect(await prisma.cartItem.count()).toBe(0);
  });

  it('prices the order from the catalog, never from the request or an older cart response', async () => {
    const customer = await signInAsNewCustomer(app.api);
    await addToCart(app.api, customer.token, red, 1);

    await app.api
      .patch(`/api/v1/admin/products/${productId}/variants/${red}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ price: 620 })
      .expect(200);

    const response = await checkout(app.api, customer.token, {
      paymentMethod: 'COD',
      address: addressPayload(),
      unitPrice: 1,
      total: 1,
    });

    expect(response.status).toBe(201);
    expect(orderOf(response).totals.subtotal).toBe('620.00');
    expect(orderOf(response).items[0].unitPrice).toBe('620.00');
  });

  it('applies the coupon on the cart, and holds it until the order is paid', async () => {
    const coupon = await prisma.coupon.create({
      data: {
        code: 'TENOFF',
        kind: 'PERCENT',
        percentBps: 1000,
        minSubtotal: 0,
        startsAt: new Date('2020-01-01T00:00:00.000Z'),
        isActive: true,
        perUserLimit: 1,
      },
    });

    const customer = await signInAsNewCustomer(cardApp.api);
    await addToCart(cardApp.api, customer.token, red, 1);
    await cardApp.api
      .put('/api/v1/cart/coupon')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ code: 'TENOFF' })
      .expect(200);

    const response = await checkout(cardApp.api, customer.token, {
      paymentMethod: 'STRIPE',
      address: addressPayload(),
    });

    expect(response.status).toBe(201);
    const order = orderOf(response);
    expect(order.totals).toMatchObject({ subtotal: '500.00', discount: '50.00', total: '450.00' });
    expect(order.couponCode).toBe('TENOFF');

    const redemption = await prisma.couponRedemption.findFirstOrThrow({ where: { orderId: order.id } });
    expect(redemption).toMatchObject({ couponId: coupon.id, state: 'HELD' });

    // A second order with the same coupon is refused: the limit counts the held one.
    await addToCart(cardApp.api, customer.token, red, 1);
    const second = await checkout(cardApp.api, customer.token, {
      paymentMethod: 'STRIPE',
      address: addressPayload(),
      couponCode: 'TENOFF',
    });
    expect(second.status).toBe(422);
    expect(second.body.error.code).toBe('COUPON_USER_LIMIT_REACHED');
  });

  it('accepts a coupon code typed at checkout', async () => {
    await prisma.coupon.create({
      data: {
        code: 'SAVE100',
        kind: 'FIXED',
        fixedAmount: 100,
        minSubtotal: 0,
        startsAt: new Date('2020-01-01T00:00:00.000Z'),
        isActive: true,
      },
    });

    const customer = await signInAsNewCustomer(app.api);
    await addToCart(app.api, customer.token, red, 1);

    const response = await checkout(app.api, customer.token, {
      paymentMethod: 'COD',
      address: addressPayload(),
      couponCode: 'save100',
    });

    expect(response.status).toBe(201);
    expect(orderOf(response).totals).toMatchObject({ subtotal: '500.00', discount: '100.00', total: '400.00' });
  });

  it('refuses the order when the stock went away, and changes nothing', async () => {
    const second = await signInAsNewCustomer(app.api);
    // Added while two were still on the shelf.
    await addToCart(app.api, second.token, blue, 1).expect(200);

    // Someone else takes the last two first.
    const first = await signInAsNewCustomer(app.api);
    await addToCart(app.api, first.token, blue, 2).expect(200);
    await checkout(app.api, first.token, { paymentMethod: 'COD', address: addressPayload() }).expect(201);

    const response = await checkout(app.api, second.token, {
      paymentMethod: 'COD',
      address: addressPayload(),
    });

    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({ code: 'INSUFFICIENT_STOCK', details: { available: 0 } });
    expect(await prisma.order.count()).toBe(1);

    const cart = await app.api.get('/api/v1/cart').set('Authorization', `Bearer ${second.token}`);
    expect(cart.body.cart.items).toHaveLength(1);
  });

  it('replays the same order for a repeated Idempotency-Key instead of charging twice', async () => {
    const customer = await signInAsNewCustomer(app.api);
    await addToCart(app.api, customer.token, red, 1);
    const body = { paymentMethod: 'COD', address: addressPayload() };

    const first = await checkout(app.api, customer.token, body, 'checkout-key-1');
    const second = await checkout(app.api, customer.token, body, 'checkout-key-1');

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(orderOf(second).id).toBe(orderOf(first).id);

    expect(await prisma.order.count()).toBe(1);
    expect(await movementsFor(orderOf(first).id)).toHaveLength(1);
    expect(await variantStock(red)).toEqual({ onHand: 10, reserved: 1 });
  });

  it('refuses to reuse an Idempotency-Key for a different order', async () => {
    const customer = await signInAsNewCustomer(app.api);
    await addToCart(app.api, customer.token, red, 1);
    await checkout(app.api, customer.token, { paymentMethod: 'COD', address: addressPayload() }, 'checkout-key-2');

    await addToCart(app.api, customer.token, red, 1);
    const response = await checkout(
      app.api,
      customer.token,
      { paymentMethod: 'COD', address: addressPayload({ city: 'القاهرة' }) },
      'checkout-key-2',
    );

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await prisma.order.count()).toBe(1);
  });

  it('adds the delivery fee and keeps the arithmetic in the database', async () => {
    const withFee = createTestApp({ SHIPPING_FLAT_FEE: '50' });
    const customer = await signInAsNewCustomer(withFee.api);
    await addToCart(withFee.api, customer.token, red, 1);

    const response = await checkout(withFee.api, customer.token, {
      paymentMethod: 'COD',
      address: addressPayload(),
    });

    expect(response.status).toBe(201);
    expect(orderOf(response).totals).toEqual({
      currency: 'EGP',
      subtotal: '500.00',
      discount: '0.00',
      shipping: '50.00',
      total: '550.00',
    });

    const stored = await prisma.order.findUniqueOrThrow({ where: { id: orderOf(response).id } });
    expect(stored.total.toFixed(2)).toBe('550.00');
  });

  it('says card payments are not set up instead of pretending to charge', async () => {
    const customer = await signInAsNewCustomer(app.api);
    await addToCart(app.api, customer.token, red, 1);

    const response = await checkout(app.api, customer.token, {
      paymentMethod: 'STRIPE',
      address: addressPayload(),
    });

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('PAYMENT_PROVIDER_UNAVAILABLE');
    expect(await prisma.order.count()).toBe(0);
    expect(await variantStock(red)).toEqual({ onHand: 10, reserved: 0 });
  });

  it('takes a saved address and keeps a copy of it on the order', async () => {
    const customer = await signInAsNewCustomer(cardApp.api);
    const saved = await cardApp.api
      .post('/api/v1/addresses')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ ...addressPayload({ city: 'القاهرة', line1: '٤ شارع المثال' }), label: 'الشغل' });
    expect(saved.status).toBe(201);

    await addToCart(cardApp.api, customer.token, red, 1);
    const response = await checkout(cardApp.api, customer.token, {
      paymentMethod: 'COD',
      addressId: saved.body.address.id,
    });

    expect(response.status).toBe(201);
    expect(orderOf(response).shippingAddress).toMatchObject({
      city: 'القاهرة',
      line1: '٤ شارع المثال',
      label: 'الشغل',
    });

    // Editing the address later does not rewrite the order.
    await cardApp.api
      .patch(`/api/v1/addresses/${saved.body.address.id}`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ city: 'القاهرة' })
      .expect(200);

    const reread = await app.api
      .get(`/api/v1/orders/${orderOf(response).id}`)
      .set('Authorization', `Bearer ${customer.token}`);

    expect(reread.body.order.shippingAddress.city).toBe('القاهرة');
  });
});
