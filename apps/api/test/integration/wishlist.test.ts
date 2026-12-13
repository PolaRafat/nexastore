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
import { signInAsNewCustomer } from '../helpers/storefront.js';

const app = createTestApp();

let adminToken = '';
let productId = '';
let draftId = '';

beforeEach(async () => {
  await resetDatabase();
  adminToken = await signInAsAdmin(app.api);
  const clothing = await createCategory(app.api, adminToken, { name: 'ملابس', slug: 'clothing' });
  const oryx = await createBrand(app.api, adminToken, { name: 'أوريكس', slug: 'oryx' });

  const product = await createProductOrThrow(app.api, adminToken, productPayload(clothing.id, oryx.id));
  productId = product.id;

  const draft = await createProductOrThrow(
    app.api,
    adminToken,
    productPayload(clothing.id, oryx.id, { name: 'مسودة', status: 'DRAFT' }),
  );
  draftId = draft.id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('the wishlist', () => {
  it('belongs to an account and is closed to guests', async () => {
    const response = await app.api.get('/api/v1/wishlist');
    expect(response.status).toBe(401);
  });

  it('starts empty, holds a product as a card, and is a set rather than a log', async () => {
    const customer = await signInAsNewCustomer(app.api);

    const empty = await app.api.get('/api/v1/wishlist').set('Authorization', `Bearer ${customer.token}`);
    expect(empty.body.items).toEqual([]);

    const added = await app.api
      .post('/api/v1/wishlist/items')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ productId });
    expect(added.status).toBe(200);
    expect(added.body.items[0].product).toMatchObject({ id: productId, price: { currency: 'EGP' } });

    const again = await app.api
      .post('/api/v1/wishlist/items')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ productId });
    expect(again.body.items).toHaveLength(1);
  });

  it('removes a product, and says so when it is not there', async () => {
    const customer = await signInAsNewCustomer(app.api);
    await app.api
      .post('/api/v1/wishlist/items')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ productId });

    const removed = await app.api
      .delete(`/api/v1/wishlist/items/${productId}`)
      .set('Authorization', `Bearer ${customer.token}`);
    expect(removed.body.items).toEqual([]);

    const again = await app.api
      .delete(`/api/v1/wishlist/items/${productId}`)
      .set('Authorization', `Bearer ${customer.token}`);
    expect(again.status).toBe(404);
  });

  it('refuses a product that is not on sale and one that does not exist', async () => {
    const customer = await signInAsNewCustomer(app.api);

    const draft = await app.api
      .post('/api/v1/wishlist/items')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ productId: draftId });
    expect(draft.status).toBe(404);

    const missing = await app.api
      .post('/api/v1/wishlist/items')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ productId: '00000000-0000-4000-8000-000000000000' });
    expect(missing.status).toBe(404);
  });

  it('is private to each customer', async () => {
    const first = await signInAsNewCustomer(app.api);
    const second = await signInAsNewCustomer(app.api);

    await app.api
      .post('/api/v1/wishlist/items')
      .set('Authorization', `Bearer ${first.token}`)
      .send({ productId });

    const other = await app.api.get('/api/v1/wishlist').set('Authorization', `Bearer ${second.token}`);
    expect(other.body.items).toEqual([]);
  });
});
