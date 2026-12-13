import { Router } from 'express';
import type { RequestHandler } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/authenticate.js';
import { validate, validatedBody, validatedParams } from '../../middleware/validate.js';
import type { WishlistService } from './wishlist.service.js';

const addItemBodySchema = z.object({ productId: z.string().uuid() });
const productParamsSchema = z.object({ productId: z.string().uuid() });

/** A wishlist belongs to an account; there is no guest version of it. */
export function createWishlistRouter(deps: {
  service: WishlistService;
  authenticate: RequestHandler;
}): Router {
  const { service, authenticate } = deps;
  const router = Router();

  router.use(authenticate);

  router.get('/', async (req, res) => {
    const { userId } = requireAuth(req);
    res.status(200).json(await service.list(userId));
  });

  router.post('/items', validate({ body: addItemBodySchema }), async (req, res) => {
    const { userId } = requireAuth(req);
    const { productId } = validatedBody<{ productId: string }>(res);
    res.status(200).json(await service.add(userId, productId));
  });

  router.delete('/items/:productId', validate({ params: productParamsSchema }), async (req, res) => {
    const { userId } = requireAuth(req);
    const { productId } = validatedParams<{ productId: string }>(res);
    res.status(200).json(await service.remove(userId, productId));
  });

  return router;
}
