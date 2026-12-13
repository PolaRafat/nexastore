import { existsSync } from 'node:fs';
import path from 'node:path';
import type request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma, resetDatabase } from '../helpers/db.js';
import { createTestApp } from '../helpers/app.js';
import {
  createBrand,
  createCategory,
  createProduct,
  createProductOrThrow,
  productPayload,
  resetUploads,
  SAMPLE_PNG,
  signInAsAdmin,
  signInAsCustomer,
  type Brand,
  type Category,
} from '../helpers/catalog.js';

const app = createTestApp();

let token = '';
let clothing: Category;
let brand: Brand;

beforeEach(async () => {
  await resetDatabase();
  await resetUploads();
  token = await signInAsAdmin(app.api);
  clothing = await createCategory(app.api, token, { name: 'ملابس', slug: 'clothing' });
  brand = await createBrand(app.api, token, { name: 'أوريكس', slug: 'oryx' });
});

afterAll(async () => {
  await prisma.$disconnect();
});

/** Adds the bearer token and keeps the request type, so .send() and .attach() still type-check. */
function auth<T extends request.Test>(call: T, value = token): T {
  return call.set('Authorization', `Bearer ${value}`) as T;
}

describe('admin access', () => {
  it('refuses an anonymous request', async () => {
    const response = await app.api.get('/api/v1/admin/products');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('refuses a signed-in customer, because the check is on the server', async () => {
    const customerToken = await signInAsCustomer(app.api);

    const response = await app.api
      .post('/api/v1/admin/categories')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ name: 'محاولة' });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });
});

