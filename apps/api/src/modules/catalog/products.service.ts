import type { Prisma, PrismaClient } from '@prisma/client';
import { AppError } from '../../shared/errors/app-error.js';
import { pageOf, toPagination } from '../../shared/pagination.js';
import { buildProductOrderBy, buildProductWhere, type ProductListQuery } from './product-query.js';
import type { ProductPresenter } from './products.presenter.js';

export type ProductsService = ReturnType<typeof createProductsService>;

/** A card needs one image and the variant prices; the full set would be wasted rows. */
const cardInclude = {
  category: true,
  brand: true,
  images: { orderBy: { position: 'asc' }, take: 1 },
  variants: { select: { price: true, salePrice: true, stockOnHand: true, isActive: true } },
} satisfies Prisma.ProductInclude;

const detailInclude = {
  category: true,
  brand: true,
  images: { orderBy: { position: 'asc' } },
  options: { orderBy: { position: 'asc' }, include: { values: { orderBy: { position: 'asc' } } } },
  variants: {
    orderBy: { position: 'asc' },
    include: { optionValues: { include: { optionValue: { include: { option: true } } } } },
  },
} satisfies Prisma.ProductInclude;

export function createProductsService(deps: {
  prisma: PrismaClient;
  presenter: ProductPresenter;
}) {
  const { prisma, presenter } = deps;

  /** The storefront list. `includeInactive` is only ever true for the admin list. */
  async function list(
    query: ProductListQuery,
    options: { includeInactive?: boolean } = {},
  ) {
    const pagination = toPagination(query.page, query.limit);
    const where = buildProductWhere(query, options);

    const [total, products] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({
        where,
        include: cardInclude,
        orderBy: buildProductOrderBy(query.sort),
        skip: pagination.skip,
        take: pagination.take,
      }),
    ]);

    return pageOf(products.map((product) => presenter.toCard(product)), total, pagination);
  }

  async function getBySlug(slug: string) {
    const product = await prisma.product.findFirst({
      where: { slug, status: 'ACTIVE' },
      include: detailInclude,
    });

    if (!product) throw AppError.notFound('That product does not exist or is not on sale.');
    return presenter.toDetail(product);
  }

  /** Any status, for the admin screens. */
  async function getById(id: string) {
    const product = await prisma.product.findUnique({ where: { id }, include: detailInclude });
    if (!product) throw AppError.notFound('That product does not exist.');
    return presenter.toDetail(product);
  }

  async function listFeatured(limit: number) {
    const products = await prisma.product.findMany({
      where: { status: 'ACTIVE', isFeatured: true },
      include: cardInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
    return products.map((product) => presenter.toCard(product));
  }

  async function listBestSellers(limit: number) {
    const products = await prisma.product.findMany({
      where: { status: 'ACTIVE' },
      include: cardInclude,
      orderBy: [{ unitsSold: 'desc' }, { ratingAvg: 'desc' }, { id: 'asc' }],
      take: limit,
    });
    return products.map((product) => presenter.toCard(product));
  }

  /** Same category, best rated first. A shopper on a product page wants a next step. */
  async function listRelated(slug: string, limit: number) {
    const product = await prisma.product.findFirst({
      where: { slug, status: 'ACTIVE' },
      select: { id: true, categoryId: true },
    });

    if (!product) throw AppError.notFound('That product does not exist or is not on sale.');

    const products = await prisma.product.findMany({
      where: { status: 'ACTIVE', categoryId: product.categoryId, id: { not: product.id } },
      include: cardInclude,
      orderBy: [{ ratingAvg: 'desc' }, { unitsSold: 'desc' }, { id: 'asc' }],
      take: limit,
    });

    return products.map((related) => presenter.toCard(related));
  }

  return { list, getBySlug, getById, listFeatured, listBestSellers, listRelated };
}
