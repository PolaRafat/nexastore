import { z } from 'zod';
import { PRODUCT_SORT_KEYS } from './product-query.js';

const booleanFlag = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true');

/** GET /products and the admin list share this, so both filter the same way. */
export const productListQuerySchema = z.object({
  q: z.string().trim().min(1).max(120).optional(),
  category: z.string().trim().min(1).max(80).optional(),
  brand: z.string().trim().min(1).max(80).optional(),
  minPrice: z.coerce.number().min(0).max(9_999_999).optional(),
  maxPrice: z.coerce.number().min(0).max(9_999_999).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  inStock: booleanFlag.optional(),
  featured: booleanFlag.optional(),
  sort: z.enum(PRODUCT_SORT_KEYS).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(60).default(20),
});

export type ProductListQueryInput = z.infer<typeof productListQuerySchema>;

export const shortListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(60).default(8),
});

export const slugParamSchema = z.object({
  slug: z.string().trim().min(1).max(120),
});

export const idParamSchema = z.object({
  id: z.string().uuid(),
});
