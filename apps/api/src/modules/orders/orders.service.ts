import { createHash, randomUUID } from 'node:crypto';
import { Prisma, type OrderState, type PaymentProvider, type PrismaClient } from '@prisma/client';
import type { Config } from '../../config/env.js';
import { AppError } from '../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../shared/errors/error-codes.js';
import { CURRENCY, decimal, effectivePrice, moneyString, round2, zero } from '../../shared/money.js';
import { quoteShipping, shippingRuleFrom } from '../../shared/shipping.js';
import { pageOf, toPagination } from '../../shared/pagination.js';
import type { PaymentGateway, ProviderEvent } from '../../shared/payments/payment-gateway.js';

import { checkCoupon } from '../coupons/coupon-rules.js';
import { formatOrderNumber } from './order-number.js';
import {
  ADMIN_SETTABLE_STATES,
  assertTransition,
  CUSTOMER_CANCELLABLE_STATES,
  SHIPPED_STATES,
} from './order-status.js';
import {
  orderInclude,
  orderSummaryInclude,
  toOrder,
  toSummaryRow,
  type OrderWithRelations,
} from './orders.presenter.js';
import type {
  AdminOrderListQuery,
  AdminOrderStatusInput,
  AdminRefundInput,
  CheckoutInput,
  OrderListQuery,
} from './orders.validators.js';

export type OrdersService = ReturnType<typeof createOrdersService>;

type Tx = Prisma.TransactionClient;

/**
 * The cart as checkout reads it: the live price and stock of every variant, its
 * product and category (the order keeps both names), and the labels to snapshot.
 */
const checkoutCartInclude = {
  coupon: true,
  items: {
    orderBy: { createdAt: 'asc' },
    include: {
      variant: {
        include: {
          product: { include: { category: true } },
          optionValues: { include: { optionValue: { include: { option: true } } } },
        },
      },
    },
  },
} satisfies Prisma.CartInclude;

type CheckoutCart = Prisma.CartGetPayload<{ include: typeof checkoutCartInclude }>;
type CheckoutLine = CheckoutCart['items'][number];

/** What cancelling an order needs; both the customer and the sweeper pass this. */
type CancelableOrder = {
  id: string;
  number: string;
  status: OrderState;
  items: Array<{ id: string; variantId: string; productId: string; quantity: number; productName: string }>;
};

/** What shipping or restocking needs. */
type StockOrder = CancelableOrder;

/** Everything a receipt keeps that the customer typed or chose. */
type ShippingSnapshot = {
  recipient: string;
  phone: string;
  country: string;
  region: string;
  city: string;
  line1: string;
  line2: string | null;
  postalCode: string | null;
  label?: string;
  addressId?: string;
};

/** Prisma reports the offending columns on P2002, which is enough to tell them apart. */
function isUniqueViolation(error: unknown, field: string): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002' &&
    JSON.stringify(error.meta?.target ?? '').includes(field)
  );
}

/** The same request body must produce the same hash, so a retry is recognisable. */
function hashRequest(input: CheckoutInput): string {
  return createHash('sha256')
    .update(
      JSON.stringify({
        paymentMethod: input.paymentMethod,
        addressId: input.addressId ?? null,
        address: input.address ?? null,
        customerName: input.customerName ?? null,
        phone: input.phone ?? null,
        couponCode: input.couponCode ?? null,
      }),
    )
    .digest('hex');
}

