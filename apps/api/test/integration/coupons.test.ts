import { Prisma } from '@prisma/client';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma, resetDatabase } from '../helpers/db.js';
import { createTestApp } from '../helpers/app.js';
import {
  createBrand,
  createCategory,
  createProductOrThrow,
  productPayload,
  signInAsAdmin,
} from '../helpers/catalog.js';
import { cookiePair, createCouponRecord, signInAsNewCustomer } from '../helpers/storefront.js';

const app = createTestApp();

let adminToken = '';
let red = '';

beforeEach(async () => {
  await resetDatabase();
  adminToken = await signInAsAdmin(app.api);
  const clothing = await createCategory(app.api, adminToken, { name: 'ملابس', slug: 'clothing' });
  const oryx = await createBrand(app.api, adminToken, { name: 'أوريكس', slug: 'oryx' });

  const product = await createProductOrThrow(
    app.api,
    adminToken,
    productPayload(clothing.id, oryx.id, {
      name: 'تيشيرت قطن أساسي',
      options: [{ name: 'اللون', values: ['أحمر', 'أزرق'] }],
      variants: [
        { sku: `COU-RED-${process.pid}`, price: 500, stockOnHand: 20, optionValues: { اللون: 'أحمر' } },
        { sku: `COU-BLUE-${process.pid}`, price: 550, stockOnHand: 20, optionValues: { اللون: 'أزرق' } },
      ],
    }),
  );
  red = product.variants[0].id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

/** A guest cart holding `quantity` of the 500.00 variant, and its cookie. */
async function guestCartWith(quantity = 2): Promise<{ cookie: string; subtotal: string }> {
  const added = await app.api.post('/api/v1/cart/items').send({ variantId: red, quantity });
  return { cookie: cookiePair(added, 'nx_cart'), subtotal: added.body.cart.totals.subtotal };
}

function applyCoupon(code: string, cookie: string) {
  return app.api.put('/api/v1/cart/coupon').set('Cookie', cookie).send({ code });
}

describe('applying a coupon to the cart', () => {
  it('takes the percentage off and shows it in the totals', async () => {
    await createCouponRecord({ code: 'TEN', percentBps: 1000 });
    const { cookie } = await guestCartWith(2);

    const response = await applyCoupon('ten', cookie);

    expect(response.status).toBe(200);
    expect(response.body.cart.coupon).toMatchObject({ code: 'TEN', applicable: true, discount: '100.00' });
    expect(response.body.cart.totals).toMatchObject({
      subtotal: '1000.00',
      discount: '100.00',
      total: '900.00',
    });
  });

  it('stops the percentage at the cap', async () => {
    await createCouponRecord({ code: 'CAPPED', percentBps: 5000, maxDiscount: new Prisma.Decimal('200') });
    const { cookie } = await guestCartWith(2);

    const response = await applyCoupon('CAPPED', cookie);

    expect(response.body.cart.coupon.discount).toBe('200.00');
    expect(response.body.cart.totals.total).toBe('800.00');
  });

  it('never takes off more than the cart is worth', async () => {
    await createCouponRecord({
      code: 'BIG',
      kind: 'FIXED',
      percentBps: null,
      fixedAmount: new Prisma.Decimal('5000'),
    });
    const { cookie } = await guestCartWith(1);

    const response = await applyCoupon('BIG', cookie);

    expect(response.body.cart.coupon.discount).toBe('500.00');
    expect(response.body.cart.totals.total).toBe('0.00');
  });

  it('refuses a cart below the minimum subtotal', async () => {
    await createCouponRecord({ code: 'MIN800', minSubtotal: new Prisma.Decimal('800') });
    const { cookie } = await guestCartWith(1);

    const response = await applyCoupon('MIN800', cookie);

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('COUPON_MIN_SUBTOTAL');
  });

  it('refuses an expired, an inactive and a not-yet-started coupon, each by name', async () => {
    await createCouponRecord({ code: 'OLD', endsAt: new Date('2020-02-01T00:00:00.000Z') });
    await createCouponRecord({ code: 'OFF', isActive: false });
    await createCouponRecord({ code: 'SOON', startsAt: new Date('2030-01-01T00:00:00.000Z') });
    const { cookie } = await guestCartWith(2);

    expect((await applyCoupon('OLD', cookie)).body.error.code).toBe('COUPON_EXPIRED');
    expect((await applyCoupon('OFF', cookie)).body.error.code).toBe('COUPON_INACTIVE');
    expect((await applyCoupon('SOON', cookie)).body.error.code).toBe('COUPON_NOT_STARTED');
  });

  it('refuses a code that does not exist', async () => {
    const { cookie } = await guestCartWith(1);

    const response = await applyCoupon('NOPE', cookie);

    expect(response.status).toBe(404);
  });

  it('refuses a coupon whose global limit is used up', async () => {
    const coupon = await createCouponRecord({ code: 'ONCE', globalLimit: 1 });
    const customer = await signInAsNewCustomer(app.api);
    await prisma.couponRedemption.create({
      data: { couponId: coupon.id, userId: customer.userId, state: 'USED' },
    });

    const { cookie } = await guestCartWith(2);
    const response = await applyCoupon('ONCE', cookie);

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('COUPON_LIMIT_REACHED');
  });

  it('refuses a customer who has used their share', async () => {
    const coupon = await createCouponRecord({ code: 'PERUSER', perUserLimit: 1 });
    const customer = await signInAsNewCustomer(app.api);
    await prisma.couponRedemption.create({
      data: { couponId: coupon.id, userId: customer.userId, state: 'HELD' },
    });

    const added = await app.api
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ variantId: red, quantity: 2 });

    const response = await app.api
      .put('/api/v1/cart/coupon')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ code: 'PERUSER' });

    expect(added.status).toBe(200);
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('COUPON_USER_LIMIT_REACHED');
  });

  it('lets a guest use a coupon that has no per-customer limit', async () => {
    await createCouponRecord({ code: 'GUEST10', percentBps: 1000 });
    const { cookie } = await guestCartWith(2);

    const response = await applyCoupon('GUEST10', cookie);

    expect(response.status).toBe(200);
    expect(response.body.cart.coupon.applicable).toBe(true);
  });

  it('reports a coupon that stopped applying instead of dropping it silently', async () => {
    await createCouponRecord({ code: 'MIN800', minSubtotal: new Prisma.Decimal('800') });
    const { cookie } = await guestCartWith(2);
    const applied = await applyCoupon('MIN800', cookie);
    expect(applied.body.cart.coupon.applicable).toBe(true);

    const itemId = applied.body.cart.items[0].id;
    await app.api.patch(`/api/v1/cart/items/${itemId}`).set('Cookie', cookie).send({ quantity: 1 });

    const cart = await app.api.get('/api/v1/cart').set('Cookie', cookie);

    expect(cart.body.cart.coupon).toMatchObject({ code: 'MIN800', applicable: false, discount: '0.00' });
    expect(cart.body.cart.coupon.reason).toContain('800.00');
    expect(cart.body.cart.totals).toMatchObject({ subtotal: '500.00', discount: '0.00', total: '500.00' });
  });

  it('replaces the coupon when a second one is applied, and can be removed', async () => {
    await createCouponRecord({ code: 'TEN', percentBps: 1000 });
    await createCouponRecord({ code: 'FIVE', percentBps: 500 });
    const { cookie } = await guestCartWith(2);

    await applyCoupon('TEN', cookie);
    const replaced = await applyCoupon('FIVE', cookie);
    expect(replaced.body.cart.coupon).toMatchObject({ code: 'FIVE', discount: '50.00' });

    const removed = await app.api.delete('/api/v1/cart/coupon').set('Cookie', cookie);
    expect(removed.body.cart.coupon).toBeNull();
    expect(removed.body.cart.totals).toMatchObject({ discount: '0.00', total: '1000.00' });
  });

  it('keeps the coupon on the cart when the visitor signs in', async () => {
    await createCouponRecord({ code: 'TEN', percentBps: 1000 });
    const { cookie } = await guestCartWith(2);
    await applyCoupon('TEN', cookie);

    const customer = await signInAsNewCustomer(app.api);
    const login = await app.api
      .post('/api/v1/auth/login')
      .set('Cookie', cookie)
      .send({ email: customer.email, password: customer.password });

    const cart = await app.api.get('/api/v1/cart').set('Authorization', `Bearer ${login.body.accessToken}`);

    expect(cart.body.cart.coupon).toMatchObject({ code: 'TEN', applicable: true, discount: '100.00' });
    expect(cart.body.cart.totals.total).toBe('900.00');
  });
});

