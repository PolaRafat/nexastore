import { Router } from 'express';
import { validate, validatedBody, validatedParams, validatedQuery } from '../../middleware/validate.js';
import { AppError } from '../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../shared/errors/error-codes.js';
import type { ProductListQueryInput } from '../catalog/catalog.validators.js';
import type { ProductsService } from '../catalog/products.service.js';
import { MAX_IMAGES_PER_REQUEST, type createImageUpload } from './image-upload.js';
import {
  adminProductListQuerySchema,
  createProductBodySchema,
  createVariantBodySchema,
  imageOrderBodySchema,
  imageParamsSchema,
  imageUploadQuerySchema,
  optionSetBodySchema,
  productParamsSchema,
  stockAdjustmentBodySchema,
  updateProductBodySchema,
  updateVariantBodySchema,
  variantParamsSchema,
  type CreateProductInput,
  type CreateVariantInput,
  type OptionSetInput,
  type StockAdjustmentInput,
  type UpdateProductInput,
  type UpdateVariantInput,
} from './admin.validators.js';
import type { AdminProductsService } from './admin-products.service.js';

type IdParams = { id: string };
type VariantParams = { id: string; variantId: string };
type ImageParams = { id: string; imageId: string };
type AdminListQuery = ProductListQueryInput & { status?: 'DRAFT' | 'ACTIVE' | 'ARCHIVED' };

export function createAdminProductsRouter(deps: {
  service: AdminProductsService;
  products: ProductsService;
  upload: ReturnType<typeof createImageUpload>;
}): Router {
  const { service, products, upload } = deps;
  const router = Router();

  /** The admin list is the storefront list plus the rows a shopper must not see. */
  router.get('/', validate({ query: adminProductListQuerySchema }), async (_req, res) => {
    const query = validatedQuery<AdminListQuery>(res);
    res.status(200).json(await products.list(query, { includeInactive: true }));
  });

  router.post('/', validate({ body: createProductBodySchema }), async (_req, res) => {
    const input = validatedBody<CreateProductInput>(res);
    res.status(201).json({ product: await service.createProduct(input) });
  });

  router.get('/:id', validate({ params: productParamsSchema }), async (_req, res) => {
    const { id } = validatedParams<IdParams>(res);
    res.status(200).json({ product: await products.getById(id) });
  });

  router.patch(
    '/:id',
    validate({ params: productParamsSchema, body: updateProductBodySchema }),
    async (_req, res) => {
      const { id } = validatedParams<IdParams>(res);
      const input = validatedBody<UpdateProductInput>(res);
      res.status(200).json({ product: await service.updateProduct(id, input) });
    },
  );

  // DELETE archives: order items point at products, so the row has to stay.
  router.delete('/:id', validate({ params: productParamsSchema }), async (_req, res) => {
    const { id } = validatedParams<IdParams>(res);
    res.status(200).json({ product: await service.archiveProduct(id) });
  });

  router.put(
    '/:id/options',
    validate({ params: productParamsSchema, body: optionSetBodySchema }),
    async (_req, res) => {
      const { id } = validatedParams<IdParams>(res);
      const input = validatedBody<OptionSetInput>(res);
      res.status(200).json({ product: await service.replaceOptions(id, input) });
    },
  );

  router.post(
    '/:id/variants',
    validate({ params: productParamsSchema, body: createVariantBodySchema }),
    async (_req, res) => {
      const { id } = validatedParams<IdParams>(res);
      const input = validatedBody<CreateVariantInput>(res);
      res.status(201).json(await service.createVariant(id, input));
    },
  );

  router.patch(
    '/:id/variants/:variantId',
    validate({ params: variantParamsSchema, body: updateVariantBodySchema }),
    async (_req, res) => {
      const { id, variantId } = validatedParams<VariantParams>(res);
      const input = validatedBody<UpdateVariantInput>(res);
      res.status(200).json(await service.updateVariant(id, variantId, input));
    },
  );

  router.post(
    '/:id/variants/:variantId/stock',
    validate({ params: variantParamsSchema, body: stockAdjustmentBodySchema }),
    async (_req, res) => {
      const { id, variantId } = validatedParams<VariantParams>(res);
      const input = validatedBody<StockAdjustmentInput>(res);
      res.status(200).json(await service.adjustStock(id, variantId, input));
    },
  );

  router.post(
    '/:id/images',
    validate({ params: productParamsSchema, query: imageUploadQuerySchema }),
    upload.array('images', MAX_IMAGES_PER_REQUEST),
    async (req, res) => {
      const { id } = validatedParams<IdParams>(res);
      const { alt } = validatedQuery<{ alt?: string }>(res);
      const files = (req.files ?? []) as Express.Multer.File[];

      if (files.length === 0) {
        throw AppError.unprocessable('Attach at least one image in the "images" field.');
      }

      res.status(201).json({ product: await service.addImages(id, files, alt) });
    },
  );

  router.patch(
    '/:id/images/order',
    validate({ params: productParamsSchema, body: imageOrderBodySchema }),
    async (_req, res) => {
      const { id } = validatedParams<IdParams>(res);
      const { imageIds } = validatedBody<{ imageIds: string[] }>(res);
      res.status(200).json({ product: await service.reorderImages(id, imageIds) });
    },
  );

  router.delete(
    '/:id/images/:imageId',
    validate({ params: imageParamsSchema }),
    async (_req, res) => {
      const { id, imageId } = validatedParams<ImageParams>(res);
      res.status(200).json({ product: await service.deleteImage(id, imageId) });
    },
  );

  return router;
}
