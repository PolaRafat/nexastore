import { describe, expect, it } from 'vitest';
import { buildProductOrderBy, buildProductWhere } from '../../src/modules/catalog/product-query.js';
import { buildOptionKey } from '../../src/modules/admin/admin-products.service.js';

const baseQuery = { sort: 'newest' as const, page: 1, limit: 20 };

describe('buildProductWhere', () => {
  it('only shows products on sale to the storefront', () => {
    expect(buildProductWhere(baseQuery)).toEqual({ status: 'ACTIVE' });
  });

  it('lets the admin list ask for one status, or for all of them', () => {
    expect(buildProductWhere({ ...baseQuery, status: 'DRAFT' }, { includeInactive: true })).toEqual({
      status: 'DRAFT',
    });
    expect(buildProductWhere(baseQuery, { includeInactive: true })).toEqual({});
  });

  it('filters by category and brand slug', () => {
    const where = buildProductWhere({ ...baseQuery, category: 'clothing', brand: 'oryx' });
    expect(where.AND).toEqual([{ category: { slug: 'clothing' } }, { brand: { slug: 'oryx' } }]);
  });

  it('matches a price range that overlaps the product range', () => {
    const where = buildProductWhere({ ...baseQuery, minPrice: 100, maxPrice: 200 });
    expect(where.AND).toEqual([{ maxPrice: { gte: 100 } }, { minPrice: { lte: 200 } }]);
  });

  it('searches the folded text with the folded term', () => {
    expect(buildProductWhere({ ...baseQuery, q: 'هودى' }).AND).toEqual([
      { searchText: { contains: 'هودي' } },
    ]);
  });

  it('folds case, hamza and ta marbuta in the term it searches for', () => {
    expect(buildProductWhere({ ...baseQuery, q: 'أحمر' }).AND).toEqual([
      { searchText: { contains: 'احمر' } },
    ]);
    expect(buildProductWhere({ ...baseQuery, q: 'T-Shirt' }).AND).toEqual([
      { searchText: { contains: 't-shirt' } },
    ]);
    expect(buildProductWhere({ ...baseQuery, q: 'شنطـة' }).AND).toEqual([
      { searchText: { contains: 'شنطه' } },
    ]);
  });

  it('does not filter when the term is only diacritics', () => {
    expect(buildProductWhere({ ...baseQuery, q: 'ًٌ' })).toEqual({ status: 'ACTIVE' });
  });

  it('treats in stock as "some active variant has units"', () => {
    const where = buildProductWhere({ ...baseQuery, inStock: true });
    expect(where.AND).toEqual([{ variants: { some: { isActive: true, stockOnHand: { gt: 0 } } } }]);
  });

  it('leaves the filter out when the shopper did not ask for it', () => {
    expect(buildProductWhere({ ...baseQuery, inStock: false })).toEqual({ status: 'ACTIVE' });
  });
});

describe('buildProductOrderBy', () => {
  it('always ends with the id, so pages cannot repeat or skip a row', () => {
    for (const sort of ['newest', 'price_asc', 'price_desc', 'rating', 'best_selling', 'name'] as const) {
      const orderBy = buildProductOrderBy(sort);
      expect(orderBy.at(-1)).toEqual({ id: expect.any(String) });
    }
  });

  it('sorts by price in both directions', () => {
    expect(buildProductOrderBy('price_asc')[0]).toEqual({ minPrice: 'asc' });
    expect(buildProductOrderBy('price_desc')[0]).toEqual({ maxPrice: 'desc' });
  });

  it('falls back to newest for anything unexpected', () => {
    expect(buildProductOrderBy('unknown' as never)[0]).toEqual({ createdAt: 'desc' });
  });
});

describe('buildOptionKey', () => {
  it('gives the same key whatever order the options arrive in', () => {
    expect(buildOptionKey({ المقاس: 'M', اللون: 'أحمر' })).toBe(
      buildOptionKey({ اللون: 'أحمر', المقاس: 'M' }),
    );
  });

  it('reads as name=value pairs joined by a pipe', () => {
    expect(buildOptionKey({ اللون: 'أحمر', المقاس: 'M' })).toBe('اللون=أحمر|المقاس=M');
  });
});
