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
import { cookiePair, signInAsNewCustomer } from '../helpers/storefront.js';

const app = createTestApp();

let adminToken = '';
let clothing: Category;
let oryx: Brand;
let red = '';
let blue = '';
let green = '';
let yellow = '';

/** أحمر: 500.00, ten in stock. أزرق: 550.00 on sale at 450.00, two in stock. أخضر: none left. */
async function createCatalog() {
  const product = await createProductOrThrow(
    app.api,
    adminToken,
    productPayload(clothing.id, oryx.id, {
      name: 'تيشيرت قطن أساسي',
      options: [{ name: 'اللون', values: ['أحمر', 'أزرق', 'أخضر', 'أصفر'] }],
      variants: [
        { sku: `CART-RED-${process.pid}`, price: 500, stockOnHand: 10, optionValues: { اللون: 'أحمر' } },
        {
          sku: `CART-BLUE-${process.pid}`,
          price: 550,
          salePrice: 450,
          stockOnHand: 2,
          optionValues: { اللون: 'أزرق' },
        },
        { sku: `CART-GREEN-${process.pid}`, price: 600, stockOnHand: 0, optionValues: { اللون: 'أخضر' } },
        { sku: `CART-YELLOW-${process.pid}`, price: 620, stockOnHand: 30, optionValues: { اللون: 'أصفر' } },
      ],
    }),
  );

  red = product.variants[0].id;
  blue = product.variants[1].id;
  green = product.variants[2].id;
  yellow = product.variants[3].id;
  return product;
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

function addItem(variantId: string, quantity = 1, cookie = '') {
  const request = app.api.post('/api/v1/cart/items');
  if (cookie) request.set('Cookie', cookie);
  return request.send({ variantId, quantity });
}

function getCart(cookie = '', token = '') {
  const request = app.api.get('/api/v1/cart');
  if (cookie) request.set('Cookie', cookie);
  if (token) request.set('Authorization', `Bearer ${token}`);
  return request;
}

describe('the guest cart', () => {
  it('shows an empty cart without creating one or setting a cookie', async () => {
    const response = await getCart();

    expect(response.status).toBe(200);
    expect(response.body.cart).toMatchObject({
      id: null,
      owner: 'guest',
      items: [],
      totals: { currency: 'EGP', itemCount: 0, subtotal: '0.00', total: '0.00' },
    });
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(await prisma.cart.count()).toBe(0);
  });

  it('adds a variant, prices it from the server and issues the cart cookie', async () => {
    const response = await addItem(red, 2);

    expect(response.status).toBe(200);
    expect(response.body.cart.owner).toBe('guest');
    expect(response.body.cart.items).toHaveLength(1);
    expect(response.body.cart.items[0]).toMatchObject({
      variantId: red,
      quantity: 2,
      unitPrice: '500.00',
      lineTotal: '1000.00',
      issue: null,
    });
    expect(response.body.cart.totals).toMatchObject({ itemCount: 2, subtotal: '1000.00', total: '1000.00' });
    expect(cookiePair(response, 'nx_cart')).toMatch(/^nx_cart=.+/);
  });

  it('ignores a price the client sends and uses the catalog price', async () => {
    const response = await app.api
      .post('/api/v1/cart/items')
      .send({ variantId: red, quantity: 1, unitPrice: 1, price: 1, lineTotal: 1 });

    expect(response.status).toBe(200);
    expect(response.body.cart.items[0].unitPrice).toBe('500.00');
    expect(response.body.cart.totals.total).toBe('500.00');
  });

  it('charges the sale price when there is one', async () => {
    const response = await addItem(blue, 1);

    expect(response.body.cart.items[0]).toMatchObject({
      listPrice: '550.00',
      unitPrice: '450.00',
      lineTotal: '450.00',
    });
  });

  it('keeps the cart across requests through the cookie', async () => {
    const first = await addItem(red, 1);
    const cookie = cookiePair(first, 'nx_cart');

    const second = await getCart(cookie);

    expect(second.body.cart.id).toBe(first.body.cart.id);
    expect(second.body.cart.items).toHaveLength(1);
  });

  it('adds to the existing line instead of repeating it', async () => {
    const first = await addItem(red, 1);
    const cookie = cookiePair(first, 'nx_cart');

    const second = await addItem(red, 2, cookie);

    expect(second.body.cart.items).toHaveLength(1);
    expect(second.body.cart.items[0].quantity).toBe(3);
  });

  it('refuses more than the stock has', async () => {
    const response = await addItem(blue, 3);

    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({ code: 'INSUFFICIENT_STOCK', details: { available: 2 } });
  });

  it('refuses a variant that is out of stock', async () => {
    const response = await addItem(green, 1);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('OUT_OF_STOCK');
  });

  it('refuses more of one option than the per-line cap, even when stock allows it', async () => {
    const response = await addItem(yellow, 21);

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('MAX_QUANTITY');
  });

  it('refuses a variant of a product that is not on sale', async () => {
    const draft = await createProductOrThrow(
      app.api,
      adminToken,
      productPayload(clothing.id, oryx.id, {
        name: 'مسودة',
        status: 'DRAFT',
        options: [{ name: 'اللون', values: ['أحمر'] }],
        variants: [{ sku: `DRAFT-${process.pid}`, price: 100, stockOnHand: 5, optionValues: { اللون: 'أحمر' } }],
      }),
    );

    const response = await addItem(draft.variants[0].id, 1);

    expect(response.status).toBe(404);
  });

  it('refuses a variant id that does not exist', async () => {
    const response = await addItem('00000000-0000-4000-8000-000000000000', 1);
    expect(response.status).toBe(404);
  });

  it('rejects a quantity below one', async () => {
    const response = await addItem(red, 0);
    expect(response.status).toBe(422);
  });

  it('updates a line, removes a line and clears the cart', async () => {
    const added = await addItem(red, 1);
    const cookie = cookiePair(added, 'nx_cart');
    const itemId = added.body.cart.items[0].id;

    const updated = await app.api
      .patch(`/api/v1/cart/items/${itemId}`)
      .set('Cookie', cookie)
      .send({ quantity: 4 });
    expect(updated.body.cart.items[0].quantity).toBe(4);

    const refused = await app.api
      .patch(`/api/v1/cart/items/${itemId}`)
      .set('Cookie', cookie)
      .send({ quantity: 99 });
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('INSUFFICIENT_STOCK');

    const removed = await app.api.delete(`/api/v1/cart/items/${itemId}`).set('Cookie', cookie);
    expect(removed.body.cart.items).toHaveLength(0);

    await addItem(red, 1, cookie);
    const cleared = await app.api.delete('/api/v1/cart').set('Cookie', cookie);
    expect(cleared.body.cart.items).toHaveLength(0);
    expect(cleared.body.cart.totals.total).toBe('0.00');
  });

  it('reports a line whose stock dropped below the quantity instead of hiding it', async () => {
    const added = await addItem(blue, 2);
    const cookie = cookiePair(added, 'nx_cart');

    await prisma.productVariant.update({ where: { id: blue }, data: { stockOnHand: 1 } });

    const response = await getCart(cookie);

    expect(response.body.cart.items[0]).toMatchObject({
      quantity: 2,
      available: 1,
      inStock: true,
      issue: 'INSUFFICIENT_STOCK',
    });
  });
});

describe('the cart of a signed-in customer', () => {
  it('is separate from the guest cart the same browser holds', async () => {
    const guest = await addItem(red, 1);
    const cookie = cookiePair(guest, 'nx_cart');
    const customer = await signInAsNewCustomer(app.api);

    const response = await getCart('', customer.token);

    expect(response.body.cart.owner).toBe('customer');
    expect(response.body.cart.id).toBeNull();
    // The guest cart is untouched and still there for the next visitor request.
    expect(await prisma.cart.count({ where: { guestKey: { not: null } } })).toBe(1);
    expect((await getCart(cookie)).body.cart.items).toHaveLength(1);
  });

  it('rejects a token that is present but broken instead of falling back to the guest cart', async () => {
    const response = await getCart('', 'not-a-real-token');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('INVALID_TOKEN');
  });

  it('moves the guest cart onto the account when the visitor signs in', async () => {
    const guest = await addItem(red, 2);
    const cookie = cookiePair(guest, 'nx_cart');
    const customer = await signInAsNewCustomer(app.api);

    const login = await app.api
      .post('/api/v1/auth/login')
      .set('Cookie', cookie)
      .send({ email: customer.email, password: customer.password });

    expect(login.status).toBe(200);
    // The guest cookie is cleared, so it cannot resurrect a deleted cart.
    expect(cookiePair(login, 'nx_cart')).toBe('nx_cart=');

    const cart = await getCart('', login.body.accessToken);
    expect(cart.body.cart.owner).toBe('customer');
    expect(cart.body.cart.items).toHaveLength(1);
    expect(cart.body.cart.items[0]).toMatchObject({ variantId: red, quantity: 2 });

    expect(await prisma.cart.count({ where: { guestKey: { not: null } } })).toBe(0);
  });

  it('adds the two quantities together on merge, but never past the stock', async () => {
    const customer = await signInAsNewCustomer(app.api);

    // The account already holds one of the two blue ones.
    await app.api
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ variantId: blue, quantity: 1 });

    // The guest cart holds two more, which would be three for a stock of two.
    const guest = await addItem(blue, 2);
    const cookie = cookiePair(guest, 'nx_cart');

    const login = await app.api
      .post('/api/v1/auth/login')
      .set('Cookie', cookie)
      .send({ email: customer.email, password: customer.password });

    const cart = await getCart('', login.body.accessToken);
    expect(cart.body.cart.items).toHaveLength(1);
    expect(cart.body.cart.items[0].quantity).toBe(2);
  });

  it('can merge the guest cart explicitly after signing in elsewhere', async () => {
    const guest = await addItem(red, 1);
    const cookie = cookiePair(guest, 'nx_cart');
    const customer = await signInAsNewCustomer(app.api);

    const merged = await app.api
      .post('/api/v1/cart/merge')
      .set('Authorization', `Bearer ${customer.token}`)
      .set('Cookie', cookie);

    expect(merged.status).toBe(200);
    expect(merged.body.cart.items).toHaveLength(1);
  });
});
