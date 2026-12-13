import { Prisma } from '@prisma/client';

/** The one currency this store prices in. */
export const CURRENCY = 'EGP';

/**
 * Money leaves the API as a string with two decimals: 1299.90 stays "1299.90"
 * instead of becoming 1299.9000000000001 on the way through a JavaScript number.
 */
export function moneyString(value: Prisma.Decimal): string {
  return value.toFixed(2);
}

/** Rounds to piasters, half away from zero, the way a price tag is written. */
export function round2(value: Prisma.Decimal): Prisma.Decimal {
  return value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

export function decimal(value: Prisma.Decimal | string | number): Prisma.Decimal {
  return value instanceof Prisma.Decimal ? value : new Prisma.Decimal(value);
}

export function zero(): Prisma.Decimal {
  return new Prisma.Decimal(0);
}

/** The price a shopper actually pays for one unit: the sale price when there is one. */
export function effectivePrice(price: Prisma.Decimal, salePrice: Prisma.Decimal | null): Prisma.Decimal {
  return salePrice ?? price;
}
