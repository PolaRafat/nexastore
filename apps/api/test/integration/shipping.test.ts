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
import { createCouponRecord, signInAsNewCustomer } from '../helpers/storefront.js';
import { addToCart, addressPayload, checkout, orderOf } from '../helpers/orders.js';

/**
 * The shop's delivery rule, priced where the customer actually pays: 50 pounds a
 * delivery, free from 1000 pounds of goods, and decided on the goods total after
 * a coupon rather than before it.
 */
const app = createTestApp({ SHIPPING_FLAT_FEE: '50', SHIPPING_FREE_OVER: '1000' });

let adminToken = '';
let clothing: Category;
let oryx: Brand;
let cheap = '';
let pricey = '';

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
        { sku: `SHP-RED-${process.pid}`, price: 500, stockOnHand: 10, optionValues: { اللون: 'أحمر' } },
        { sku: `SHP-BLUE-${process.pid}`, price: 1200, stockOnHand: 10, optionValues: { اللون: 'أزرق' } },
      ],
    }),
  );
  cheap = product.variants[0].id;
  pricey = product.variants[1].id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('delivery', () => {
  it('charges the flat fee below the threshold and adds it to the order total', async () => {
    const customer = await signInAsNewCustomer(app.api);
    await addToCart(app.api, customer.token, cheap, 1);

    const order = orderOf(
      await checkout(app.api, customer.token, { paymentMethod: 'COD', address: addressPayload() }),
    );

    expect(order.totals).toEqual({
      currency: 'EGP',
      subtotal: '500.00',
      discount: '0.00',
      shipping: '50.00',
      total: '550.00',
    });
  });

  it('ships free at the threshold and above it', async () => {
    const customer = await signInAsNewCustomer(app.api);
    await addToCart(app.api, customer.token, cheap, 2);

    const atThreshold = orderOf(
      await checkout(app.api, customer.token, { paymentMethod: 'COD', address: addressPayload() }),
    );
    expect(atThreshold.totals).toMatchObject({ subtotal: '1000.00', shipping: '0.00', total: '1000.00' });

    await addToCart(app.api, customer.token, pricey, 1);
    const above = orderOf(
      await checkout(app.api, customer.token, { paymentMethod: 'COD', address: addressPayload() }),
    );
    expect(above.totals).toMatchObject({ subtotal: '1200.00', shipping: '0.00', total: '1200.00' });
  });

  it('prices the cart the same way the order will charge it', async () => {
    const customer = await signInAsNewCustomer(app.api);
    await addToCart(app.api, customer.token, cheap, 1);

    const cart = await app.api.get('/api/v1/cart').set('Authorization', `Bearer ${customer.token}`);
    expect(cart.body.cart.totals).toMatchObject({
      subtotal: '500.00',
      shipping: '50.00',
      total: '550.00',
      freeShipping: false,
      freeShippingThreshold: '1000.00',
    });

    await app.api
      .patch(`/api/v1/cart/items/${cart.body.cart.items[0].id}`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ quantity: 2 })
      .expect(200)
      .then((response) => {
        expect(response.body.cart.totals).toMatchObject({
          subtotal: '1000.00',
          shipping: '0.00',
          total: '1000.00',
          freeShipping: true,
        });
      });
  });

  it('tells a guest what is left to spend for free delivery', async () => {
    const added = await app.api.post('/api/v1/cart/items').send({ variantId: cheap, quantity: 1 });

    expect(added.status).toBe(200);
    expect(added.body.cart.totals).toMatchObject({
      shipping: '50.00',
      total: '550.00',
      freeShipping: false,
      freeShippingThreshold: '1000.00',
    });
  });

  it('decides free delivery on the goods total after the coupon, not before it', async () => {
    // 1050 of goods minus a 100 pound coupon is 950, which is below the threshold.
    const coupon = await createCouponRecord({
      kind: 'FIXED',
      percentBps: null,
      fixedAmount: 100,
      minSubtotal: 0,
    });

    const customer = await signInAsNewCustomer(app.api);
    await addToCart(app.api, customer.token, cheap, 1);
    await addToCart(app.api, customer.token, pricey, 1);
    await app.api
      .put('/api/v1/cart/coupon')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ code: coupon.code })
      .expect(200);

    const cart = await app.api.get('/api/v1/cart').set('Authorization', `Bearer ${customer.token}`);
    expect(cart.body.cart.totals).toMatchObject({ subtotal: '1700.00', discount: '100.00' });

    // 1700 - 100 = 1600, still free.
    expect(cart.body.cart.totals).toMatchObject({ shipping: '0.00', total: '1600.00' });

    // Drop to a single cheap line: 500 - 100 = 400, so delivery is charged again.
    const line = cart.body.cart.items.find((item: { variantId: string }) => item.variantId === pricey);
    await app.api
      .delete(`/api/v1/cart/items/${line.id}`)
      .set('Authorization', `Bearer ${customer.token}`)
      .expect(200)
      .then((response) => {
        expect(response.body.cart.totals).toMatchObject({
          subtotal: '500.00',
          discount: '100.00',
          shipping: '50.00',
          total: '450.00',
        });
      });
  });

  it('leaves an empty cart with no delivery fee to pay', async () => {
    const cart = await app.api.get('/api/v1/cart');

    expect(cart.body.cart.totals).toMatchObject({ shipping: '0.00', total: '0.00' });
  });
});
