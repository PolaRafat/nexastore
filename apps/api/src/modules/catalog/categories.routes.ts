import { Router } from 'express';
import { validate, validatedParams } from '../../middleware/validate.js';
import { slugParamSchema } from './catalog.validators.js';
import type { CategoriesService } from './categories.service.js';

export function createCategoriesRouter(deps: { service: CategoriesService }): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    res.status(200).json({ items: await deps.service.list() });
  });

  router.get('/:slug', validate({ params: slugParamSchema }), async (_req, res) => {
    const { slug } = validatedParams<{ slug: string }>(res);
    res.status(200).json({ category: await deps.service.getBySlug(slug) });
  });

  return router;
}