export function createOrdersService(deps: {
  prisma: PrismaClient;
  config: Config;
  gateway: PaymentGateway;
}) {
  const { prisma, config, gateway } = deps;

  function ensureCardPaymentsConfigured(): void {
    if (gateway.configured) return;
    throw new AppError(
      503,
      ERROR_CODES.PAYMENT_PROVIDER_UNAVAILABLE,
      'Card payments are not set up yet. Choose cash on delivery, or try again once the store has connected Stripe.',
    );
  }

  // ---------------------------------------------------------------------------
  // Stock: one conditional UPDATE per movement, and a ledger row that names it.
  // The UPDATE is what makes the move safe under two simultaneous checkouts; the
  // ledger row is what makes it explainable afterwards. Both happen in the same
  // transaction as the order they belong to.
  // ---------------------------------------------------------------------------

  async function reserveStock(tx: Tx, order: { id: string; number: string }, item: StockOrder['items'][number]): Promise<void> {
    const moved = await tx.$executeRaw`
      UPDATE "ProductVariant"
      SET "stockReserved" = "stockReserved" + ${item.quantity}
      WHERE "id" = ${item.variantId}::uuid
        AND "stockReserved" + ${item.quantity} <= "stockOnHand"
    `;

    if (moved !== 1) {
      const variant = await tx.productVariant.findUnique({
        where: { id: item.variantId },
        select: { stockOnHand: true, stockReserved: true },
      });
      const available = variant ? variant.stockOnHand - variant.stockReserved : 0;
      throw AppError.conflict(
        ERROR_CODES.INSUFFICIENT_STOCK,
        available > 0
          ? `Only ${available} left of "${item.productName}".`
          : `"${item.productName}" is out of stock.`,
        { variantId: item.variantId, available },
      );
    }

    await tx.inventoryTransaction.create({
      data: {
        variantId: item.variantId,
        orderItemId: item.id,
        kind: 'RESERVE',
        reservedDelta: item.quantity,
        onHandDelta: 0,
        reason: `Order ${order.number} placed`,
        operationKey: `order:${order.id}:reserve:${item.id}`,
      },
    });
  }

  /** Goods go back on sale when an order is cancelled before it ships. */
  async function releaseReservation(tx: Tx, order: StockOrder, reason: string): Promise<void> {
    for (const item of [...order.items].sort((a, b) => a.variantId.localeCompare(b.variantId))) {
      const moved = await tx.$executeRaw`
        UPDATE "ProductVariant"
        SET "stockReserved" = "stockReserved" - ${item.quantity}
        WHERE "id" = ${item.variantId}::uuid AND "stockReserved" >= ${item.quantity}
      `;
      if (moved !== 1) {
        throw new Error(
          `Order ${order.number} has ${item.quantity} of variant ${item.variantId} reserved that cannot be released.`,
        );
      }

      await tx.inventoryTransaction.create({
        data: {
          variantId: item.variantId,
          orderItemId: item.id,
          kind: 'RELEASE',
          reservedDelta: -item.quantity,
          onHandDelta: 0,
          reason,
          operationKey: `order:${order.id}:release:${item.id}`,
        },
      });
    }
  }

  /** Shipping takes the units off the shelf and counts them as sold. */
  async function shipStock(tx: Tx, order: StockOrder): Promise<void> {
    for (const item of [...order.items].sort((a, b) => a.variantId.localeCompare(b.variantId))) {
      const moved = await tx.$executeRaw`
        UPDATE "ProductVariant"
        SET "stockOnHand" = "stockOnHand" - ${item.quantity},
            "stockReserved" = "stockReserved" - ${item.quantity}
        WHERE "id" = ${item.variantId}::uuid
          AND "stockOnHand" >= ${item.quantity}
          AND "stockReserved" >= ${item.quantity}
      `;
      if (moved !== 1) {
        throw new Error(
          `Order ${order.number} cannot ship: variant ${item.variantId} no longer has ${item.quantity} reserved.`,
        );
      }

      await tx.inventoryTransaction.create({
        data: {
          variantId: item.variantId,
          orderItemId: item.id,
          kind: 'SHIP',
          reservedDelta: -item.quantity,
          onHandDelta: -item.quantity,
          reason: `Order ${order.number} shipped`,
          operationKey: `order:${order.id}:ship:${item.id}`,
        },
      });

      await tx.product.update({
        where: { id: item.productId },
        data: { unitsSold: { increment: item.quantity } },
      });
    }
  }

  /** A refunded order that had already shipped comes back into stock. */
  async function restockReturned(tx: Tx, order: StockOrder, reason: string): Promise<void> {
    for (const item of [...order.items].sort((a, b) => a.variantId.localeCompare(b.variantId))) {
      await tx.$executeRaw`
        UPDATE "ProductVariant"
        SET "stockOnHand" = "stockOnHand" + ${item.quantity}
        WHERE "id" = ${item.variantId}::uuid
      `;

      await tx.inventoryTransaction.create({
        data: {
          variantId: item.variantId,
          orderItemId: item.id,
          kind: 'RESTOCK',
          reservedDelta: 0,
          onHandDelta: item.quantity,
          reason,
          operationKey: `order:${order.id}:restock:${item.id}`,
        },
      });

      await tx.product.update({
        where: { id: item.productId },
        data: { unitsSold: { decrement: item.quantity } },
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Coupon: held while the order waits for money, used when it is paid or placed
  // on delivery, released when the order is cancelled.
  // ---------------------------------------------------------------------------

  async function releaseCouponHold(tx: Tx, orderId: string): Promise<void> {
    await tx.couponRedemption.updateMany({
      where: { orderId, state: 'HELD' },
      data: { state: 'RELEASED' },
    });
  }

  async function useCouponHold(tx: Tx, orderId: string): Promise<void> {
    await tx.couponRedemption.updateMany({
      where: { orderId, state: 'HELD' },
      data: { state: 'USED' },
    });
  }

  // ---------------------------------------------------------------------------
  // Cancelling, from three callers: the customer, an admin, and the hold sweeper.
  // ---------------------------------------------------------------------------

  async function cancelOrder(
    tx: Tx,
    order: CancelableOrder,
    options: { reason: string; actorUserId: string | null },
  ): Promise<void> {
    // A conditional update is the lock: two cancels arriving together, one wins.
    const updated = await tx.order.updateMany({
      where: { id: order.id, status: order.status },
      data: { status: 'CANCELLED', holdUntil: null, version: { increment: 1 } },
    });
    if (updated.count !== 1) {
      throw AppError.conflict(
        ERROR_CODES.ORDER_NOT_CANCELLABLE,
        'This order changed while the request was running. Reload it and try again.',
      );
    }

    await releaseReservation(tx, order, options.reason);
    await releaseCouponHold(tx, order.id);

    // An unpaid card attempt is dead the moment the order is.
    await tx.payment.updateMany({
      where: { orderId: order.id, state: { in: ['PENDING', 'AUTHORIZED'] } },
      data: { state: 'CANCELLED' },
    });

    await tx.orderStatusEvent.create({
      data: {
        orderId: order.id,
        actorUserId: options.actorUserId,
        fromStatus: order.status,
        toStatus: 'CANCELLED',
        reason: options.reason,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Payment outcomes. The webhook, the "check my payment" endpoint and a retry all
  // land here, so money is applied one way whatever told us about it.
  // ---------------------------------------------------------------------------

  async function markPaid(
    tx: Tx,
    payment: { id: string; state: string },
    order: CancelableOrder,
    options: { reason: string },
  ): Promise<string> {
    if (payment.state === 'PAID' || payment.state === 'REFUNDED') return payment.state;

    const wasClosed = payment.state === 'CANCELLED' || payment.state === 'FAILED';

    await tx.payment.update({
      where: { id: payment.id },
      data: { state: 'PAID', settledAt: new Date(), failureCode: null },
    });

    if (wasClosed) {
      // The money is real even though the order was written off. Record it and
      // leave a note the shop cannot miss, instead of quietly dropping a payment.
      await tx.orderStatusEvent.create({
        data: {
          orderId: order.id,
          fromStatus: order.status,
          toStatus: order.status,
          reason: `${options.reason}. Payment received after this order was closed: refund it or reopen it by hand.`,
        },
      });
      return 'PAID';
    }

    if (order.status === 'PENDING') {
      await tx.order.update({
        where: { id: order.id },
        data: { status: 'CONFIRMED', holdUntil: null, version: { increment: 1 } },
      });
      await tx.orderStatusEvent.create({
        data: {
          orderId: order.id,
          fromStatus: 'PENDING',
          toStatus: 'CONFIRMED',
          reason: options.reason,
        },
      });
    } else {
      await tx.order.update({ where: { id: order.id }, data: { holdUntil: null } });
    }

    await useCouponHold(tx, order.id);
    return 'PAID';
  }

  async function markFailed(
    tx: Tx,
    payment: { id: string; state: string },
    failureCode: string | null,
  ): Promise<string> {
    if (payment.state !== 'PENDING' && payment.state !== 'AUTHORIZED') return payment.state;

    await tx.payment.update({
      where: { id: payment.id },
      data: { state: 'FAILED', failureCode: failureCode ?? 'payment_failed' },
    });
    return 'FAILED';
  }

  async function markRefundedByProvider(
    tx: Tx,
    payment: { id: string; state: string; amount: Prisma.Decimal },
    order: CancelableOrder,
    amount: Prisma.Decimal | null,
  ): Promise<string> {
    if (payment.state !== 'PAID') return payment.state;

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        state: 'REFUNDED',
        refundedAmount: amount ?? payment.amount,
        refundedAt: new Date(),
        refundReason: 'Refunded at the payment provider',
      },
    });

    await tx.order.update({
      where: { id: order.id },
      data: { status: 'REFUNDED', version: { increment: 1 } },
    });
    await tx.orderStatusEvent.create({
      data: {
        orderId: order.id,
        fromStatus: order.status,
        toStatus: 'REFUNDED',
        reason: 'Refunded at the payment provider',
      },
    });

    // A refund made in the provider's dashboard says nothing about whether the
    // goods came back, so stock is left to the shop rather than guessed at.
    return 'REFUNDED';
  }

  /** Applies one verified provider event to the payment it belongs to. */
  async function applyProviderEvent(
    tx: Tx,
    payment: { id: string; state: string; amount: Prisma.Decimal },
    order: CancelableOrder,
    event: ProviderEvent,
  ): Promise<string> {
    switch (event.kind) {
      case 'PAID':
        return markPaid(tx, payment, order, { reason: 'Payment received' });
      case 'FAILED':
        return markFailed(tx, payment, event.failureCode);
      case 'EXPIRED': {
        if (payment.state !== 'PENDING' && payment.state !== 'AUTHORIZED') return payment.state;
        await tx.payment.update({ where: { id: payment.id }, data: { state: 'CANCELLED' } });
        if (order.status === 'PENDING') {
          await cancelOrder(tx, order, {
            reason: 'The payment page expired before it was paid',
            actorUserId: null,
          });
        }
        return 'CANCELLED';
      }
      case 'REFUNDED':
        return markRefundedByProvider(tx, payment, order, event.amount);
      default:
        return payment.state;
    }
  }

  /** Reads a payment and its order, then applies one outcome in a transaction. */
  async function applyRemoteState(paymentId: string, remote: 'PAID' | 'FAILED' | 'EXPIRED', failureCode: string | null): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { id: paymentId },
        include: { order: { include: { items: true } } },
      });
      if (!payment) return;
      if (payment.state !== 'PENDING' && payment.state !== 'AUTHORIZED') return;

      if (remote === 'PAID') {
        await markPaid(tx, payment, payment.order, { reason: 'Payment received' });
        return;
      }
      if (remote === 'FAILED') {
        await markFailed(tx, payment, failureCode);
        return;
      }

      await tx.payment.update({ where: { id: payment.id }, data: { state: 'CANCELLED' } });
      if (payment.order.status === 'PENDING') {
        await cancelOrder(tx, payment.order, {
          reason: 'The payment page expired before it was paid',
          actorUserId: null,
        });
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Checkout
  // ---------------------------------------------------------------------------

  async function shippingSnapshotFor(userId: string, input: CheckoutInput): Promise<ShippingSnapshot> {
    if (input.address) return { ...input.address, line2: input.address.line2 ?? null, postalCode: input.address.postalCode ?? null };

    const address = await prisma.address.findFirst({ where: { id: input.addressId, userId } });
    if (!address) throw AppError.notFound('That delivery address does not exist on your account.');

    return {
      recipient: address.recipient,
      phone: address.phone,
      country: address.country,
      region: address.region,
      city: address.city,
      line1: address.line1,
      line2: address.line2,
      postalCode: address.postalCode,
      label: address.label,
      addressId: address.id,
    };
  }

  async function startCardPayment(args: {
    orderId: string;
    orderNumber: string;
    paymentId: string;
    amount: Prisma.Decimal;
    email: string;
  }): Promise<{ redirectUrl: string | null }> {
    try {
      const started = await gateway.start({
        orderId: args.orderId,
        orderNumber: args.orderNumber,
        paymentId: args.paymentId,
        amount: args.amount,
        currency: CURRENCY,
        customerEmail: args.email,
        description: `NexaStore order ${args.orderNumber}`,
        successUrl: `${config.storefrontUrl}/orders/${args.orderId}?payment=success`,
        cancelUrl: `${config.storefrontUrl}/orders/${args.orderId}?payment=cancelled`,
      });

      await prisma.payment.update({
        where: { id: args.paymentId },
        data: { providerRef: started.providerRef, checkoutSessionId: started.checkoutSessionId },
      });

      return { redirectUrl: started.redirectUrl };
    } catch (error) {
      // The order is already placed and its stock is held, so the attempt is
      // marked failed and the customer is told where to pay from.
      await prisma.payment.update({
        where: { id: args.paymentId },
        data: { state: 'FAILED', failureCode: 'provider_unavailable' },
      });

      throw new AppError(
        502,
        ERROR_CODES.PAYMENT_PROVIDER_ERROR,
        `The card processor could not start this payment. Your order is saved as ${args.orderNumber} and can be paid from it.`,
        { orderId: args.orderId, orderNumber: args.orderNumber },
      );
    }
  }

  async function checkout(
    userId: string,
    input: CheckoutInput,
    idempotencyKey: string,
  ): Promise<{ order: ReturnType<typeof toOrder>; created: boolean }> {
    const requestHash = hashRequest(input);

    const existing = await prisma.order.findUnique({
      where: { userId_idempotencyKey: { userId, idempotencyKey } },
      include: orderInclude,
    });
    if (existing) {
      if (existing.requestHash !== requestHash) {
        throw AppError.conflict(
          ERROR_CODES.IDEMPOTENCY_KEY_REUSED,
          'That Idempotency-Key was already used for a different order. Use a new key for a new order.',
        );
      }
      return { order: await presentOrder(existing), created: false };
    }

    if (input.paymentMethod === 'STRIPE') ensureCardPaymentsConfigured();

    const user = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { email: true, name: true, phone: true },
    });
    const shippingAddress = await shippingSnapshotFor(userId, input);
    const phoneSnapshot = input.phone ?? shippingAddress.phone ?? user.phone ?? '';
    if (!phoneSnapshot) {
      throw AppError.unprocessable('A phone number is needed so the courier can reach you.', [
        { path: 'body.phone', message: 'Send a phone number with the order.' },
      ]);
    }

    const placed = await prisma
      .$transaction(
        async (tx) => {
          const cart = await tx.cart.findUnique({ where: { userId }, include: checkoutCartInclude });
          if (!cart || cart.items.length === 0) {
            throw AppError.conflict(ERROR_CODES.CART_EMPTY, 'Your cart is empty.');
          }

          // Prices come from the variant, never from the cart or the request, and
          // every line is checked against the stock on the shelf right now.
          let subtotal = zero();
          for (const line of cart.items) {
            const { variant } = line;
            if (!variant.isActive || variant.product.status !== 'ACTIVE') {
              throw AppError.conflict(
                ERROR_CODES.PRODUCT_UNAVAILABLE,
                `"${variant.product.name}" is no longer on sale. Remove it from your cart to continue.`,
                { variantId: variant.id },
              );
            }
            if (line.quantity > config.maxLineQuantity) {
              throw new AppError(
                422,
                ERROR_CODES.MAX_QUANTITY,
                `You can buy at most ${config.maxLineQuantity} of one option in a single order.`,
                { variantId: variant.id, max: config.maxLineQuantity },
              );
            }
            const available = variant.stockOnHand - variant.stockReserved;
            if (line.quantity > available) {
              throw AppError.conflict(
                ERROR_CODES.INSUFFICIENT_STOCK,
                available > 0
                  ? `Only ${available} left of "${variant.product.name}".`
                  : `"${variant.product.name}" is out of stock.`,
                { variantId: variant.id, available },
              );
            }
            subtotal = subtotal.add(effectivePrice(variant.price, variant.salePrice).mul(line.quantity));
          }

          const couponCode = input.couponCode ?? cart.coupon?.code ?? null;
          let couponId: string | null = null;
          let couponSnapshot: string | null = null;
          let discount = zero();

          if (couponCode !== null) {
            const coupon = await tx.coupon.findUnique({ where: { code: couponCode } });
            if (!coupon) throw AppError.notFound('That coupon code does not exist.');

            // Limits are counted, so two checkouts must not count at the same time.
            // One advisory lock per coupon serializes them without locking the table.
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`coupon:${coupon.id}`}))`;

            const totalRedemptions = await tx.couponRedemption.count({
              where: { couponId: coupon.id, state: { in: ['HELD', 'USED'] } },
            });
            const perUserRedemptions = await tx.couponRedemption.count({
              where: { couponId: coupon.id, userId, state: { in: ['HELD', 'USED'] } },
            });

            const check = checkCoupon({
              coupon,
              subtotal,
              now: new Date(),
              signedIn: true,
              perUserRedemptions,
              totalRedemptions,
            });
            if (!check.ok) throw new AppError(422, check.code, check.message);

            couponId = coupon.id;
            couponSnapshot = coupon.code;
            discount = check.discount;
          }

          const goodsTotal = round2(subtotal.sub(discount));
          const shippingQuote = quoteShipping(goodsTotal, shippingRuleFrom(config));
          const shipping = shippingQuote.fee;
          const total = round2(goodsTotal.add(shipping));
          const needsPayment = total.greaterThan(0);
          const paymentMethod: PaymentProvider = input.paymentMethod;
          // A cash order waits for the shop to confirm it, and a card order waits
          // for its money. The one exception is a card order with nothing to pay
          // (a coupon covering everything): it is settled the moment it is placed.
          const initialStatus: OrderState =
            paymentMethod === 'STRIPE' && !needsPayment ? 'CONFIRMED' : 'PENDING';

          const sequence = await tx.$queryRaw<Array<{ nextval: bigint }>>`
            SELECT nextval('"Order_number_seq"') AS nextval
          `;
          const nextval = sequence[0]?.nextval;
          if (nextval === undefined) throw new Error('The order number sequence returned nothing.');
          const number = formatOrderNumber(nextval, new Date(), config.storeTimezone);

          const order = await tx.order.create({
            data: {
              userId,
              number,
              status: initialStatus,
              paymentMethod,
              emailSnapshot: user.email,
              customerName: input.customerName ?? user.name,
              phoneSnapshot,
              shippingAddress,
              currency: CURRENCY,
              subtotal,
              discount,
              shipping,
              total,
              couponCodeSnapshot: couponSnapshot,
              idempotencyKey,
              requestHash,
              holdUntil:
                paymentMethod === 'STRIPE' && needsPayment
                  ? new Date(Date.now() + config.orderHoldMinutes * 60_000)
                  : null,
              items: {
                create: cart.items.map((line, index) => {
                  const variant = line.variant;
                  const unitPrice = effectivePrice(variant.price, variant.salePrice);
                  return {
                    variantId: variant.id,
                    productId: variant.productId,
                    categoryIdAtSale: variant.product.categoryId,
                    productName: variant.product.name,
                    variantLabel: variantLabelOf(line),
                    skuSnapshot: variant.sku,
                    categoryName: variant.product.category.name,
                    unitPrice,
                    quantity: line.quantity,
                    lineSubtotal: unitPrice.mul(line.quantity),
                    position: index,
                  };
                }),
              },
              statusEvents: {
                create: [
                  {
                    toStatus: initialStatus,
                    reason:
                      initialStatus === 'CONFIRMED'
                        ? 'Order placed, nothing to pay'
                        : paymentMethod === 'COD'
                          ? 'Order placed, waiting for the shop to confirm it. Payment due on delivery'
                          : 'Order placed, waiting for payment',
                  },
                ],
              },
            },
            include: { items: true },
          });

          for (const item of order.items) await reserveStock(tx, order, item);

          if (couponId !== null) {
            await tx.couponRedemption.create({
              data: {
                couponId,
                userId,
                orderId: order.id,
                state: needsPayment ? 'HELD' : 'USED',
              },
            });
          }

          const payment = await tx.payment.create({
            data: {
              orderId: order.id,
              provider: paymentMethod,
              state: needsPayment ? 'PENDING' : 'PAID',
              attempt: 1,
              amount: total,
              currency: CURRENCY,
              settledAt: needsPayment ? null : new Date(),
            },
          });

          // The cart became an order: empty it in the same transaction, so the
          // customer can never see the same lines in both places.
          await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
          await tx.cart.update({ where: { id: cart.id }, data: { couponId: null } });

          return { orderId: order.id, paymentId: payment.id, number, total, paymentMethod };
        },
        { timeout: 20_000 },
      )
      .catch(async (error: unknown) => {
        // Two identical requests racing: the unique index picks one winner, and the
        // loser answers with the winner's order instead of a 500.
        if (isUniqueViolation(error, 'idempotencyKey')) {
          const winner = await prisma.order.findUnique({
            where: { userId_idempotencyKey: { userId, idempotencyKey } },
            include: orderInclude,
          });
          if (winner && winner.requestHash === requestHash) return null;
          throw AppError.conflict(
            ERROR_CODES.IDEMPOTENCY_KEY_REUSED,
            'That Idempotency-Key was already used for a different order. Use a new key for a new order.',
          );
        }
        throw error;
      });

    if (placed === null) {
      const winner = await prisma.order.findUniqueOrThrow({
        where: { userId_idempotencyKey: { userId, idempotencyKey } },
        include: orderInclude,
      });
      return { order: await presentOrder(winner), created: false };
    }

    if (placed.paymentMethod === 'STRIPE' && placed.total.greaterThan(0)) {
      const { redirectUrl } = await startCardPayment({
        orderId: placed.orderId,
        orderNumber: placed.number,
        paymentId: placed.paymentId,
        amount: placed.total,
        email: user.email,
      });
      const order = await getById(placed.orderId);
      return { order: await presentOrder(order, redirectUrl), created: true };
    }

    return { order: await presentOrder(await getById(placed.orderId)), created: true };
  }

  // ---------------------------------------------------------------------------
  // Reading
  // ---------------------------------------------------------------------------

  async function getById(orderId: string): Promise<OrderWithRelations> {
    const order = await prisma.order.findUnique({ where: { id: orderId }, include: orderInclude });
    if (!order) throw AppError.notFound('That order does not exist.');
    return order;
  }

  async function presentOrder(order: OrderWithRelations, redirectUrl?: string | null) {
    let reviewedItemIds: Set<string> | undefined;
    if (order.status === 'DELIVERED' && order.items.length > 0) {
      const reviews = await prisma.review.findMany({
        where: { verifiedOrderItemId: { in: order.items.map((item) => item.id) } },
        select: { verifiedOrderItemId: true },
      });
      reviewedItemIds = new Set(reviews.map((review) => review.verifiedOrderItemId));
    }
    return toOrder(order, { redirectUrl, reviewedItemIds });
  }

  async function getMine(userId: string, orderId: string) {
    const order = await prisma.order.findFirst({
      where: { id: orderId, userId },
      include: orderInclude,
    });
    if (!order) throw AppError.notFound('That order does not exist.');
    return presentOrder(order);
  }

  async function listMine(userId: string, query: OrderListQuery) {
    const pagination = toPagination(query.page, query.limit);
    const where: Prisma.OrderWhereInput = {
      userId,
      ...(query.status === undefined ? {} : { status: query.status }),
    };

    const [total, orders] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({
        where,
        include: orderSummaryInclude,
        orderBy: [{ placedAt: 'desc' }, { id: 'desc' }],
        skip: pagination.skip,
        take: pagination.take,
      }),
    ]);

    return pageOf(orders.map(toSummaryRow), total, pagination);
  }

  // ---------------------------------------------------------------------------
  // Customer actions after the order exists
  // ---------------------------------------------------------------------------

  async function cancelMine(userId: string, orderId: string, reason: string | undefined) {
    const order = await prisma.order.findFirst({
      where: { id: orderId, userId },
      include: { items: true, payments: true },
    });
    if (!order) throw AppError.notFound('That order does not exist.');

    if (!CUSTOMER_CANCELLABLE_STATES.includes(order.status)) {
      throw AppError.conflict(
        ERROR_CODES.ORDER_NOT_CANCELLABLE,
        `This order is ${order.status.toLowerCase()} and can no longer be cancelled online. Contact the store.`,
      );
    }

    if (order.payments.some((payment) => payment.state === 'PAID')) {
      throw AppError.conflict(
        ERROR_CODES.ORDER_ALREADY_PAID,
        'This order is already paid. Contact the store to cancel it and get a refund.',
      );
    }

    await prisma.$transaction(async (tx) => {
      await cancelOrder(tx, order, {
        reason: reason ?? 'Cancelled by the customer',
        actorUserId: userId,
      });
    });

    return getMine(userId, orderId);
  }

  /**
   * Opens a fresh card attempt, or hands back the one that is still open. A retry
   * never leaves two payable pages alive for the same order.
   */
  async function retryPayment(userId: string, orderId: string) {
    const order = await prisma.order.findFirst({
      where: { id: orderId, userId },
      include: orderInclude,
    });
    if (!order) throw AppError.notFound('That order does not exist.');

    if (order.paymentMethod !== 'STRIPE') {
      throw AppError.conflict(
        ERROR_CODES.PAYMENT_METHOD_NOT_CARD,
        'This order is paid in cash on delivery, so there is nothing to pay online.',
      );
    }
    if (order.status !== 'PENDING') {
      throw AppError.conflict(
        ERROR_CODES.ORDER_NOT_AWAITING_PAYMENT,
        `This order is ${order.status.toLowerCase()} and is not waiting for a payment.`,
      );
    }

    ensureCardPaymentsConfigured();

    const open = order.payments.find(
      (payment) => payment.state === 'PENDING' || payment.state === 'AUTHORIZED',
    );

    if (open) {
      const remote = await gateway.fetch({
        providerRef: open.providerRef,
        checkoutSessionId: open.checkoutSessionId,
      });

      if (remote.state === 'PAID') {
        await applyRemoteState(open.id, 'PAID', null);
        return { order: await getMine(userId, orderId), redirectUrl: null };
      }
      if (remote.state === 'PENDING' && remote.redirectUrl) {
        // Still payable: the same page, so nothing is charged twice.
        return { order: await presentOrder(order), redirectUrl: remote.redirectUrl };
      }


      await prisma.payment.updateMany({
        where: { id: open.id, state: { in: ['PENDING', 'AUTHORIZED'] } },
        data: {
          state: remote.state === 'EXPIRED' ? 'CANCELLED' : 'FAILED',
          failureCode: remote.failureCode ?? 'attempt_closed',
        },
      });
    }

    if (order.holdUntil !== null && order.holdUntil.getTime() <= Date.now()) {
      throw AppError.conflict(
        ERROR_CODES.ORDER_HOLD_EXPIRED,
        'The time to pay for this order ran out and its stock went back on sale. Place a new order.',
      );
    }

    const attempt = Math.max(0, ...order.payments.map((payment) => payment.attempt)) + 1;
    const payment = await prisma.payment.create({
      data: {
        orderId,
        provider: 'STRIPE',
        state: 'PENDING',
        attempt,
        amount: order.total,
        currency: order.currency,
      },
    });

    const holdUntil = new Date(Date.now() + config.orderHoldMinutes * 60_000);
    await prisma.order.update({ where: { id: orderId }, data: { holdUntil } });

    const { redirectUrl } = await startCardPayment({
      orderId,
      orderNumber: order.number,
      paymentId: payment.id,
      amount: order.total,
      email: order.emailSnapshot,
    });

    return { order: await getMine(userId, orderId), redirectUrl };
  }

  /**
   * Asks the provider what actually happened. The webhook is the source of truth;
   * this is what makes the order page right when the webhook is late or cannot
   * reach a laptop in development.
   */
  async function syncPayment(userId: string, orderId: string) {
    const order = await prisma.order.findFirst({
      where: { id: orderId, userId },
      include: orderInclude,
    });
    if (!order) throw AppError.notFound('That order does not exist.');

    if (order.paymentMethod !== 'STRIPE') {
      throw AppError.conflict(
        ERROR_CODES.PAYMENT_METHOD_NOT_CARD,
        'This order is paid in cash on delivery, so there is nothing to check online.',
      );
    }

    const open = order.payments.find(
      (payment) => payment.state === 'PENDING' || payment.state === 'AUTHORIZED',
    );
    if (!open) return presentOrder(order);

    ensureCardPaymentsConfigured();

    const remote = await gateway.fetch({
      providerRef: open.providerRef,
      checkoutSessionId: open.checkoutSessionId,
    });
    if (remote.state === 'PENDING') return presentOrder(order);

    await applyRemoteState(open.id, remote.state, remote.failureCode);
    return getMine(userId, orderId);
  }

  // ---------------------------------------------------------------------------
  // Stripe's webhook
  // ---------------------------------------------------------------------------

  async function handleWebhook(rawBody: Buffer, signature: string) {
    const event = gateway.parseWebhook(rawBody, signature);

    try {
      return await prisma.$transaction(async (tx) => {
        const seen = await tx.paymentEvent.findUnique({
          where: { providerEventId: event.id },
          select: { processingState: true },
        });
        if (seen) return { received: true, duplicate: true, applied: seen.processingState };

        const matches: Prisma.PaymentWhereInput[] = [];
        if (event.providerRef) matches.push({ providerRef: event.providerRef });
        if (event.checkoutSessionId) matches.push({ checkoutSessionId: event.checkoutSessionId });

        const payment =
          matches.length === 0
            ? null
            : await tx.payment.findFirst({
                where: { OR: matches },
                include: { order: { include: { items: true } } },
              });

        if (!payment) {
          await tx.paymentEvent.create({
            data: {
              providerEventId: event.id,
              eventType: event.type,
              occurredAt: event.occurredAt,
              processingState: 'IGNORED',
              processedAt: new Date(),
            },
          });
          return { received: true, duplicate: false, applied: 'IGNORED' as const };
        }

        const state = await applyProviderEvent(tx, payment, payment.order, event);

        await tx.paymentEvent.create({
          data: {
            providerEventId: event.id,
            paymentId: payment.id,
            eventType: event.type,
            occurredAt: event.occurredAt,
            processingState: 'APPLIED',
            processedAt: new Date(),
          },
        });

        return { received: true, duplicate: false, applied: 'APPLIED' as const, paymentState: state };
      });
    } catch (error) {
      // The same event delivered twice at once: the unique index keeps one.
      if (isUniqueViolation(error, 'providerEventId')) {
        return { received: true, duplicate: true, applied: 'APPLIED' };
      }
      throw error;
    }
  }

  /** Unpaid card orders give their stock back when the payment window closes. */
  async function expireHolds(): Promise<{ checked: number; cancelled: number }> {
    const stale = await prisma.order.findMany({
      where: {
        status: 'PENDING',
        paymentMethod: 'STRIPE',
        holdUntil: { not: null, lt: new Date() },
      },
      select: { id: true },
      orderBy: { holdUntil: 'asc' },
      take: 200,
    });

    let cancelled = 0;
    for (const { id } of stale) {
      const done = await prisma.$transaction(async (tx) => {
        const order = await tx.order.findUnique({
          where: { id },
          include: { items: true },
        });
        if (!order || order.status !== 'PENDING') return false;

        await cancelOrder(tx, order, {
          reason: 'Payment was not completed in time',
          actorUserId: null,
        });
        return true;
      });
      if (done) cancelled += 1;
    }

    return { checked: stale.length, cancelled };
  }

  // ---------------------------------------------------------------------------
  // Admin
  // ---------------------------------------------------------------------------

  async function adminList(query: AdminOrderListQuery) {
    const pagination = toPagination(query.page, query.limit);
    const where: Prisma.OrderWhereInput = {
      ...(query.status === undefined ? {} : { status: query.status }),
      ...(query.from === undefined && query.to === undefined
        ? {}
        : {
            placedAt: {
              ...(query.from === undefined ? {} : { gte: query.from }),
              ...(query.to === undefined ? {} : { lte: query.to }),
            },
          }),
      ...(query.q === undefined
        ? {}
        : {
            OR: [
              { number: { contains: query.q, mode: 'insensitive' } },
              { emailSnapshot: { contains: query.q, mode: 'insensitive' } },
              { customerName: { contains: query.q, mode: 'insensitive' } },
            ],
          }),
    };

    const [total, orders] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({
        where,
        include: orderSummaryInclude,
        orderBy: [{ placedAt: 'desc' }, { id: 'desc' }],
        skip: pagination.skip,
        take: pagination.take,
      }),
    ]);

    return pageOf(orders.map(toSummaryRow), total, pagination);
  }

  async function adminGet(orderId: string) {
    return presentOrder(await getById(orderId));
  }

  async function adminSetStatus(orderId: string, input: AdminOrderStatusInput, actorUserId: string) {
    if (!ADMIN_SETTABLE_STATES.includes(input.status)) {
      throw AppError.unprocessable('That status cannot be set by hand.');
    }

    const order = await getById(orderId);
    assertTransition(order.status, input.status);

    const paid = order.payments.some((payment) => payment.state === 'PAID');

    if (input.status === 'CONFIRMED' && order.paymentMethod === 'STRIPE' && !paid) {
      throw AppError.conflict(
        ERROR_CODES.PAYMENT_NOT_SETTLED,
        'This card order has not been paid yet, so it cannot be confirmed. It confirms itself when the payment arrives.',
      );
    }
    if (input.status === 'CANCELLED' && paid) {
      throw AppError.conflict(
        ERROR_CODES.ORDER_ALREADY_PAID,
        'This order was paid. Refund it instead of cancelling it, so the money goes back and the stock is handled.',
      );
    }
    if (input.status === 'SHIPPED' && (!input.trackingCarrier || !input.trackingNumber)) {
      throw new AppError(422, ERROR_CODES.TRACKING_REQUIRED, 'A shipped order needs a carrier and a tracking number.', [
        { path: 'body.trackingCarrier', message: 'Send the carrier, e.g. Aramex.' },
        { path: 'body.trackingNumber', message: 'Send the tracking number the customer will use.' },
      ]);
    }

    await prisma.$transaction(async (tx) => {
      const updated = await tx.order.updateMany({
        where: { id: order.id, status: order.status },
        data: { status: input.status, version: { increment: 1 } },
      });
      if (updated.count !== 1) {
        throw AppError.conflict(
          ERROR_CODES.INVALID_STATUS_TRANSITION,
          'This order changed while the request was running. Reload it and try again.',
        );
      }

      if (input.status === 'SHIPPED') {
        await shipStock(tx, order);
        await tx.order.update({ where: { id: order.id }, data: { holdUntil: null } });
      }

      if (input.status === 'DELIVERED' && order.paymentMethod === 'COD') {
        const codPayment = order.payments.find((payment) => payment.provider === 'COD');
        if (codPayment && codPayment.state === 'PENDING') {
          await tx.payment.update({
            where: { id: codPayment.id },
            data: {
              state: 'PAID',
              settledAt: new Date(),
              collectionProofRef: input.collectionProofRef ?? null,
            },
          });
        }
      }

      if (input.status === 'CANCELLED') {
        await releaseReservation(tx, order, input.reason ?? 'Cancelled by the store');
        await releaseCouponHold(tx, order.id);
        await tx.payment.updateMany({
          where: { orderId: order.id, state: { in: ['PENDING', 'AUTHORIZED'] } },
          data: { state: 'CANCELLED' },
        });
      }

      await tx.orderStatusEvent.create({
        data: {
          orderId: order.id,
          actorUserId,
          fromStatus: order.status,
          toStatus: input.status,
          reason: input.reason ?? null,
          trackingCarrier: input.trackingCarrier ?? null,
          trackingNumber: input.trackingNumber ?? null,
        },
      });
    });

    return adminGet(orderId);
  }

  async function adminRefund(orderId: string, input: AdminRefundInput, actorUserId: string) {
    const order = await getById(orderId);
    const payment = order.payments.find((row) => row.state === 'PAID');

    if (!payment) {
      throw AppError.conflict(
        ERROR_CODES.PAYMENT_NOT_REFUNDABLE,
        'This order has no settled payment to refund.',
      );
    }

    const remaining = payment.amount.sub(payment.refundedAmount);
    const amount = input.amount === undefined ? remaining : round2(decimal(input.amount));

    if (amount.lessThanOrEqualTo(0)) {
      throw AppError.unprocessable('The refund amount must be more than zero.');
    }
    if (amount.greaterThan(remaining)) {
      throw AppError.unprocessable(`At most ${moneyString(remaining)} can still be refunded on this payment.`);
    }

    const full = amount.equals(remaining);

    // Money first, with an idempotency key derived from the payment and the amount,
    // so a retried request cannot send the refund twice.
    let refundRef: string;
    if (payment.provider === 'STRIPE') {
      if (!payment.providerRef) {
        throw AppError.conflict(
          ERROR_CODES.PAYMENT_NOT_REFUNDABLE,
          'This card payment has no provider reference to refund against.',
        );
      }
      const result = await gateway.refund({
        providerRef: payment.providerRef,
        amount,
        currency: payment.currency,
        reason: input.reason,
        idempotencyKey: `refund:${payment.id}:${amount.toFixed(2)}`,
      });
      refundRef = result.refundRef;
    } else {
      // Cash handed back at the door: the shop records the reference it used.
      refundRef = `cod-refund:${randomUUID()}`;
    }

    await prisma.$transaction(async (tx) => {
      const fresh = await tx.payment.findUniqueOrThrow({
        where: { id: payment.id },
        select: { state: true, refundedAmount: true },
      });
      if (fresh.state !== 'PAID') {
        throw AppError.conflict(
          ERROR_CODES.PAYMENT_NOT_REFUNDABLE,
          'That payment is no longer refundable.',
        );
      }

      await tx.payment.update({
        where: { id: payment.id },
        data: {
          refundedAmount: fresh.refundedAmount.add(amount),
          refundRef,
          refundReason: input.reason,
          refundedAt: new Date(),
          ...(full ? { state: 'REFUNDED' as const } : {}),
        },
      });

      if (!full) return;

      await tx.order.update({
        where: { id: order.id },
        data: { status: 'REFUNDED', version: { increment: 1 } },
      });
      await tx.orderStatusEvent.create({
        data: {
          orderId: order.id,
          actorUserId,
          fromStatus: order.status,
          toStatus: 'REFUNDED',
          reason: input.reason,
        },
      });

      if (SHIPPED_STATES.includes(order.status)) {
        await restockReturned(tx, order, `Order ${order.number} refunded after shipping`);
      } else if (order.status !== 'CANCELLED') {
        // Never shipped: the units go back on sale. A cancelled order already did
        // that when it was cancelled, so there is nothing left to release.
        await releaseReservation(tx, order, `Order ${order.number} refunded before shipping`);
        await releaseCouponHold(tx, order.id);
      }
    });

    return adminGet(orderId);
  }

  return {
    checkout,
    listMine,
    getMine,
    cancelMine,
    retryPayment,
    syncPayment,
    handleWebhook,
    expireHolds,
    adminList,
    adminGet,
    adminSetStatus,
    adminRefund,
  };
}

/** "أحمر / M" — the label a person reads, in the product's own option order. */
function variantLabelOf(line: CheckoutLine): string {
  return [...line.variant.optionValues]
    .sort((a, b) => a.optionValue.option.position - b.optionValue.option.position)
    .map((entry) => entry.optionValue.value)
    .join(' / ');
}