describe('admin categories and brands', () => {
  it('builds a slug from an Arabic name when none is given', async () => {
    const response = await app.api
      .post('/api/v1/admin/categories')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'ملابس شتوية' });

    expect(response.status).toBe(201);
    expect(response.body.category.slug).toBe('ملابس-شتوية');
  });

  it('refuses a slug that another category already has', async () => {
    const response = await app.api
      .post('/api/v1/admin/categories')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'قسم تاني', slug: 'clothing' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('SLUG_TAKEN');
  });

  it('renames a brand and deactivates a category', async () => {
    const renamed = await app.api
      .patch(`/api/v1/admin/brands/${brand.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'أوريكس مصر' });
    const deactivated = await app.api
      .delete(`/api/v1/admin/categories/${clothing.id}`)
      .set('Authorization', `Bearer ${token}`);

    expect(renamed.body.brand.name).toBe('أوريكس مصر');
    expect(deactivated.body.category.isActive).toBe(false);
    expect(await prisma.category.count()).toBe(1);
  });
});

describe('POST /api/v1/admin/products', () => {
  it('creates a product with options, variants and initial stock', async () => {
    const response = await createProduct(app.api, token, productPayload(clothing.id, brand.id));

    expect(response.status).toBe(201);
    const product = response.body.product;
    expect(product).toMatchObject({
      status: 'ACTIVE',
      options: [{ name: 'اللون', values: ['أحمر', 'أزرق'] }],
      price: { min: '500.00', max: '550.00' },
    });
    expect(product.variants).toHaveLength(2);
    expect(product.slug).toBe('تيشيرت-قطن-أساسي');

    const ledger = await prisma.inventoryTransaction.findMany({
      where: { variantId: { in: product.variants.map((variant: { id: string }) => variant.id) } },
      orderBy: { onHandDelta: 'asc' },
    });
    expect(ledger.map((row) => row.onHandDelta)).toEqual([4, 10]);
  });

  it('gives a second product with the same name its own slug', async () => {
    await createProductOrThrow(app.api, token, productPayload(clothing.id, brand.id));
    const second = await createProductOrThrow(app.api, token, productPayload(clothing.id, brand.id));

    expect(second.slug).toBe('تيشيرت-قطن-أساسي-2');
  });

  it('rejects a variant that does not name every option', async () => {
    const response = await createProduct(
      app.api,
      token,
      productPayload(clothing.id, brand.id, {
        options: [
          { name: 'اللون', values: ['أحمر'] },
          { name: 'المقاس', values: ['M'] },
        ],
        variants: [{ sku: 'MISSING-1', price: 100, optionValues: { اللون: 'أحمر' } }],
      }),
    );

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_FAILED');
    expect(JSON.stringify(response.body.error.details)).toContain('المقاس');
  });

  it('rejects a value the product does not declare', async () => {
    const response = await createProduct(
      app.api,
      token,
      productPayload(clothing.id, brand.id, {
        variants: [{ sku: 'BAD-VALUE', price: 100, optionValues: { اللون: 'أخضر' } }],
      }),
    );

    expect(response.status).toBe(422);
    expect(await prisma.product.count()).toBe(0);
  });

  it('rejects the same combination twice in one request', async () => {
    const response = await createProduct(
      app.api,
      token,
      productPayload(clothing.id, brand.id, {
        variants: [
          { sku: 'DUP-1', price: 100, optionValues: { اللون: 'أحمر' } },
          { sku: 'DUP-2', price: 120, optionValues: { اللون: 'أحمر' } },
        ],
      }),
    );

    expect(response.status).toBe(422);
    expect(await prisma.product.count()).toBe(0);
  });

  it('rejects a sale price above the price', async () => {
    const response = await createProduct(
      app.api,
      token,
      productPayload(clothing.id, brand.id, {
        variants: [{ sku: 'SALE-BAD', price: 100, salePrice: 150, optionValues: { اللون: 'أحمر' } }],
      }),
    );

    expect(response.status).toBe(422);
  });

  it('rejects a sku that is already taken', async () => {
    const payload = productPayload(clothing.id, brand.id);
    await createProductOrThrow(app.api, token, payload);
    const response = await createProduct(app.api, token, { ...payload, name: 'منتج تاني' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('SKU_TAKEN');
  });

  it('rejects an unknown category instead of writing a broken row', async () => {
    const response = await createProduct(
      app.api,
      token,
      productPayload('11111111-1111-1111-1111-111111111111', brand.id),
    );

    expect(response.status).toBe(422);
    expect(await prisma.product.count()).toBe(0);
  });

  it('rejects a body that is missing the description', async () => {
    const payload = productPayload(clothing.id, brand.id) as Record<string, unknown>;
    delete payload.description;

    const response = await app.api
      .post('/api/v1/admin/products')
      .set('Authorization', `Bearer ${token}`)
      .send(payload);

    expect(response.status).toBe(422);
    expect(JSON.stringify(response.body.error.details)).toContain('body.description');
  });
});

describe('variants and stock', () => {
  it('adds a variant later and refuses the same combination again', async () => {
    const product = await createProductOrThrow(
      app.api,
      token,
      productPayload(clothing.id, brand.id, {
        options: [{ name: 'اللون', values: ['أحمر', 'أزرق'] }],
        variants: [{ sku: 'LATER-1', price: 500, stockOnHand: 2, optionValues: { اللون: 'أحمر' } }],
      }),
    );

    const added = await auth(app.api.post(`/api/v1/admin/products/${product.id}/variants`)).send({
      sku: 'LATER-2',
      price: 600,
      stockOnHand: 5,
      optionValues: { اللون: 'أزرق' },
    });
    const duplicate = await auth(app.api.post(`/api/v1/admin/products/${product.id}/variants`)).send({
      sku: 'LATER-3',
      price: 700,
      optionValues: { اللون: 'أزرق' },
    });

    expect(added.status).toBe(201);
    expect(added.body.variant).toMatchObject({ sku: 'LATER-2', label: 'أزرق', stockOnHand: 5 });
    expect(added.body.product.price).toMatchObject({ min: '500.00', max: '600.00' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('VARIANT_EXISTS');
  });

  it('refreshes the product price range when a variant price changes', async () => {
    const product = await createProductOrThrow(app.api, token, productPayload(clothing.id, brand.id));
    const red = product.variants[0];

    const response = await auth(
      app.api.patch(`/api/v1/admin/products/${product.id}/variants/${red.id}`),
    ).send({ price: 900 });

    expect(response.status).toBe(200);
    expect(response.body.product.price).toMatchObject({ min: '550.00', max: '900.00' });
  });

  it('records every stock change as a movement and refuses to go negative', async () => {
    const product = await createProductOrThrow(app.api, token, productPayload(clothing.id, brand.id));
    const red = product.variants[0];
    const url = `/api/v1/admin/products/${product.id}/variants/${red.id}/stock`;

    const removed = await auth(app.api.post(url)).send({ delta: -3, reason: 'تالف' });
    const tooMany = await auth(app.api.post(url)).send({ delta: -100 });
    const zero = await auth(app.api.post(url)).send({ delta: 0 });

    expect(removed.status).toBe(200);
    expect(removed.body.variant.stockOnHand).toBe(7);
    expect(tooMany.status).toBe(409);
    expect(tooMany.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect(zero.status).toBe(422);

    const movements = await prisma.inventoryTransaction.findMany({
      where: { variantId: red.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(movements.map((row) => row.onHandDelta)).toEqual([10, -3]);
  });

  it('protects stock that is already reserved', async () => {
    const product = await createProductOrThrow(app.api, token, productPayload(clothing.id, brand.id));
    const red = product.variants[0];
    await prisma.productVariant.update({ where: { id: red.id }, data: { stockReserved: 8 } });

    const response = await auth(
      app.api.post(`/api/v1/admin/products/${product.id}/variants/${red.id}/stock`),
    ).send({ delta: -5 });

    expect(response.status).toBe(409);
    expect(response.body.error.message).toContain('8');
  });
});

describe('options', () => {
  it('adds a value but refuses to drop one a variant uses', async () => {
    const product = await createProductOrThrow(app.api, token, productPayload(clothing.id, brand.id));
    const url = `/api/v1/admin/products/${product.id}/options`;

    const blocked = await auth(app.api.put(url)).send({
      options: [{ name: 'اللون', values: ['أحمر'] }],
    });
    const extended = await auth(app.api.put(url)).send({
      options: [{ name: 'اللون', values: ['أحمر', 'أزرق', 'أخضر'] }],
    });

    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('OPTION_IN_USE');
    expect(extended.status).toBe(200);
    expect(extended.body.product.options).toEqual([
      { name: 'اللون', values: ['أحمر', 'أزرق', 'أخضر'] },
    ]);
  });
});

describe('images', () => {
  it('stores an uploaded image, serves it and reports its real size', async () => {
    const product = await createProductOrThrow(app.api, token, productPayload(clothing.id, brand.id));

    const response = await auth(app.api.post(`/api/v1/admin/products/${product.id}/images`)).attach(
      'images',
      SAMPLE_PNG,
      { filename: 'tee.png', contentType: 'image/png' },
    );

    expect(response.status).toBe(201);
    const image = response.body.product.images[0];
    expect(image).toMatchObject({ width: 800, height: 800, position: 0, alt: 'تيشيرت قطن أساسي' });
    expect(image.url).toMatch(/^\/uploads\/products\/[0-9a-f-]+\/[0-9a-f-]+\.png$/);

    const served = await app.api.get(image.url);
    expect(served.status).toBe(200);
    expect(served.headers['content-type']).toContain('image/png');

    const onDisk = path.join(app.imageStorage.rootDir, image.url.replace('/uploads/', ''));
    expect(existsSync(onDisk)).toBe(true);
  });

  it('shows the first image on the storefront card', async () => {
    const product = await createProductOrThrow(app.api, token, productPayload(clothing.id, brand.id));
    await auth(app.api.post(`/api/v1/admin/products/${product.id}/images`)).attach(
      'images',
      SAMPLE_PNG,
      { filename: 'tee.png', contentType: 'image/png' },
    );

    const card = (await app.api.get('/api/v1/products')).body.items[0];
    expect(card.primaryImage).toMatchObject({ width: 800, height: 800 });
  });

  it('refuses a file that is not an image, whatever it is called', async () => {
    const product = await createProductOrThrow(app.api, token, productPayload(clothing.id, brand.id));

    const response = await auth(app.api.post(`/api/v1/admin/products/${product.id}/images`)).attach(
      'images',
      Buffer.from('this is not an image at all'),
      { filename: 'fake.png', contentType: 'image/png' },
    );

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('UNSUPPORTED_IMAGE_TYPE');
    expect(response.body.product).toBeUndefined();
  });

  it('refuses a file type it does not accept before reading it', async () => {
    const product = await createProductOrThrow(app.api, token, productPayload(clothing.id, brand.id));

    const response = await auth(app.api.post(`/api/v1/admin/products/${product.id}/images`)).attach(
      'images',
      Buffer.from('%PDF-1.4'),
      { filename: 'doc.pdf', contentType: 'application/pdf' },
    );

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('UNSUPPORTED_IMAGE_TYPE');
  });

  it('refuses an image above the configured size', async () => {
    const smallLimitApp = createTestApp({ MAX_UPLOAD_MB: '1' });
    const product = await createProductOrThrow(app.api, token, productPayload(clothing.id, brand.id));

    const response = await smallLimitApp.api
      .post(`/api/v1/admin/products/${product.id}/images`)
      .set('Authorization', `Bearer ${token}`)
      .attach('images', Buffer.alloc(1_200_000, 7), { filename: 'big.png', contentType: 'image/png' });

    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe('IMAGE_TOO_LARGE');
  });

  it('reorders only when every image is named exactly once', async () => {
    const product = await createProductOrThrow(app.api, token, productPayload(clothing.id, brand.id));
    const uploaded = await auth(
      app.api.post(`/api/v1/admin/products/${product.id}/images`),
    ).attach('images', SAMPLE_PNG, { filename: 'a.png', contentType: 'image/png' });
    const first = uploaded.body.product.images[0];

    const second = await auth(app.api.post(`/api/v1/admin/products/${product.id}/images`)).attach(
      'images',
      SAMPLE_PNG,
      { filename: 'b.png', contentType: 'image/png' },
    );
    const images = second.body.product.images;
    expect(images).toHaveLength(2);

    const incomplete = await auth(
      app.api.patch(`/api/v1/admin/products/${product.id}/images/order`),
    ).send({ imageIds: [images[1].id] });
    const reordered = await auth(
      app.api.patch(`/api/v1/admin/products/${product.id}/images/order`),
    ).send({ imageIds: [images[1].id, images[0].id] });

    expect(incomplete.status).toBe(422);
    expect(incomplete.body.error.code).toBe('INVALID_IMAGE_ORDER');
    expect(reordered.status).toBe(200);
    expect(reordered.body.product.images.map((image: { id: string }) => image.id)).toEqual([
      images[1].id,
      first.id,
    ]);
    expect(reordered.body.product.images.map((image: { position: number }) => image.position)).toEqual([0, 1]);
  });

  it('deletes the row and the file together', async () => {
    const product = await createProductOrThrow(app.api, token, productPayload(clothing.id, brand.id));
    const uploaded = await auth(
      app.api.post(`/api/v1/admin/products/${product.id}/images`),
    ).attach('images', SAMPLE_PNG, { filename: 'a.png', contentType: 'image/png' });
    const image = uploaded.body.product.images[0];
    const onDisk = path.join(app.imageStorage.rootDir, image.url.replace('/uploads/', ''));

    const response = await auth(
      app.api.delete(`/api/v1/admin/products/${product.id}/images/${image.id}`),
    );

    expect(response.status).toBe(200);
    expect(response.body.product.images).toEqual([]);
    expect(existsSync(onDisk)).toBe(false);
  });
});

describe('product lifecycle', () => {
  it('archives a product instead of deleting it', async () => {
    const product = await createProductOrThrow(app.api, token, productPayload(clothing.id, brand.id));

    const archived = await auth(app.api.delete(`/api/v1/admin/products/${product.id}`));
    const publicList = await app.api.get('/api/v1/products');
    const adminList = await auth(app.api.get('/api/v1/admin/products?status=ARCHIVED'));

    expect(archived.status).toBe(200);
    expect(archived.body.product.status).toBe('ARCHIVED');
    expect(publicList.body.total).toBe(0);
    expect(adminList.body.items).toHaveLength(1);
    expect(await prisma.product.count()).toBe(1);
  });

  it('lets the admin see drafts the storefront hides', async () => {
    await createProductOrThrow(app.api, token, productPayload(clothing.id, brand.id, { status: 'DRAFT' }));

    const drafts = await auth(app.api.get('/api/v1/admin/products?status=DRAFT'));

    expect(drafts.body.items).toHaveLength(1);
    expect(drafts.body.items[0].status).toBe('DRAFT');
  });

  it('answers 404 for a product id that does not exist', async () => {
    const response = await auth(
      app.api.patch('/api/v1/admin/products/22222222-2222-2222-2222-222222222222'),
    ).send({ name: 'لا يوجد' });

    expect(response.status).toBe(404);
  });
});
