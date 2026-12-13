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
import { createOrder, signInAsNewCustomer } from '../helpers/storefront.js';

const app = createTestApp();
const moderatedApp = createTestApp({ REVIEWS_REQUIRE_MODERATION: 'true' });

let adminToken = '';
let slug = '';
let productId = '';
let variantId = '';

beforeEach(async () => {
  await resetDatabase();
  adminToken = await signInAsAdmin(app.api);
  const clothing = await createCategory(app.api, adminToken, { name: 'ملابس', slug: 'clothing' });
  const oryx = await createBrand(app.api, adminToken, { name: 'أوريكس', slug: 'oryx' });

  const product = await createProductOrThrow(
    app.api,
    adminToken,
    productPayload(clothing.id, oryx.id, { name: 'تيشيرت قطن أساسي' }),
  );
  slug = product.slug;
  productId = product.id;
  variantId = product.variants[0].id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

function postReview(token: string, body: Record<string, unknown>, onSlug = slug, api = app.api) {
  return api.post(`/api/v1/products/${onSlug}/reviews`).set('Authorization', `Bearer ${token}`).send(body);
}

async function productRating(api = app.api, onSlug = slug) {
  const response = await api.get(`/api/v1/products/${onSlug}`);
  return response.body.product.rating as { average: string; count: number };
}

describe('who may review', () => {
  it('refuses a customer who never bought the product', async () => {
    const customer = await signInAsNewCustomer(app.api);

    const response = await postReview(customer.token, { rating: 5, body: 'منتج ممتاز وخامة ناعمة جدًا' });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('REVIEW_NOT_PURCHASED');
  });

  it('refuses a purchase that has not been delivered yet', async () => {
    const customer = await signInAsNewCustomer(app.api);
    await createOrder(customer.userId, [{ variantId }], 'CONFIRMED');

    const response = await postReview(customer.token, { rating: 5, body: 'منتج ممتاز وخامة ناعمة جدًا' });

    expect(response.status).toBe(403);
  });

  it('refuses a guest outright', async () => {
    const response = await app.api
      .post(`/api/v1/products/${slug}/reviews`)
      .send({ rating: 5, body: 'منتج ممتاز وخامة ناعمة جدًا' });

    expect(response.status).toBe(401);
  });

  it('accepts a delivered purchase, publishes it and moves the product rating', async () => {
    const customer = await signInAsNewCustomer(app.api);
    await createOrder(customer.userId, [{ variantId }]);

    const response = await postReview(customer.token, { rating: 4, body: 'خامة ناعمة والتوصيل كان سريع' });

    expect(response.status).toBe(201);
    expect(response.body.published).toBe(true);
    expect(response.body.review).toMatchObject({ rating: 4, state: 'PUBLISHED', verifiedPurchase: true });
    expect(await productRating()).toEqual({ average: '4.00', count: 1 });
  });

  it('refuses a second review of the same product', async () => {
    const customer = await signInAsNewCustomer(app.api);
    await createOrder(customer.userId, [{ variantId }]);
    await postReview(customer.token, { rating: 5, body: 'خامة ناعمة والتوصيل كان سريع' });

    const second = await postReview(customer.token, { rating: 3, body: 'رأيي اتغير بعد فترة قصيرة' });

    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('REVIEW_ALREADY_EXISTS');
  });

  it('validates the rating and the body', async () => {
    const customer = await signInAsNewCustomer(app.api);
    await createOrder(customer.userId, [{ variantId }]);

    expect((await postReview(customer.token, { rating: 6, body: 'خامة ناعمة والتوصيل سريع' })).status).toBe(422);
    expect((await postReview(customer.token, { rating: 5, body: 'حلو' })).status).toBe(422);
  });
});

describe('reading reviews', () => {
  it('lists published reviews with a summary and a distribution', async () => {
    const first = await signInAsNewCustomer(app.api);
    const second = await signInAsNewCustomer(app.api);
    await createOrder(first.userId, [{ variantId }]);
    await createOrder(second.userId, [{ variantId }]);
    await postReview(first.token, { rating: 5, body: 'خامة ناعمة والتوصيل كان سريع' });
    await postReview(second.token, { rating: 3, body: 'المقاس أصغر من المتوقع شوية' });

    const response = await app.api.get(`/api/v1/products/${slug}/reviews`);

    expect(response.status).toBe(200);
    expect(response.body.summary).toEqual({
      average: '4.00',
      count: 2,
      distribution: { '1': 0, '2': 0, '3': 1, '4': 0, '5': 1 },
    });
    expect(response.body.items).toHaveLength(2);
  });

  it('filters by the number of stars', async () => {
    const first = await signInAsNewCustomer(app.api);
    const second = await signInAsNewCustomer(app.api);
    await createOrder(first.userId, [{ variantId }]);
    await createOrder(second.userId, [{ variantId }]);
    await postReview(first.token, { rating: 5, body: 'خامة ناعمة والتوصيل كان سريع' });
    await postReview(second.token, { rating: 2, body: 'المقاس أصغر من المتوقع شوية' });

    const response = await app.api.get(`/api/v1/products/${slug}/reviews?rating=2`);

    expect(response.body.items).toHaveLength(1);
    expect(response.body.items[0].rating).toBe(2);
  });

  it('drops a hidden review out of the list and out of the rating', async () => {
    const customer = await signInAsNewCustomer(app.api);
    await createOrder(customer.userId, [{ variantId }]);
    const created = await postReview(customer.token, { rating: 5, body: 'خامة ناعمة والتوصيل كان سريع' });

    const hidden = await app.api
      .patch(`/api/v1/admin/reviews/${created.body.review.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ state: 'HIDDEN' });

    expect(hidden.status).toBe(200);
    expect((await app.api.get(`/api/v1/products/${slug}/reviews`)).body.items).toEqual([]);
    expect(await productRating()).toEqual({ average: '0.00', count: 0 });

    await app.api
      .patch(`/api/v1/admin/reviews/${created.body.review.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ state: 'PUBLISHED' });

    expect(await productRating()).toEqual({ average: '5.00', count: 1 });
  });

  it('is closed to a product that does not exist', async () => {
    expect((await app.api.get('/api/v1/products/nope/reviews')).status).toBe(404);
  });
});

describe('moderation mode', () => {
  it('holds a new review until an admin publishes it', async () => {
    const customer = await signInAsNewCustomer(app.api);
    await createOrder(customer.userId, [{ variantId }]);

    const created = await postReview(
      customer.token,
      { rating: 5, body: 'خامة ناعمة والتوصيل كان سريع' },
      slug,
      moderatedApp.api,
    );

    expect(created.status).toBe(201);
    expect(created.body.published).toBe(false);
    expect(created.body.review.state).toBe('PENDING');
    expect(await productRating(moderatedApp.api)).toEqual({ average: '0.00', count: 0 });
    expect((await moderatedApp.api.get(`/api/v1/products/${slug}/reviews`)).body.items).toEqual([]);

    const pending = await moderatedApp.api
      .get('/api/v1/admin/reviews?state=PENDING')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(pending.body.items).toHaveLength(1);

    await moderatedApp.api
      .patch(`/api/v1/admin/reviews/${created.body.review.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ state: 'PUBLISHED' });

    expect(await productRating(moderatedApp.api)).toEqual({ average: '5.00', count: 1 });
    expect((await moderatedApp.api.get(`/api/v1/products/${slug}/reviews`)).body.items).toHaveLength(1);
  });
});

describe('my reviews', () => {
  it('lists the reviews I wrote, with the product they belong to', async () => {
    const customer = await signInAsNewCustomer(app.api);
    await createOrder(customer.userId, [{ variantId }]);
    await postReview(customer.token, { rating: 4, body: 'خامة ناعمة والتوصيل كان سريع' });

    const response = await app.api.get('/api/v1/me/reviews').set('Authorization', `Bearer ${customer.token}`);

    expect(response.body.items).toHaveLength(1);
    expect(response.body.items[0]).toMatchObject({ rating: 4, product: { slug } });
  });

  it('deletes my own review and recomputes the rating', async () => {
    const customer = await signInAsNewCustomer(app.api);
    await createOrder(customer.userId, [{ variantId }]);
    const created = await postReview(customer.token, { rating: 4, body: 'خامة ناعمة والتوصيل كان سريع' });

    const deleted = await app.api
      .delete(`/api/v1/me/reviews/${created.body.review.id}`)
      .set('Authorization', `Bearer ${customer.token}`);

    expect(deleted.status).toBe(204);
    expect(await productRating()).toEqual({ average: '0.00', count: 0 });
  });

  it('cannot delete somebody else’s review', async () => {
    const author = await signInAsNewCustomer(app.api);
    const other = await signInAsNewCustomer(app.api);
    await createOrder(author.userId, [{ variantId }]);
    const created = await postReview(author.token, { rating: 4, body: 'خامة ناعمة والتوصيل كان سريع' });

    const response = await app.api
      .delete(`/api/v1/me/reviews/${created.body.review.id}`)
      .set('Authorization', `Bearer ${other.token}`);

    expect(response.status).toBe(404);
  });

  it('keeps the admin review list closed to customers', async () => {
    const customer = await signInAsNewCustomer(app.api);

    const response = await app.api
      .get('/api/v1/admin/reviews')
      .set('Authorization', `Bearer ${customer.token}`);

    expect(response.status).toBe(403);
  });
});
