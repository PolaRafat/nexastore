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

const app = createTestApp();

let token = '';
let clothing: Category;
let shoes: Category;
let oryx: Brand;

beforeEach(async () => {
  await resetDatabase();
  token = await signInAsAdmin(app.api);
  clothing = await createCategory(app.api, token, { name: 'ملابس', slug: 'clothing' });
  shoes = await createCategory(app.api, token, { name: 'أحذية', slug: 'shoes' });
  oryx = await createBrand(app.api, token, { name: 'أوريكس', slug: 'oryx' });
});

afterAll(async () => {
  await prisma.$disconnect();
});

function getProducts(query = '') {
  return app.api.get(`/api/v1/products${query}`);
}

describe('GET /api/v1/products', () => {
  it('lists only products that are on sale', async () => {
    await createProductOrThrow(app.api, token, productPayload(clothing.id, oryx.id, { name: 'ظاهر' }));
    await createProductOrThrow(
      app.api,
      token,
      productPayload(clothing.id, oryx.id, { name: 'مسودة', status: 'DRAFT' }),
    );

    const response = await getProducts();

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ page: 1, limit: 20, total: 1, totalPages: 1 });
    expect(response.body.items).toHaveLength(1);
    expect(response.body.items[0].name).toBe('ظاهر');
  });

  it('returns a card with prices as strings and no variant list', async () => {
    const product = await createProductOrThrow(app.api, token, productPayload(clothing.id, oryx.id));

    const card = (await getProducts()).body.items[0];

    expect(card).toMatchObject({
      id: product.id,
      slug: product.slug,
      category: { slug: 'clothing' },
      brand: { slug: 'oryx' },
      price: { currency: 'EGP', min: '500.00', max: '550.00', onSale: false },
      rating: { average: '0.00', count: 0 },
      inStock: true,
      primaryImage: null,
    });
    expect(card).not.toHaveProperty('variants');
  });

  it('flags a product whose cheapest variant is discounted', async () => {
    await createProductOrThrow(
      app.api,
      token,
      productPayload(clothing.id, oryx.id, {
        variants: [
          { sku: 'SALE-1', price: 500, salePrice: 400, stockOnHand: 3, optionValues: { اللون: 'أحمر' } },
          { sku: 'SALE-2', price: 550, stockOnHand: 3, optionValues: { اللون: 'أزرق' } },
        ],
      }),
    );

    const card = (await getProducts()).body.items[0];
    expect(card.price).toMatchObject({ min: '400.00', max: '550.00', onSale: true });
  });

  it('filters by category and by brand slug', async () => {
    await createProductOrThrow(app.api, token, productPayload(clothing.id, oryx.id, { name: 'تيشيرت' }));
    await createProductOrThrow(app.api, token, productPayload(shoes.id, oryx.id, { name: 'سنيكرز' }));

    const clothes = await getProducts('?category=clothing');
    const shoe = await getProducts('?category=shoes');
    const brand = await getProducts('?brand=oryx');

    expect(clothes.body.items.map((item: { name: string }) => item.name)).toEqual(['تيشيرت']);
    expect(shoe.body.items.map((item: { name: string }) => item.name)).toEqual(['سنيكرز']);
    expect(brand.body.total).toBe(2);
  });

  it('matches a price range that overlaps the product range', async () => {
    await createProductOrThrow(app.api, token, productPayload(clothing.id, oryx.id, { name: 'رخيص' }));

    const cheap = await getProducts('?minPrice=100&maxPrice=520');
    const expensive = await getProducts('?minPrice=1000&maxPrice=2000');

    expect(cheap.body.total).toBe(1);
    expect(expensive.body.total).toBe(0);
  });

  it('searches the name, the description and the sku', async () => {
    const payload = productPayload(clothing.id, oryx.id, { name: 'هودي واسع' });
    await createProductOrThrow(app.api, token, payload);

    expect((await getProducts('?q=هودي')).body.total).toBe(1);
    expect((await getProducts('?q=مستقيمة')).body.total).toBe(1);
    expect((await getProducts(`?q=${payload.variants[0]!.sku}`)).body.total).toBe(1);
    expect((await getProducts('?q=لا-يوجد-هذا')).body.total).toBe(0);
  });

  it('sorts by price in both directions', async () => {
    await createProductOrThrow(app.api, token, productPayload(clothing.id, oryx.id, { name: 'غالي' }));
    await createProductOrThrow(
      app.api,
      token,
      productPayload(clothing.id, oryx.id, {
        name: 'رخيص',
        variants: [
          { sku: 'CHEAP-1', price: 100, stockOnHand: 1, optionValues: { اللون: 'أحمر' } },
          { sku: 'CHEAP-2', price: 120, stockOnHand: 1, optionValues: { اللون: 'أزرق' } },
        ],
      }),
    );

    const ascending = await getProducts('?sort=price_asc');
    const descending = await getProducts('?sort=price_desc');

    expect(ascending.body.items.map((item: { name: string }) => item.name)).toEqual(['رخيص', 'غالي']);
    expect(descending.body.items.map((item: { name: string }) => item.name)).toEqual(['غالي', 'رخيص']);
  });

  it('pages without repeating or skipping a product', async () => {
    for (const name of ['أول', 'تاني', 'تالت']) {
      await createProductOrThrow(app.api, token, productPayload(clothing.id, oryx.id, { name }));
    }

    const first = await getProducts('?limit=2&page=1');
    const second = await getProducts('?limit=2&page=2');
    const ids = [...first.body.items, ...second.body.items].map((item: { id: string }) => item.id);

    expect(first.body).toMatchObject({ total: 3, totalPages: 2 });
    expect(first.body.items).toHaveLength(2);
    expect(second.body.items).toHaveLength(1);
    expect(new Set(ids).size).toBe(3);
  });

  it('can leave out what is out of stock', async () => {
    await createProductOrThrow(app.api, token, productPayload(clothing.id, oryx.id, { name: 'متوفر' }));
    await createProductOrThrow(
      app.api,
      token,
      productPayload(clothing.id, oryx.id, {
        name: 'خلص',
        variants: [
          { sku: 'OUT-1', price: 100, stockOnHand: 0, optionValues: { اللون: 'أحمر' } },
          { sku: 'OUT-2', price: 110, stockOnHand: 0, optionValues: { اللون: 'أزرق' } },
        ],
      }),
    );

    const all = await getProducts();
    const inStock = await getProducts('?inStock=true');

    expect(all.body.total).toBe(2);
    expect(inStock.body.items.map((item: { name: string }) => item.name)).toEqual(['متوفر']);
  });

  it('filters by rating', async () => {
    const rated = await createProductOrThrow(app.api, token, productPayload(clothing.id, oryx.id, { name: 'مقيّم' }));
    await createProductOrThrow(app.api, token, productPayload(clothing.id, oryx.id, { name: 'بدون تقييم' }));
    await prisma.product.update({
      where: { id: rated.id },
      data: { ratingAvg: 4.5, reviewCount: 3 },
    });

    const response = await getProducts('?minRating=4');
    expect(response.body.items.map((item: { name: string }) => item.name)).toEqual(['مقيّم']);
  });

  it('rejects a sort key it does not know instead of guessing', async () => {
    const response = await getProducts('?sort=cheapest');

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('rejects a limit above the cap', async () => {
    const response = await getProducts('?limit=500');
    expect(response.status).toBe(422);
  });
});

