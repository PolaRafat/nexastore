import type { Prisma, PrismaClient } from '@prisma/client';
import { AppError } from '../../shared/errors/app-error.js';
import type { ProductPresenter } from '../catalog/products.presenter.js';

/** The same shape a product card needs, so a wishlist item looks like a card. */
const wishlistProductInclude = {
  category: true,
  brand: true,
  images: { orderBy: { position: 'asc' }, take: 1 },
  variants: { select: { price: true, salePrice: true, stockOnHand: true, isActive: true } },
} satisfies Prisma.ProductInclude;

export type WishlistService = ReturnType<typeof createWishlistService>;

export function createWishlistService(deps: { prisma: PrismaClient; presenter: ProductPresenter }) {
  const { prisma, presenter } = deps;

  async function list(userId: string) {
    const wishlist = await prisma.wishlist.findUnique({
      where: { userId },
      include: {
        items: {
          orderBy: { createdAt: 'desc' },
          include: { product: { include: wishlistProductInclude } },
        },
      },
    });

    if (!wishlist) return { items: [] };

    return {
      items: wishlist.items.map((item) => ({
        id: item.id,
        addedAt: item.createdAt.toISOString(),
        product: presenter.toCard(item.product),
      })),
    };
  }

  /** Adding twice is the same as adding once: a wishlist is a set, not a log. */
  async function add(userId: string, productId: string) {
    const product = await prisma.product.findFirst({
      where: { id: productId, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!product) throw AppError.notFound('That product does not exist or is not on sale.');

    const wishlist = await prisma.wishlist.upsert({
      where: { userId },
      update: {},
      create: { userId },
    });

    await prisma.wishlistItem.upsert({
      where: { wishlistId_productId: { wishlistId: wishlist.id, productId } },
      update: {},
      create: { wishlistId: wishlist.id, productId },
    });

    return list(userId);
  }

  async function remove(userId: string, productId: string) {
    const wishlist = await prisma.wishlist.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!wishlist) throw AppError.notFound('That product is not in your wishlist.');

    const removed = await prisma.wishlistItem.deleteMany({
      where: { wishlistId: wishlist.id, productId },
    });
    if (removed.count === 0) throw AppError.notFound('That product is not in your wishlist.');

    return list(userId);
  }

  return { list, add, remove };
}
