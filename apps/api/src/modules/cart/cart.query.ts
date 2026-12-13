import type { Prisma } from '@prisma/client';

/**
 * Everything a cart response needs, in one include: the lines, the variant each
 * line points at with its live price and stock, the product name and slug, and
 * the first image. Prices are read here on every request and never stored on the
 * line, so a price change in the catalog is what the shopper sees next time.
 */
export const cartInclude = {
  coupon: true,
  items: {
    orderBy: { createdAt: 'asc' },
    include: {
      variant: {
        include: {
          product: {
            include: { images: { orderBy: { position: 'asc' }, take: 1 } },
          },
          optionValues: { include: { optionValue: { include: { option: true } } } },
        },
      },
    },
  },
} satisfies Prisma.CartInclude;

export type CartWithItems = Prisma.CartGetPayload<{ include: typeof cartInclude }>;
export type CartLine = CartWithItems['items'][number];
