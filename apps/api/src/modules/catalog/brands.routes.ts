import { Router } from 'express';
import { validate, validatedParams } from '../../middleware/validate.js';
import { slugParamSchema } from './catalog.validators.js';
import type { BrandsService } from './brands.service.js';

export function createBrandsRouter(deps: { service: BrandsService }): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    res.status(200).json({ items: await deps.service.list() });
  });

  router.get('/:slug', validate({ params: slugParamSchema }), async (_req, res) => {
    const { slug } = validatedParams<{ slug: string }>(res);
    res.status(200).json({ brand: await deps.service.getBySlug(slug) });
  });

  return router;
}
