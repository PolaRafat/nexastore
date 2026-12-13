import type {
  Brand,
  Category,
  Prisma,
  Product,
  ProductImage,
  ProductOption,
  ProductOptionValue,
  ProductVariant,
} from '@prisma/client';

/** What the list queries select: enough for a card, nothing more. */
export type ProductCardSource = Product & {
  category: Category;
  brand: Brand;
  images: ProductImage[];
  variants: Array<Pick<ProductVariant, 'price' | 'salePrice' | 'stockOnHand' | 'isActive'>>;
};

/** What the detail query selects, including options and every variant. */
export type ProductDetailSource = Product & {
  category: Category;
  brand: Brand;
  images: ProductImage[];
  options: Array<ProductOption & { values: ProductOptionValue[] }>;
  variants: Array<
    ProductVariant & {
      optionValues: Array<{ optionValue: ProductOptionValue & { option: ProductOption } }>;
    }
  >;
};

export type ProductPresenter = ReturnType<typeof createProductPresenter>;

const CURRENCY = 'EGP';

/**
 * Money leaves the API as a string: 1299.90 stays "1299.90" instead of becoming
 * 1299.9000000000001 on the way through a JavaScript number.
 */
function money(value: Prisma.Decimal): string {
  return value.toFixed(2);
}

export function createProductPresenter(options: { assetBaseUrl: string }) {
  const base = options.assetBaseUrl.replace(/\/+$/, '');
  const imageUrl = (url: string): string => (base ? `${base}${url}` : url);

  function toImage(image: ProductImage) {
    return {
      id: image.id,
      url: imageUrl(image.url),
      alt: image.alt,
      width: image.width,
      height: image.height,
      position: image.position,
    };
  }

  function toCard(product: ProductCardSource) {
    const activeVariants = product.variants.filter((variant) => variant.isActive);
    const primary = [...product.images].sort((a, b) => a.position - b.position)[0];

    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      sku: product.sku,
      status: product.status,
      isFeatured: product.isFeatured,
      category: { id: product.category.id, name: product.category.name, slug: product.category.slug },
      brand: { id: product.brand.id, name: product.brand.name, slug: product.brand.slug },
      price: {
        currency: CURRENCY,
        min: money(product.minPrice),
        max: money(product.maxPrice),
        onSale: activeVariants.some((variant) => variant.salePrice !== null),
      },
      rating: { average: money(product.ratingAvg), count: product.reviewCount },
      inStock: activeVariants.some((variant) => variant.stockOnHand > 0),
      primaryImage: primary ? toImage(primary) : null,
      createdAt: product.createdAt.toISOString(),
    };
  }

  function toVariant(variant: ProductDetailSource['variants'][number]) {
    const values = [...variant.optionValues]
      .sort((a, b) => a.optionValue.option.position - b.optionValue.option.position)
      .map((entry) => ({
        option: entry.optionValue.option.name,
        value: entry.optionValue.value,
      }));

    return {
      id: variant.id,
      sku: variant.sku,
      price: money(variant.price),
      salePrice: variant.salePrice === null ? null : money(variant.salePrice),
      effectivePrice: money(variant.salePrice ?? variant.price),
      stockOnHand: variant.stockOnHand,
      available: variant.stockOnHand - variant.stockReserved,
      lowStockThreshold: variant.lowStockThreshold,
      inStock: variant.stockOnHand - variant.stockReserved > 0,
      isActive: variant.isActive,
      imageId: variant.imageId,
      /** "أحمر / M", the label a person reads on the product page. */
      label: values.map((entry) => entry.value).join(' / '),
      optionValues: values,
    };
  }

  function toDetail(product: ProductDetailSource) {
    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      sku: product.sku,
      description: product.description,
      status: product.status,
      isFeatured: product.isFeatured,
      category: { id: product.category.id, name: product.category.name, slug: product.category.slug },
      brand: { id: product.brand.id, name: product.brand.name, slug: product.brand.slug },
      price: {
        currency: CURRENCY,
        min: money(product.minPrice),
        max: money(product.maxPrice),
        onSale: product.variants.some((variant) => variant.isActive && variant.salePrice !== null),
      },
      rating: { average: money(product.ratingAvg), count: product.reviewCount },
      unitsSold: product.unitsSold,
      images: [...product.images].sort((a, b) => a.position - b.position).map(toImage),
      options: [...product.options]
        .sort((a, b) => a.position - b.position)
        .map((option) => ({
          name: option.name,
          values: [...option.values].sort((a, b) => a.position - b.position).map((value) => value.value),
        })),
      variants: [...product.variants].sort((a, b) => a.position - b.position).map(toVariant),
      createdAt: product.createdAt.toISOString(),
      updatedAt: product.updatedAt.toISOString(),
    };
  }

  return { toCard, toDetail, toImage };
}
