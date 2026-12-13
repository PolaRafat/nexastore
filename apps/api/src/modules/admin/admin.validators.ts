import { z } from 'zod';
import { productListQuerySchema } from '../catalog/catalog.validators.js';

const trimmed = (min: number, max: number) => z.string().trim().min(min).max(max);

const slug = trimmed(2, 80).regex(
  /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u,
  'Use letters, numbers and single dashes, with no spaces.',
);

/** Money is rounded to piasters here, so 499.999 becomes 500.00 instead of a surprise later. */
const money = z.coerce
  .number()
  .finite()
  .min(0)
  .max(9_999_999)
  .transform((value) => Math.round(value * 100) / 100);

const optionInput = z.object({
  name: trimmed(1, 40),
  values: z.array(trimmed(1, 40)).min(1).max(50),
});

const variantInput = z.object({
  sku: trimmed(2, 60),
  price: money,
  salePrice: money.nullable().optional(),
  stockOnHand: z.coerce.number().int().min(0).max(1_000_000).default(0),
  lowStockThreshold: z.coerce.number().int().min(0).max(10_000).default(5),
  optionValues: z.record(trimmed(1, 40)),
});

const nonEmpty = <T extends z.ZodRawShape>(schema: z.ZodObject<T>) =>
  schema.refine((value) => Object.keys(value).length > 0, {
    message: 'Send at least one field to change.',
  });

export const createProductBodySchema = z.object({
  name: trimmed(2, 120),
  slug: slug.optional(),
  description: trimmed(10, 4000),
  sku: trimmed(2, 60),
  categoryId: z.string().uuid(),
  brandId: z.string().uuid(),
  status: z.enum(['DRAFT', 'ACTIVE']).default('DRAFT'),
  isFeatured: z.boolean().default(false),
  options: z.array(optionInput).max(3).default([]),
  variants: z.array(variantInput).min(1).max(200),
});

export const updateProductBodySchema = nonEmpty(
  z.object({
    name: trimmed(2, 120).optional(),
    slug: slug.optional(),
    description: trimmed(10, 4000).optional(),
    categoryId: z.string().uuid().optional(),
    brandId: z.string().uuid().optional(),
    status: z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED']).optional(),
    isFeatured: z.boolean().optional(),
  }),
);

export const optionSetBodySchema = z.object({
  options: z.array(optionInput).max(3),
});

export const createVariantBodySchema = variantInput;

export const updateVariantBodySchema = nonEmpty(
  z.object({
    price: money.optional(),
    salePrice: money.nullable().optional(),
    isActive: z.boolean().optional(),
    lowStockThreshold: z.coerce.number().int().min(0).max(10_000).optional(),
    imageId: z.string().uuid().nullable().optional(),
    optionValues: z.record(trimmed(1, 40)).optional(),
  }),
);

export const stockAdjustmentBodySchema = z.object({
  delta: z.coerce
    .number()
    .int()
    .min(-1_000_000)
    .max(1_000_000)
    .refine((value) => value !== 0, 'An adjustment of zero changes nothing.'),
  reason: trimmed(2, 200).optional(),
});

export const imageOrderBodySchema = z.object({
  imageIds: z.array(z.string().uuid()).min(1).max(8),
});

export const imageUploadQuerySchema = z.object({
  alt: trimmed(1, 160).optional(),
});

export const categoryBodySchema = z.object({
  name: trimmed(2, 80),
  slug: slug.optional(),
  description: trimmed(1, 500).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const updateCategoryBodySchema = nonEmpty(categoryBodySchema.partial());

export const brandBodySchema = z.object({
  name: trimmed(2, 80),
  slug: slug.optional(),
  isActive: z.boolean().optional(),
});

export const updateBrandBodySchema = nonEmpty(brandBodySchema.partial());

export const adminProductListQuerySchema = productListQuerySchema.extend({
  status: z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED']).optional(),
});

export const productParamsSchema = z.object({ id: z.string().uuid() });

export const variantParamsSchema = z.object({
  id: z.string().uuid(),
  variantId: z.string().uuid(),
});

export const imageParamsSchema = z.object({
  id: z.string().uuid(),
  imageId: z.string().uuid(),
});

export type CreateProductInput = z.infer<typeof createProductBodySchema>;
export type UpdateProductInput = z.infer<typeof updateProductBodySchema>;
export type OptionSetInput = z.infer<typeof optionSetBodySchema>;
export type CreateVariantInput = z.infer<typeof createVariantBodySchema>;
export type UpdateVariantInput = z.infer<typeof updateVariantBodySchema>;
export type StockAdjustmentInput = z.infer<typeof stockAdjustmentBodySchema>;
export type CategoryInput = z.infer<typeof categoryBodySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategoryBodySchema>;
export type BrandInput = z.infer<typeof brandBodySchema>;
export type UpdateBrandInput = z.infer<typeof updateBrandBodySchema>;
