import { Router } from 'express';
import type { RequestHandler } from 'express';
import { requireAuth } from '../../middleware/authenticate.js';
import { validate, validatedBody, validatedParams, validatedQuery } from '../../middleware/validate.js';
import { slugParamSchema } from '../catalog/catalog.validators.js';
import type { ReviewsService } from './reviews.service.js';
import {
  reviewBodySchema,
  reviewListQuerySchema,
  reviewParamsSchema,
  type ReviewInput,
  type ReviewListQuery,
} from './reviews.validators.js';

/** Mounted under /products/:slug/reviews and /me/reviews. */
export function createProductReviewsRouter(deps: {
  service: ReviewsService;
  authenticate: RequestHandler;
  limiters: { reviews: RequestHandler };
}): Router {
  const { service, authenticate, limiters } = deps;
  const router = Router({ mergeParams: true });

  router.get('/', validate({ params: slugParamSchema, query: reviewListQuerySchema }), async (_req, res) => {
    const { slug } = validatedParams<{ slug: string }>(res);
    const query = validatedQuery<ReviewListQuery>(res);
    res.status(200).json(await service.listForProduct(slug, query));
  });

  router.post(
    '/',
    authenticate,
    limiters.reviews,
    validate({ params: slugParamSchema, body: reviewBodySchema }),
    async (req, res) => {
      const { userId } = requireAuth(req);
      const { slug } = validatedParams<{ slug: string }>(res);
      const input = validatedBody<ReviewInput>(res);
      const result = await service.create(userId, slug, input);
      res.status(201).json(result);
    },
  );

  return router;
}

export function createMyReviewsRouter(deps: {
  service: ReviewsService;
  authenticate: RequestHandler;
}): Router {
  const router = Router();

  router.get('/', deps.authenticate, async (req, res) => {
    const { userId } = requireAuth(req);
    res.status(200).json(await deps.service.listMine(userId));
  });

  router.delete('/:reviewId', deps.authenticate, validate({ params: reviewParamsSchema }), async (req, res) => {
    const { userId } = requireAuth(req);
    const { reviewId } = validatedParams<{ reviewId: string }>(res);
    await deps.service.remove(userId, reviewId);
    res.status(204).end();
  });

  return router;
}
