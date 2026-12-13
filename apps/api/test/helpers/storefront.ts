import { randomUUID } from 'node:crypto';
import { Prisma, type OrderState } from '@prisma/client';
import { prisma } from './db.js';
import { createUserDirectly, signIn } from './app.js';

type Api = ReturnType<typeof import('./app.js').createTestApp>['api'];

/** The `name=value` pair of one Set-Cookie header, ready to send back. */
export function cookiePair(response: { headers: Record<string, unknown> }, name: string): string {
  const headers = (response.headers['set-cookie'] ?? []) as unknown as string[];
  const header = headers.find((cookie) => cookie.startsWith(`${name}=`)) ?? '';
  return header.split(';')[0] ?? '';
}

export async function signInAsNewCustomer(
  api: Api,
): Promise<{ token: string; userId: string; email: string; password: string }> {
  const email = `shopper.${Date.now()}.${Math.random().toString(16).slice(2)}@example.com`;
  const password = 'Customer!2345';
  const user = await createUserDirectly({ email, password });
  const { accessToken } = await signIn(api, email, password);
  return { token: accessToken ?? '', userId: user.id, email, password };
}

export async function createCouponRecord(
  overrides: Partial<Prisma.CouponUncheckedCreateInput> = {},
): Promise<{ id: string; code: string }> {
  const code = overrides.code ?? `CODE-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  return prisma.coupon.create({
    data: {
      code,
      kind: 'PERCENT',
      percentBps: 1000,
      minSubtotal: new Prisma.Decimal(0),
      startsAt: new Date('2020-01-01T00:00:00.000Z'),
      isActive: true,
      ...overrides,
    },
    select: { id: true, code: true },
  });
}

let orderCounter = 0;

/**
 * An order written straight into the database, because placing one is phase 5.
 * It carries the same snapshots the checkout will write, so the review rules are
 * tested against the real shape and not a stub.
 */
export async function createOrder(
  userId: string,
  items: Array<{ variantId: string; quantity?: number }>,
  status: OrderState = 'DELIVERED',
) {
  const variants = await prisma.productVariant.findMany({
    where: { id: { in: items.map((item) => item.variantId) } },
    include: {
      product: { include: { category: true } },
      optionValues: { include: { optionValue: { include: { option: true } } } },
    },
  });

  const lines = items.map((item) => {
    const variant = variants.find((row) => row.id === item.variantId);
    if (!variant) throw new Error(`variant ${item.variantId} does not exist`);

    const quantity = item.quantity ?? 1;
    const unitPrice = variant.salePrice ?? variant.price;
    const label = [...variant.optionValues]
      .sort((a, b) => a.optionValue.option.position - b.optionValue.option.position)
      .map((entry) => entry.optionValue.value)
      .join(' / ');

    return { variant, quantity, unitPrice, label, lineSubtotal: unitPrice.mul(quantity) };
  });

  const subtotal = lines.reduce((total, line) => total.add(line.lineSubtotal), new Prisma.Decimal(0));
  orderCounter += 1;

  return prisma.order.create({
    data: {
      userId,
      number: `NX-TEST-${process.pid}-${orderCounter}`,
      status,
      paymentMethod: 'COD',
      emailSnapshot: 'test@example.com',
      customerName: 'Test Customer',
      phoneSnapshot: '+201000000000',
      shippingAddress: { line1: '١٢ شارع المثال', city: 'القاهرة', country: 'EG' },
      subtotal,
      discount: new Prisma.Decimal(0),
      shipping: new Prisma.Decimal(0),
      total: subtotal,
      idempotencyKey: randomUUID(),
      requestHash: 'test',
      items: {
        create: lines.map((line) => ({
          variantId: line.variant.id,
          productId: line.variant.product.id,
          categoryIdAtSale: line.variant.product.categoryId,
          productName: line.variant.product.name,
          variantLabel: line.label,
          skuSnapshot: line.variant.sku,
          categoryName: line.variant.product.category.name,
          unitPrice: line.unitPrice,
          quantity: line.quantity,
          lineSubtotal: line.lineSubtotal,
        })),
      },
    },
    include: { items: true },
  });
}
