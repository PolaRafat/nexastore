import { Prisma, type PrismaClient, type ReviewState } from '@prisma/client';
import type { Config } from '../../config/env.js';
import { AppError } from '../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../shared/errors/error-codes.js';
import { pageOf, toPagination } from '../../shared/pagination.js';
import { emptySummary, toReview, type ReviewSummary } from './reviews.presenter.js';
import type {
  AdminReviewListQuery,
  ReviewInput,
  ReviewListQuery,
} from './reviews.validators.js';

export type ReviewsService = ReturnType<typeof createReviewsService>;

const withAuthor = { user: { select: { name: true } } } satisfies Prisma.ReviewInclude;

/**
 * Reviews are the one thing on a product page that comes from customers rather
 * than from the store, so they are tied to a delivered order line: the schema
 * makes `verifiedOrderItemId` required and unique, which means "one review, for
 * something you actually received, once".
 */
export function createReviewsService(deps: { prisma: PrismaClient; config: Config }) {
  const { prisma, config } = deps;

  /** Recomputes the product's rating from its published reviews only. */
  async function refreshProductRating(tx: Prisma.TransactionClient, productId: string): Promise<void> {
    const aggregate = await tx.review.aggregate({
      where: { productId, state: 'PUBLISHED' },
      _avg: { rating: true },
      _count: { _all: true },
    });

    await tx.product.update({
      where: { id: productId },
      data: {
        ratingAvg: new Prisma.Decimal((aggregate._avg.rating ?? 0).toFixed(2)),
        reviewCount: aggregate._count._all,
      },
    });
  }

  async function summaryFor(productId: string): Promise<ReviewSummary> {
    const grouped = await prisma.review.groupBy({
      by: ['rating'],
      where: { productId, state: 'PUBLISHED' },
      _count: { _all: true },
    });

    if (grouped.length === 0) return emptySummary();

    const distribution = emptySummary().distribution;
    let total = 0;
    let weighted = 0;
    for (const row of grouped) {
      const key = String(row.rating) as keyof typeof distribution;
      distribution[key] = row._count._all;
      total += row._count._all;
      weighted += row.rating * row._count._all;
    }

    return {
      average: (weighted / total).toFixed(2),
      count: total,
      distribution,
    };
  }

  function orderBy(sort: ReviewListQuery['sort']): Prisma.ReviewOrderByWithRelationInput[] {
    switch (sort) {
      case 'highest':
        return [{ rating: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }];
      case 'lowest':
        return [{ rating: 'asc' }, { createdAt: 'desc' }, { id: 'asc' }];
      case 'newest':
      default:
        return [{ createdAt: 'desc' }, { id: 'desc' }];
    }
  }

  /** The public list: only what is published, so a hidden review disappears. */
  async function listForProduct(slug: string, query: ReviewListQuery) {
    const product = await prisma.product.findFirst({
      where: { slug, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!product) throw AppError.notFound('That product does not exist or is not on sale.');

    const pagination = toPagination(query.page, query.limit);
    const where: Prisma.ReviewWhereInput = {
      productId: product.id,
      state: 'PUBLISHED',
      ...(query.rating === undefined ? {} : { rating: query.rating }),
    };

    const [total, reviews, summary] = await Promise.all([
      prisma.review.count({ where }),
      prisma.review.findMany({
        where,
        include: withAuthor,
        orderBy: orderBy(query.sort),
        skip: pagination.skip,
        take: pagination.take,
      }),
      summaryFor(product.id),
    ]);

    return {
      summary,
      ...pageOf(reviews.map(toReview), total, pagination),
    };
  }

  /**
   * A customer may review a product once, and only after an order containing it
   * was delivered. The delivered order line is what the review points at, so the
   * claim "I bought this" is not something the client can assert.
   */
  async function create(userId: string, slug: string, input: ReviewInput) {
    const product = await prisma.product.findFirst({
      where: { slug, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!product) throw AppError.notFound('That product does not exist or is not on sale.');

    const already = await prisma.review.findUnique({
      where: { userId_productId: { userId, productId: product.id } },
      select: { id: true },
    });
    if (already) {
      throw AppError.conflict(ERROR_CODES.REVIEW_ALREADY_EXISTS, 'You have already reviewed this product.');
    }

    const purchased = await prisma.orderItem.findFirst({
      where: {
        productId: product.id,
        order: { userId, status: 'DELIVERED' },
        review: { is: null },
      },
      orderBy: { order: { placedAt: 'desc' } },
      select: { id: true },
    });

    if (!purchased) {
      throw AppError.forbidden(
        ERROR_CODES.REVIEW_NOT_PURCHASED,
        'Only customers whose order of this product was delivered can review it.',
      );
    }

    const state: ReviewState = config.reviewsRequireModeration ? 'PENDING' : 'PUBLISHED';

    const review = await prisma.$transaction(async (tx) => {
      const created = await tx.review.create({
        data: {
          userId,
          productId: product.id,
          verifiedOrderItemId: purchased.id,
          rating: input.rating,
          body: input.body,
          state,
        },
        include: withAuthor,
      });

      if (state === 'PUBLISHED') await refreshProductRating(tx, product.id);
      return created;
    });

    return { review: toReview(review), published: state === 'PUBLISHED' };
  }

  async function remove(userId: string, reviewId: string) {
    const review = await prisma.review.findFirst({
      where: { id: reviewId, userId },
      select: { id: true, productId: true },
    });
    if (!review) throw AppError.notFound('That review does not exist.');

    await prisma.$transaction(async (tx) => {
      await tx.review.delete({ where: { id: review.id } });
      await refreshProductRating(tx, review.productId);
    });
  }

  async function listMine(userId: string) {
    const reviews = await prisma.review.findMany({
      where: { userId },
      include: { ...withAuthor, product: { select: { name: true, slug: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return { items: reviews.map(toReview) };
  }

  async function adminList(query: AdminReviewListQuery) {
    const pagination = toPagination(query.page, query.limit);
    const where: Prisma.ReviewWhereInput = {
      ...(query.state === undefined ? {} : { state: query.state }),
      ...(query.rating === undefined ? {} : { rating: query.rating }),
    };

    const [total, reviews] = await Promise.all([
      prisma.review.count({ where }),
      prisma.review.findMany({
        where,
        include: { ...withAuthor, product: { select: { name: true, slug: true } } },
        orderBy: orderBy(query.sort),
        skip: pagination.skip,
        take: pagination.take,
      }),
    ]);

    return pageOf(reviews.map(toReview), total, pagination);
  }

  /** Publishing or hiding a review changes the product's rating in the same step. */
  async function moderate(reviewId: string, state: ReviewState) {
    const review = await prisma.review.findUnique({
      where: { id: reviewId },
      select: { id: true, productId: true },
    });
    if (!review) throw AppError.notFound('That review does not exist.');

    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.review.update({
        where: { id: reviewId },
        data: { state, moderatedAt: new Date() },
        include: { ...withAuthor, product: { select: { name: true, slug: true } } },
      });
      await refreshProductRating(tx, review.productId);
      return row;
    });

    return toReview(updated);
  }

  return { listForProduct, create, remove, listMine, adminList, moderate, refreshProductRating };
}
