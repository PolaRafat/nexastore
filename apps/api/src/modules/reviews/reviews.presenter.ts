import type { Review, ReviewState } from '@prisma/client';

export type ReviewSource = Review & {
  user: { name: string };
  product?: { name: string; slug: string };
};

export function toReview(review: ReviewSource) {
  return {
    id: review.id,
    rating: review.rating,
    body: review.body,
    state: review.state,
    /** The reviewer's name, never their email or anything else about them. */
    author: review.user.name,
    verifiedPurchase: true,
    createdAt: review.createdAt.toISOString(),
    updatedAt: review.updatedAt.toISOString(),
    ...(review.product ? { product: review.product } : {}),
  };
}

export type ReviewSummary = {
  average: string;
  count: number;
  distribution: Record<'1' | '2' | '3' | '4' | '5', number>;
};

export function emptySummary(): ReviewSummary {
  return { average: '0.00', count: 0, distribution: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 } };
}

export type { ReviewState };
