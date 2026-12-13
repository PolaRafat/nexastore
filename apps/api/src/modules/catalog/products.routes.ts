import { Router } from 'express';
import { validate, validatedParams, validatedQuery } from '../../middleware/validate.js';
import {
  productListQuerySchema,
  shortListQuerySchema,
  slugParamSchema,
  type ProductListQueryInput,
} from './catalog.validators.js';
import type { ProductsService } from './products.service.js';

type ShortListQuery = { limit: number };
type SlugParams = { slug: string };

export function createProductsRouter(deps: { service: ProductsService }): Router {
  const { service } = deps;
  const router = Router();

  router.get('/', validate({ query: productListQuerySchema }), async (_req, res) => {
    const query = validatedQuery<ProductListQueryInput>(res);
    res.status(200).json(await service.list(query));
  });

  // Fixed paths first: otherwise "/featured" would be read as a product slug.
  router.get('/featured', validate({ query: shortListQuerySchema }), async (_req, res) => {
    const { limit } = validatedQuery<ShortListQuery>(res);
    res.status(200).json({ items: await service.listFeatured(limit) });
  });

  router.get('/best-sellers', validate({ query: shortListQuerySchema }), async (_req, res) => {
    const { limit } = validatedQuery<ShortListQuery>(res);
    res.status(200).json({ items: await service.listBestSellers(limit) });
  });

  router.get('/:slug', validate({ params: slugParamSchema }), async (_req, res) => {
    const { slug } = validatedParams<SlugParams>(res);
    res.status(200).json({ product: await service.getBySlug(slug) });
  });

  router.get(
    '/:slug/related',
    validate({ params: slugParamSchema, query: shortListQuerySchema }),
    async (_req, res) => {
      const { slug } = validatedParams<SlugParams>(res);
      const { limit } = validatedQuery<ShortListQuery>(res);
      res.status(200).json({ items: await service.listRelated(slug, limit) });
    },
  );

  return router;
}
