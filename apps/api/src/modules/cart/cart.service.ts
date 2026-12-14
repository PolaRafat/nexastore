import { Prisma, type PrismaClient } from '@prisma/client';
import type { Config } from '../../config/env.js';
import { AppError } from '../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../shared/errors/error-codes.js';
import { effectivePrice, zero } from '../../shared/money.js';
import { quoteShipping, shippingRuleFrom } from '../../shared/shipping.js';
import type { CouponsService } from '../coupons/coupons.service.js';
import type { CartPresenter, CartQuote, PresentedCart } from './cart.presenter.js';
import { cartInclude, type CartWithItems } from './cart.query.js';
import { createGuestCartToken, guestCartExpiry, hashGuestCartToken } from './guest-cart.js';

/**
 * Who is asking for a cart. A signed-in customer always uses their own cart; a
 * visitor uses the cart their cookie points at, and gets a new cookie the first
 * time they add something.
 */
export type CartIdentity = { userId: string | null; guestToken: string | null };

export type CartResult = { cart: PresentedCart; guestToken: string | null };

export type CartService = ReturnType<typeof createCartService>;

export function createCartService(deps: {
  prisma: PrismaClient;
  presenter: CartPresenter;
  coupons: CouponsService;
  config: Config;
}) {
  const { prisma, presenter, coupons, config } = deps;

  function isExpired(cart: { expiresAt: Date | null }): boolean {
    return cart.expiresAt !== null && cart.expiresAt.getTime() <= Date.now();
  }

  /** The cart this identity owns, or null. An expired guest cart is dropped here. */
  async function findCart(identity: CartIdentity): Promise<CartWithItems | null> {
    if (identity.userId !== null) {
      return prisma.cart.findUnique({ where: { userId: identity.userId }, include: cartInclude });
    }

    if (!identity.guestToken) return null;

    const cart = await prisma.cart.findUnique({
      where: { guestKey: hashGuestCartToken(identity.guestToken) },
      include: cartInclude,
    });
    if (!cart) return null;

    if (isExpired(cart)) {
      await prisma.cart.delete({ where: { id: cart.id } });
      return null;
    }
    return cart;
  }

  /**
   * The cart to write to, created on first use. Two requests arriving together
   * for the same owner race on the unique index; the loser re-reads the winner's
   * cart instead of failing.
   */
  async function ensureCart(identity: CartIdentity): Promise<{ cartId: string; guestToken: string | null }> {
    if (identity.userId !== null) {
      const existing = await prisma.cart.findUnique({
        where: { userId: identity.userId },
        select: { id: true },
      });
      if (existing) return { cartId: existing.id, guestToken: null };

      try {
        const created = await prisma.cart.create({ data: { userId: identity.userId }, select: { id: true } });
        return { cartId: created.id, guestToken: null };
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          const winner = await prisma.cart.findUniqueOrThrow({
            where: { userId: identity.userId },
            select: { id: true },
          });
          return { cartId: winner.id, guestToken: null };
        }
        throw error;
      }
    }

    const token = identity.guestToken ?? createGuestCartToken();
    const guestKey = hashGuestCartToken(token);
    const existing = await prisma.cart.findUnique({
      where: { guestKey },
      select: { id: true, expiresAt: true },
    });

    if (existing && !isExpired(existing)) return { cartId: existing.id, guestToken: token };
    if (existing) await prisma.cart.delete({ where: { id: existing.id } });

    const created = await prisma.cart.create({
      data: { guestKey, expiresAt: guestCartExpiry(config) },
      select: { id: true },
    });
    return { cartId: created.id, guestToken: token };
  }

  /** Line totals at the price the catalog says today, not the price when it was added. */
  function subtotalOf(cart: CartWithItems): Prisma.Decimal {
    return cart.items.reduce(
      (sum, line) =>
        sum.add(effectivePrice(line.variant.price, line.variant.salePrice).mul(line.quantity)),
      zero(),
    );
  }

  /**
   * Prices the cart, including the coupon. A coupon that no longer applies (the
   * cart dropped below its minimum, it expired, its limit was reached) stays on
   * the cart and is reported as not applicable with the reason, so the shopper
   * learns why instead of watching a discount vanish.
   */
  async function quote(cart: CartWithItems, userId: string | null): Promise<CartQuote> {
    const subtotal = subtotalOf(cart);
    if (!cart.coupon) return { subtotal, discount: zero(), coupon: null, ...shippingOf(subtotal) };

    const check = await coupons.evaluate({ coupon: cart.coupon, subtotal, userId });
    const coupon = {
      code: cart.coupon.code,
      kind: cart.coupon.kind,
      percentBps: cart.coupon.percentBps,
      fixedAmount: cart.coupon.fixedAmount === null ? null : cart.coupon.fixedAmount.toFixed(2),
      applicable: check.ok,
      discount: check.ok ? check.discount.toFixed(2) : '0.00',
      reason: check.ok ? null : check.message,
    };

    return {
      subtotal,
      discount: check.ok ? check.discount : zero(),
      coupon,
      ...shippingOf(subtotal.sub(check.ok ? check.discount : zero())),
    };
  }

  /**
   * Delivery is priced on the goods total after the coupon, with the same rule the
   * checkout charges, so the cart never promises a fee the order will not take.
   */
  function shippingOf(goodsTotal: Prisma.Decimal): Pick<CartQuote, 'shipping' | 'freeShipping' | 'freeShippingThreshold'> {
    const shipping = quoteShipping(goodsTotal, shippingRuleFrom(config));
    return {
      shipping: shipping.fee,
      freeShipping: shipping.free,
      freeShippingThreshold: shipping.threshold,
    };
  }

  async function present(cartId: string, identity: CartIdentity, guestToken: string | null): Promise<CartResult> {
    const cart = await prisma.cart.findUniqueOrThrow({ where: { id: cartId }, include: cartInclude });
    return { cart: presenter.toCart(cart, await quote(cart, identity.userId)), guestToken };
  }

  async function touch(cartId: string): Promise<void> {
    await prisma.cart.update({ where: { id: cartId }, data: { updatedAt: new Date() } });
  }

  /**
   * Stock and the per-line cap, checked before anything is written. Whichever of
   * the two is tighter is the one the shopper is told about, because that is the
   * number that would let the line through.
   */
  function assertQuantity(quantity: number, available: number): void {
    if (quantity <= Math.min(config.maxLineQuantity, available)) return;

    if (available <= config.maxLineQuantity) {
      throw AppError.conflict(
        ERROR_CODES.INSUFFICIENT_STOCK,
        available > 0 ? `Only ${available} left of that option.` : 'That option is out of stock.',
        { available },
      );
    }

    throw new AppError(
      422,
      ERROR_CODES.MAX_QUANTITY,
      `You can buy at most ${config.maxLineQuantity} of one option in a single order.`,
      { max: config.maxLineQuantity },
    );
  }

  async function view(identity: CartIdentity): Promise<CartResult> {
    const cart = await findCart(identity);
    if (!cart) {
      return {
        cart: presenter.empty(identity.userId === null ? 'guest' : 'customer'),
        guestToken: null,
      };
    }
    return { cart: presenter.toCart(cart, await quote(cart, identity.userId)), guestToken: null };
  }

  async function addItem(
    identity: CartIdentity,
    input: { variantId: string; quantity: number },
  ): Promise<CartResult> {
    const variant = await prisma.productVariant.findFirst({
      where: { id: input.variantId, isActive: true, product: { status: 'ACTIVE' } },
      select: { id: true, stockOnHand: true, stockReserved: true },
    });
    if (!variant) throw AppError.notFound('That product option does not exist or is not on sale.');

    const available = variant.stockOnHand - variant.stockReserved;
    if (available <= 0) {
      throw AppError.conflict(ERROR_CODES.OUT_OF_STOCK, 'That option is out of stock.');
    }

    const { cartId, guestToken } = await ensureCart(identity);

    const existing = await prisma.cartItem.findUnique({
      where: { cartId_variantId: { cartId, variantId: variant.id } },
    });
    const quantity = (existing?.quantity ?? 0) + input.quantity;
    assertQuantity(quantity, available);

    if (existing) {
      await prisma.cartItem.update({ where: { id: existing.id }, data: { quantity } });
    } else {
      await prisma.cartItem.create({ data: { cartId, variantId: variant.id, quantity } });
    }

    await touch(cartId);
    return present(cartId, identity, guestToken);
  }

  async function updateItem(
    identity: CartIdentity,
    itemId: string,
    quantity: number,
  ): Promise<CartResult> {
    const cart = await findCart(identity);
    if (!cart) throw AppError.notFound('Your cart is empty.');

    const line = cart.items.find((item) => item.id === itemId);
    if (!line) throw AppError.notFound('That line is not in your cart.');

    assertQuantity(quantity, line.variant.stockOnHand - line.variant.stockReserved);
    await prisma.cartItem.update({ where: { id: line.id }, data: { quantity } });
    await touch(cart.id);

    return present(cart.id, identity, null);
  }

  async function removeItem(identity: CartIdentity, itemId: string): Promise<CartResult> {
    const cart = await findCart(identity);
    if (!cart) throw AppError.notFound('Your cart is empty.');

    const line = cart.items.find((item) => item.id === itemId);
    if (!line) throw AppError.notFound('That line is not in your cart.');

    await prisma.cartItem.delete({ where: { id: line.id } });
    await touch(cart.id);

    return present(cart.id, identity, null);
  }

  async function clear(identity: CartIdentity): Promise<CartResult> {
    const cart = await findCart(identity);
    if (!cart) {
      return {
        cart: presenter.empty(identity.userId === null ? 'guest' : 'customer'),
        guestToken: null,
      };
    }

    await prisma.$transaction([
      prisma.cartItem.deleteMany({ where: { cartId: cart.id } }),
      prisma.cart.update({
        where: { id: cart.id },
        data: { couponId: null, updatedAt: new Date() },
      }),
    ]);

    return present(cart.id, identity, null);
  }

  async function applyCoupon(identity: CartIdentity, code: string): Promise<CartResult> {
    const cart = await findCart(identity);
    if (!cart) throw AppError.notFound('Add something to your cart before applying a coupon.');

    const { coupon } = await coupons.requireUsable(code, subtotalOf(cart), identity.userId);
    await prisma.cart.update({
      where: { id: cart.id },
      data: { couponId: coupon.id, updatedAt: new Date() },
    });

    return present(cart.id, identity, null);
  }

  async function removeCoupon(identity: CartIdentity): Promise<CartResult> {
    const cart = await findCart(identity);
    if (!cart) throw AppError.notFound('Your cart is empty.');

    await prisma.cart.update({
      where: { id: cart.id },
      data: { couponId: null, updatedAt: new Date() },
    });

    return present(cart.id, identity, null);
  }

  /**
   * Moves a guest cart onto the account that just signed in. Quantities are
   * added together and capped by what is actually in stock; lines that cannot be
   * bought any more are dropped rather than carried over as a broken cart. The
   * guest cart is deleted, so the cookie cannot resurrect it.
   */
  async function mergeGuestCartIntoUser(guestToken: string | undefined, userId: string): Promise<boolean> {
    if (!guestToken) return false;

    const guest = await prisma.cart.findUnique({
      where: { guestKey: hashGuestCartToken(guestToken) },
      include: { items: { include: { variant: true } } },
    });
    if (!guest) return false;

    if (isExpired(guest)) {
      await prisma.cart.delete({ where: { id: guest.id } });
      return false;
    }

    await prisma.$transaction(async (tx) => {
      const target = await tx.cart.upsert({
        where: { userId },
        update: { updatedAt: new Date() },
        create: { userId },
      });

      for (const item of guest.items) {
        const available = item.variant.stockOnHand - item.variant.stockReserved;
        if (!item.variant.isActive || available <= 0) continue;

        const existing = await tx.cartItem.findUnique({
          where: { cartId_variantId: { cartId: target.id, variantId: item.variantId } },
        });
        const quantity = Math.min(
          (existing?.quantity ?? 0) + item.quantity,
          available,
          config.maxLineQuantity,
        );
        if (quantity <= 0) continue;

        if (existing) {
          await tx.cartItem.update({ where: { id: existing.id }, data: { quantity } });
        } else {
          await tx.cartItem.create({
            data: { cartId: target.id, variantId: item.variantId, quantity },
          });
        }
      }

      // The account's own coupon wins; a guest's coupon only fills an empty slot.
      if (target.couponId === null && guest.couponId !== null) {
        await tx.cart.update({ where: { id: target.id }, data: { couponId: guest.couponId } });
      }

      await tx.cart.delete({ where: { id: guest.id } });
    });

    return true;
  }

  return {
    view,
    addItem,
    updateItem,
    removeItem,
    clear,
    applyCoupon,
    removeCoupon,
    mergeGuestCartIntoUser,
  };
}
