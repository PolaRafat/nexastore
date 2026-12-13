import { Router } from 'express';
import { validate, validatedBody, validatedParams } from '../../middleware/validate.js';
import { idParamSchema } from '../catalog/catalog.validators.js';
import type { BrandsService } from '../catalog/brands.service.js';
import {
  brandBodySchema,
  updateBrandBodySchema,
  type BrandInput,
  type UpdateBrandInput,
} from './admin.validators.js';

export function createAdminBrandsRouter(deps: { service: BrandsService }): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    res.status(200).json({ items: await deps.service.list({ includeInactive: true }) });
  });

  router.post('/', validate({ body: brandBodySchema }), async (_req, res) => {
    const input = validatedBody<BrandInput>(res);
    res.status(201).json({ brand: await deps.service.create(input) });
  });

  router.patch(
    '/:id',
    validate({ params: idParamSchema, body: updateBrandBodySchema }),
    async (_req, res) => {
      const { id } = validatedParams<{ id: string }>(res);
      const input = validatedBody<UpdateBrandInput>(res);
      res.status(200).json({ brand: await deps.service.update(id, input) });
    },
  );

  router.delete('/:id', validate({ params: idParamSchema }), async (_req, res) => {
    const { id } = validatedParams<{ id: string }>(res);
    res.status(200).json({ brand: await deps.service.deactivate(id) });
  });

  return router;
}
