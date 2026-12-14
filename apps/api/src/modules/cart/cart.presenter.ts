import type { Prisma } from '@prisma/client';
import { CURRENCY, effectivePrice, moneyString, zero } from '../../shared/money.js';
import { quoteShipping, type ShippingRule } from '../../shared/shipping.js';
import type { CartLine, CartWithItems } from './cart.query.js';

/** What a coupon did to this cart, including why it did nothing. */
export type PresentedCoupon = {
  code: string;
  kind: 'PERCENT' | 'FIXED';
  percentBps: number | null;
  fixedAmount: string | null;
  applicable: boolean;
  discount: string;
  reason: string | null;
};

export type CartQuote = {
  subtotal: Prisma.Decimal;
  discount: Prisma.Decimal;
  coupon: PresentedCoupon | null;
  /** What delivery would cost for these goods right now, before checkout. */
  shipping: Prisma.Decimal;
  freeShipping: boolean;
  /** Goods total that unlocks free delivery, or null when there is no threshold. */
  freeShippingThreshold: Prisma.Decimal | null;
};

export type LineIssue = 'UNAVAILABLE' | 'OUT_OF_STOCK' | 'INSUFFICIENT_STOCK';

export type PresentedCartLine = {
  id: string;
  variantId: string;
  productId: string;
  product: { id: string; name: string; slug: string };
  variant: {
    id: string;
    sku: string;
    label: string;
    optionValues: Array<{ option: string; value: string }>;
  };
  image: { url: string; alt: string } | null;
  listPrice: string;
  unitPrice: string;
  quantity: number;
  lineTotal: string;
  available: number;
  inStock: boolean;
  issue: LineIssue | null;
};

export type PresentedCart = {
  id: string | null;
  owner: 'guest' | 'customer';
  items: PresentedCartLine[];
  coupon: PresentedCoupon | null;
  totals: {
    currency: string;
    itemCount: number;
    subtotal: string;
    discount: string;
    shipping: string;
    total: string;
    freeShipping: boolean;
    freeShippingThreshold: string | null;
  };
  updatedAt: string | null;
};

export type CartPresenter = ReturnType<typeof createCartPresenter>;

export function createCartPresenter(options: { assetBaseUrl: string; shipping: ShippingRule }) {
  const base = options.assetBaseUrl.replace(/\/+$/, '');
  const imageUrl = (url: string): string => (base ? `${base}${url}` : url);

  /** "أحمر / M" — the label a person reads, in the product's own option order. */
  function variantLabel(line: CartLine): string {
    return [...line.variant.optionValues]
      .sort((a, b) => a.optionValue.option.position - b.optionValue.option.position)
      .map((entry) => entry.optionValue.value)
      .join(' / ');
  }

  function issueFor(line: CartLine): LineIssue | null {
    const { variant } = line;
    if (!variant.isActive || variant.product.status !== 'ACTIVE') return 'UNAVAILABLE';

    const available = variant.stockOnHand - variant.stockReserved;
    if (available <= 0) return 'OUT_OF_STOCK';
    if (line.quantity > available) return 'INSUFFICIENT_STOCK';
    return null;
  }

  function toLine(line: CartLine): PresentedCartLine {
    const { variant } = line;
    const unitPrice = effectivePrice(variant.price, variant.salePrice);
    const image = variant.product.images[0];
    const available = variant.stockOnHand - variant.stockReserved;

    return {
      id: line.id,
      variantId: variant.id,
      productId: variant.productId,
      product: {
        id: variant.product.id,
        name: variant.product.name,
        slug: variant.product.slug,
      },
      variant: {
        id: variant.id,
        sku: variant.sku,
        label: variantLabel(line),
        optionValues: [...variant.optionValues]
          .sort((a, b) => a.optionValue.option.position - b.optionValue.option.position)
          .map((entry) => ({ option: entry.optionValue.option.name, value: entry.optionValue.value })),
      },
      image: image ? { url: imageUrl(image.url), alt: image.alt } : null,
      listPrice: moneyString(variant.price),
      unitPrice: moneyString(unitPrice),
      quantity: line.quantity,
      lineTotal: moneyString(unitPrice.mul(line.quantity)),
      available,
      inStock: available > 0,
      issue: issueFor(line),
    };
  }

  function toCart(cart: CartWithItems, quote: CartQuote): PresentedCart {
    const goodsTotal = quote.subtotal.sub(quote.discount);

    return {
      id: cart.id,
      owner: cart.userId === null ? 'guest' : 'customer',
      items: cart.items.map(toLine),
      coupon: quote.coupon,
      totals: {
        currency: CURRENCY,
        itemCount: cart.items.reduce((total, line) => total + line.quantity, 0),
        subtotal: moneyString(quote.subtotal),
        discount: moneyString(quote.discount),
        shipping: moneyString(quote.shipping),
        total: moneyString(goodsTotal.add(quote.shipping)),
        freeShipping: quote.freeShipping,
        freeShippingThreshold:
          quote.freeShippingThreshold === null ? null : moneyString(quote.freeShippingThreshold),
      },
      updatedAt: cart.updatedAt.toISOString(),
    };
  }

  /** The cart someone sees before adding anything: no row, same shape. */
  function empty(owner: 'guest' | 'customer' = 'guest'): PresentedCart {
    const shipping = quoteShipping(zero(), options.shipping);

    return {
      id: null,
      owner,
      items: [],
      coupon: null,
      totals: {
        currency: CURRENCY,
        itemCount: 0,
        subtotal: '0.00',
        discount: '0.00',
        shipping: moneyString(shipping.fee),
        total: '0.00',
        freeShipping: shipping.free,
        freeShippingThreshold: shipping.threshold === null ? null : moneyString(shipping.threshold),
      },
      updatedAt: null,
    };
  }

  return { toCart, empty, toLine };
}
