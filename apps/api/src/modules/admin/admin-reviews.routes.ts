import { Router } from 'express';
import { validate, validatedBody, validatedParams, validatedQuery } from '../../middleware/validate.js';
import type { ReviewsService } from '../reviews/reviews.service.js';
import {
  adminReviewListQuerySchema,
  moderateReviewBodySchema,
  reviewParamsSchema,
  type AdminReviewListQuery,
} from '../reviews/reviews.validators.js';

export function createAdminReviewsRouter(deps: { service: ReviewsService }): Router {
  const router = Router();

  router.get('/', validate({ query: adminReviewListQuerySchema }), async (_req, res) => {
    const query = validatedQuery<AdminReviewListQuery>(res);
    res.status(200).json(await deps.service.adminList(query));
  });

  // Publishing or hiding a review recomputes the product's rating in the same step.
  router.patch(
    '/:reviewId',
    validate({ params: reviewParamsSchema, body: moderateReviewBodySchema }),
    async (_req, res) => {
      const { reviewId } = validatedParams<{ reviewId: string }>(res);
      const { state } = validatedBody<{ state: 'PENDING' | 'PUBLISHED' | 'HIDDEN' }>(res);
      res.status(200).json({ review: await deps.service.moderate(reviewId, state) });
    },
  );

  return router;
}
