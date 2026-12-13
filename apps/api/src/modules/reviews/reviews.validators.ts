import { z } from 'zod';

export const reviewBodySchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  body: z.string().trim().min(10, 'Say a little more than that.').max(2000),
});

export const reviewListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(60).default(10),
  sort: z.enum(['newest', 'highest', 'lowest']).default('newest'),
  rating: z.coerce.number().int().min(1).max(5).optional(),
});

export const reviewParamsSchema = z.object({ reviewId: z.string().uuid() });

export const adminReviewListQuerySchema = reviewListQuerySchema.extend({
  state: z.enum(['PENDING', 'PUBLISHED', 'HIDDEN']).optional(),
});

export const moderateReviewBodySchema = z.object({
  state: z.enum(['PENDING', 'PUBLISHED', 'HIDDEN']),
});

export type ReviewInput = z.infer<typeof reviewBodySchema>;
export type ReviewListQuery = z.infer<typeof reviewListQuerySchema>;
export type AdminReviewListQuery = z.infer<typeof adminReviewListQuerySchema>;
