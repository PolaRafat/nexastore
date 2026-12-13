import { Router } from 'express';
import { validate, validatedBody, validatedParams } from '../../middleware/validate.js';
import { idParamSchema } from '../catalog/catalog.validators.js';
import type { CategoriesService } from '../catalog/categories.service.js';
import {
  categoryBodySchema,
  updateCategoryBodySchema,
  type CategoryInput,
  type UpdateCategoryInput,
} from './admin.validators.js';

export function createAdminCategoriesRouter(deps: { service: CategoriesService }): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    res.status(200).json({ items: await deps.service.list({ includeInactive: true }) });
  });

  router.post('/', validate({ body: categoryBodySchema }), async (_req, res) => {
    const input = validatedBody<CategoryInput>(res);
    res.status(201).json({ category: await deps.service.create(input) });
  });

  router.patch(
    '/:id',
    validate({ params: idParamSchema, body: updateCategoryBodySchema }),
    async (_req, res) => {
      const { id } = validatedParams<{ id: string }>(res);
      const input = validatedBody<UpdateCategoryInput>(res);
      res.status(200).json({ category: await deps.service.update(id, input) });
    },
  );

  router.delete('/:id', validate({ params: idParamSchema }), async (_req, res) => {
    const { id } = validatedParams<{ id: string }>(res);
    res.status(200).json({ category: await deps.service.deactivate(id) });
  });

  return router;
}