describe('the admin coupon endpoints', () => {
  it('creates, lists and deactivates a coupon', async () => {
    const created = await app.api
      .post('/api/v1/admin/coupons')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: 'spring25', kind: 'PERCENT', percentBps: 2500, maxDiscount: 300, perUserLimit: 2 });

    expect(created.status).toBe(201);
    expect(created.body.coupon).toMatchObject({
      code: 'SPRING25',
      kind: 'PERCENT',
      percentBps: 2500,
      maxDiscount: '300.00',
      perUserLimit: 2,
      isActive: true,
    });

    const list = await app.api.get('/api/v1/admin/coupons').set('Authorization', `Bearer ${adminToken}`);
    expect(list.body.items).toHaveLength(1);

    const deactivated = await app.api
      .delete(`/api/v1/admin/coupons/${created.body.coupon.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deactivated.body.coupon.isActive).toBe(false);

    // Deactivated, not deleted: the row is still listed.
    expect((await app.api.get('/api/v1/admin/coupons').set('Authorization', `Bearer ${adminToken}`)).body.items).toHaveLength(1);
  });

  it('counts how many times a coupon was redeemed', async () => {
    const coupon = await createCouponRecord({ code: 'COUNTED' });
    const customer = await signInAsNewCustomer(app.api);
    await prisma.couponRedemption.create({
      data: { couponId: coupon.id, userId: customer.userId, state: 'USED' },
    });

    const list = await app.api.get('/api/v1/admin/coupons').set('Authorization', `Bearer ${adminToken}`);

    expect(list.body.items[0].redemptionCount).toBe(1);
  });

  it('refuses a second coupon with the same code', async () => {
    await createCouponRecord({ code: 'SAME' });

    const response = await app.api
      .post('/api/v1/admin/coupons')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: 'SAME', kind: 'FIXED', fixedAmount: 50 });

    expect(response.status).toBe(409);
  });

  it('refuses a percent coupon without a percentage, and a bad date range', async () => {
    const noPercent = await app.api
      .post('/api/v1/admin/coupons')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: 'BAD1', kind: 'PERCENT' });
    expect(noPercent.status).toBe(422);

    const badRange = await app.api
      .post('/api/v1/admin/coupons')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'BAD2',
        kind: 'PERCENT',
        percentBps: 1000,
        startsAt: '2026-05-01T00:00:00.000Z',
        endsAt: '2026-04-01T00:00:00.000Z',
      });
    expect(badRange.status).toBe(422);
  });

  it('is closed to customers', async () => {
    const customer = await signInAsNewCustomer(app.api);

    const response = await app.api
      .get('/api/v1/admin/coupons')
      .set('Authorization', `Bearer ${customer.token}`);

    expect(response.status).toBe(403);
  });
});
