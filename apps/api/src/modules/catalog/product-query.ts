import type { Prisma } from '@prisma/client';

export const PRODUCT_SORT_KEYS = [
  'newest',
  'price_asc',
  'price_desc',
  'rating',
  'best_selling',
  'name',
] as const;

export type ProductSortKey = (typeof PRODUCT_SORT_KEYS)[number];

export type ProductListQuery = {
  q?: string;
  category?: string;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  inStock?: boolean;
  featured?: boolean;
  status?: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  sort: ProductSortKey;
  page: number;
  limit: number;
};

/**
 * The filter a list request turns into. Kept as a pure function so the rules can
 * be tested without a database, and so the storefront and the admin list share
 * exactly one definition of what a filter means.
 */
export function buildProductWhere(
  query: ProductListQuery,
  options: { includeInactive?: boolean } = {},
): Prisma.ProductWhereInput {
  const where: Prisma.ProductWhereInput = {};
  const and: Prisma.ProductWhereInput[] = [];

  // A shopper only ever sees what is on sale. The admin list can ask for one
  // status, or for all of them by leaving status out.
  if (options.includeInactive) {
    if (query.status) where.status = query.status;
  } else {
    where.status = 'ACTIVE';
  }

  if (query.category) and.push({ category: { slug: query.category } });
  if (query.brand) and.push({ brand: { slug: query.brand } });

  if (query.q) {
    const q = query.q;
    and.push({
      OR: [
        { name: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        { sku: { contains: q, mode: 'insensitive' } },
        // A shopper who pastes the sku of one colour should land on the product.
        { variants: { some: { sku: { contains: q, mode: 'insensitive' } } } },
      ],
    });
  }

  // Price is a range on the product (cheapest to dearest variant), so a product
  // matches when its range overlaps the range the shopper asked for.
  if (query.minPrice !== undefined) and.push({ maxPrice: { gte: query.minPrice } });
  if (query.maxPrice !== undefined) and.push({ minPrice: { lte: query.maxPrice } });

  if (query.minRating !== undefined) and.push({ ratingAvg: { gte: query.minRating } });
  if (query.featured) and.push({ isFeatured: true });
  if (query.inStock) {
    and.push({ variants: { some: { isActive: true, stockOnHand: { gt: 0 } } } });
  }

  if (and.length > 0) where.AND = and;
  return where;
}

/**
 * Every sort ends with the id, so two products with the same price or the same
 * creation second cannot swap places between pages of the same listing.
 */
export function buildProductOrderBy(
  sort: ProductSortKey,
): Prisma.ProductOrderByWithRelationInput[] {
  switch (sort) {
    case 'price_asc':
      return [{ minPrice: 'asc' }, { id: 'asc' }];
    case 'price_desc':
      return [{ maxPrice: 'desc' }, { id: 'desc' }];
    case 'rating':
      return [{ ratingAvg: 'desc' }, { reviewCount: 'desc' }, { id: 'desc' }];
    case 'best_selling':
      return [{ unitsSold: 'desc' }, { id: 'desc' }];
    case 'name':
      return [{ name: 'asc' }, { id: 'asc' }];
    case 'newest':
    default:
      return [{ createdAt: 'desc' }, { id: 'desc' }];
  }
}
