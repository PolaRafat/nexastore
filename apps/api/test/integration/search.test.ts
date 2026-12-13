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
import { normalizeArabic } from '../../src/shared/arabic.js';

const app = createTestApp();

let token = '';
let clothing: Category;
let oryx: Brand;

beforeEach(async () => {
  await resetDatabase();
  token = await signInAsAdmin(app.api);
  clothing = await createCategory(app.api, token, { name: 'ملابس', slug: 'clothing' });
  oryx = await createBrand(app.api, token, { name: 'أوريكس', slug: 'oryx' });
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function create(name: string, sku: string) {
  return createProductOrThrow(
    app.api,
    token,
    productPayload(clothing.id, oryx.id, {
      name,
      sku,
      variants: [
        { sku: `${sku}-RED`, price: 500, stockOnHand: 5, optionValues: { اللون: 'أحمر' } },
        { sku: `${sku}-BLUE`, price: 550, stockOnHand: 5, optionValues: { اللون: 'أزرق' } },
      ],
    }),
  );
}

async function search(term: string): Promise<string[]> {
  const response = await app.api.get('/api/v1/products').query({ q: term });
  expect(response.status).toBe(200);
  return response.body.items.map((item: { name: string }) => item.name);
}

describe('Arabic search', () => {
  it('finds a product when the shopper writes alef maqsura instead of ya', async () => {
    await create('هودي واسع بقبعة', 'HOD');
    expect(await search('هودى')).toEqual(['هودي واسع بقبعة']);
  });

  it('finds a product written with a hamza when the shopper types a bare alef', async () => {
    await create('تيشيرت أحمر', 'RED');
    expect(await search('احمر')).toEqual(['تيشيرت أحمر']);
    expect(await search('أحمر')).toEqual(['تيشيرت أحمر']);
  });

  it('treats ta marbuta and ha the same way', async () => {
    await create('شنطة قماش', 'BAG');
    expect(await search('شنطه')).toEqual(['شنطة قماش']);
  });

  it('ignores diacritics and the tatweel', async () => {
    await create('منتج مميز', 'DIA');
    expect(await search('مُنتَج')).toEqual(['منتج مميز']);
    expect(await search('مـنـتـج')).toEqual(['منتج مميز']);
  });

  it('does not care about Latin case', async () => {
    await create('T-Shirt Basic', 'TSH');
    expect(await search('t-shirt')).toEqual(['T-Shirt Basic']);
  });

  it('still matches inside the description and by variant sku', async () => {
    await create('منتج عادي', 'SKU-ABC');
    expect(await search('بقصة مستقيمة')).toEqual(['منتج عادي']);
    expect(await search('SKU-ABC-BLUE')).toEqual(['منتج عادي']);
  });

  it('follows a rename: the new name is found and the old one is not', async () => {
    const product = await create('اسم قديم', 'REN');
    expect(await search('قديم')).toEqual(['اسم قديم']);

    await app.api
      .patch(`/api/v1/admin/products/${product.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'اسم جديد تماما' });

    expect(await search('قديم')).toEqual([]);
    expect(await search('جديد')).toEqual(['اسم جديد تماما']);
  });
});

describe('the folding rules in the database and in the API agree', () => {
  it('produces the same text for the same input', async () => {
    const samples = [
      'هودى واسع',
      'أحمر',
      'إبرة',
      'آلة',
      'شنطة قماش',
      'مُنتَج مميز',
      'T-Shirt ÉTÉ',
      '  مسافات   كتير  ',
      'شاطئ',
      'مؤن',
    ];

    for (const sample of samples) {
      const rows = await prisma.$queryRaw<Array<{ folded: string }>>`
        SELECT nexastore_search_normalize(${sample}) AS folded
      `;
      expect(rows[0]?.folded, sample).toBe(normalizeArabic(sample));
    }
  });
});
