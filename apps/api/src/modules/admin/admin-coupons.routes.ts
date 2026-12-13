import { Router } from 'express';
import { validate, validatedBody, validatedParams } from '../../middleware/validate.js';
import type { CouponsService } from '../coupons/coupons.service.js';
import {
  createCouponBodySchema,
  updateCouponBodySchema,
  type CreateCouponInput,
  type UpdateCouponInput,
} from '../coupons/coupons.validators.js';
import { z } from 'zod';

const couponParamsSchema = z.object({ id: z.string().uuid() });

export function createAdminCouponsRouter(deps: { service: CouponsService }): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    res.status(200).json({ items: await deps.service.list() });
  });

  router.post('/', validate({ body: createCouponBodySchema }), async (_req, res) => {
    const input = validatedBody<CreateCouponInput>(res);
    res.status(201).json({ coupon: await deps.service.create(input) });
  });

  router.patch(
    '/:id',
    validate({ params: couponParamsSchema, body: updateCouponBodySchema }),
    async (_req, res) => {
      const { id } = validatedParams<{ id: string }>(res);
      const input = validatedBody<UpdateCouponInput>(res);
      res.status(200).json({ coupon: await deps.service.update(id, input) });
    },
  );

  // A coupon is deactivated, never deleted: an old order still names its code.
  router.delete('/:id', validate({ params: couponParamsSchema }), async (_req, res) => {
    const { id } = validatedParams<{ id: string }>(res);
    res.status(200).json({ coupon: await deps.service.deactivate(id) });
  });

  return router;
}