describe('GET /api/v1/products/:slug', () => {
  it('returns the options and every variant with a readable label', async () => {
    const product = await createProductOrThrow(app.api, token, productPayload(clothing.id, oryx.id));

    const response = await app.api.get(`/api/v1/products/${product.slug}`);

    expect(response.status).toBe(200);
    expect(response.body.product).toMatchObject({
      id: product.id,
      description: expect.stringContaining('تيشيرت'),
      options: [{ name: 'اللون', values: ['أحمر', 'أزرق'] }],
      images: [],
    });
    expect(response.body.product.variants).toHaveLength(2);
    expect(response.body.product.variants[0]).toMatchObject({
      label: 'أحمر',
      price: '500.00',
      effectivePrice: '500.00',
      stockOnHand: 10,
      available: 10,
      inStock: true,
    });
    expect(response.body.product.variants[1].label).toBe('أزرق');
  });

  it('answers 404 for a draft, so an unpublished product is not discoverable', async () => {
    const product = await createProductOrThrow(
      app.api,
      token,
      productPayload(clothing.id, oryx.id, { status: 'DRAFT' }),
    );

    const response = await app.api.get(`/api/v1/products/${product.slug}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });
});

describe('short lists', () => {
  it('returns the featured products only', async () => {
    await createProductOrThrow(app.api, token, productPayload(clothing.id, oryx.id, { name: 'مميز', isFeatured: true }));
    await createProductOrThrow(app.api, token, productPayload(clothing.id, oryx.id, { name: 'عادي' }));

    const response = await app.api.get('/api/v1/products/featured');

    expect(response.status).toBe(200);
    expect(response.body.items.map((item: { name: string }) => item.name)).toEqual(['مميز']);
  });

  it('orders best sellers by units sold', async () => {
    const slow = await createProductOrThrow(app.api, token, productPayload(clothing.id, oryx.id, { name: 'بطيء' }));
    const fast = await createProductOrThrow(app.api, token, productPayload(clothing.id, oryx.id, { name: 'سريع' }));
    await prisma.product.update({ where: { id: fast.id }, data: { unitsSold: 40 } });
    await prisma.product.update({ where: { id: slow.id }, data: { unitsSold: 2 } });

    const response = await app.api.get('/api/v1/products/best-sellers?limit=5');

    expect(response.body.items.map((item: { name: string }) => item.name)).toEqual(['سريع', 'بطيء']);
  });

  it('suggests products from the same category, never the product itself', async () => {
    const current = await createProductOrThrow(app.api, token, productPayload(clothing.id, oryx.id, { name: 'الحالي' }));
    await createProductOrThrow(app.api, token, productPayload(clothing.id, oryx.id, { name: 'نفس القسم' }));
    await createProductOrThrow(app.api, token, productPayload(shoes.id, oryx.id, { name: 'قسم تاني' }));

    const response = await app.api.get(`/api/v1/products/${current.slug}/related`);

    expect(response.status).toBe(200);
    expect(response.body.items.map((item: { name: string }) => item.name)).toEqual(['نفس القسم']);
  });
});

describe('GET /api/v1/categories and /api/v1/brands', () => {
  it('lists the active categories with how many products each holds', async () => {
    await createProductOrThrow(app.api, token, productPayload(clothing.id, oryx.id));

    const response = await app.api.get('/api/v1/categories');

    expect(response.status).toBe(200);
    const clothes = response.body.items.find((item: { slug: string }) => item.slug === 'clothing');
    expect(clothes).toMatchObject({ name: 'ملابس', productCount: 1, isActive: true });
  });

  it('hides a deactivated category from the storefront but keeps it for the admin', async () => {
    await app.api
      .delete(`/api/v1/admin/categories/${shoes.id}`)
      .set('Authorization', `Bearer ${token}`);

    const publicList = await app.api.get('/api/v1/categories');
    const adminList = await app.api
      .get('/api/v1/admin/categories')
      .set('Authorization', `Bearer ${token}`);

    expect(publicList.body.items.map((item: { slug: string }) => item.slug)).toEqual(['clothing']);
    expect(adminList.body.items).toHaveLength(2);
  });

  it('returns one brand by slug and 404s for an unknown one', async () => {
    const found = await app.api.get('/api/v1/brands/oryx');
    const missing = await app.api.get('/api/v1/brands/nope');

    expect(found.body.brand).toMatchObject({ name: 'أوريكس', slug: 'oryx' });
    expect(missing.status).toBe(404);
  });
});
