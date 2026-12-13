import { randomUUID } from 'node:crypto';
import { InventoryKind, Prisma, type PrismaClient } from '@prisma/client';
import { AppError } from '../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../shared/errors/error-codes.js';
import { uniqueSlug } from '../../shared/slug.js';
import type { ImageStorage, IncomingImage } from '../../shared/storage/image-storage.js';
import type { ProductsService } from '../catalog/products.service.js';
import type {
  CreateProductInput,
  CreateVariantInput,
  OptionSetInput,
  StockAdjustmentInput,
  UpdateProductInput,
  UpdateVariantInput,
} from './admin.validators.js';

export type AdminProductsService = ReturnType<typeof createAdminProductsService>;

type Tx = Prisma.TransactionClient;

export const MAX_IMAGES_PER_PRODUCT = 8;

type DeclaredOption = { name: string; values: string[] };

/** A variant after its option values are resolved to row ids and its key computed. */
type PreparedVariant = {
  sku: string;
  price: Prisma.Decimal;
  salePrice: Prisma.Decimal | null;
  stockOnHand: number;
  lowStockThreshold: number;
  optionKey: string;
  optionValueIds: string[];
};

function decimal(value: number): Prisma.Decimal {
  return new Prisma.Decimal(value.toFixed(2));
}

/**
 * "اللون=أحمر|المقاس=M" — the canonical key of a combination. Sorted, so the same
 * combination always produces the same key whatever order the request listed it
 * in, which is what lets the unique index on (productId, optionKey) stop
 * duplicates at the database level.
 */
export function buildOptionKey(optionValues: Record<string, string>): string {
  return Object.entries(optionValues)
    .map(([name, value]) => `${name}=${value}`)
    .sort()
    .join('|');
}

/** A variant must name exactly the product's options, and only declared values. */
function assertVariantCoversOptions(
  optionValues: Record<string, string>,
  options: DeclaredOption[],
  label: string,
): void {
  const declared = new Map(options.map((option) => [option.name, new Set(option.values)]));
  const given = Object.keys(optionValues);
  const missing = [...declared.keys()].filter((name) => !given.includes(name));
  const extra = given.filter((name) => !declared.has(name));

  if (missing.length > 0 || extra.length > 0) {
    throw AppError.unprocessable(
      `Variant ${label} must give one value for each product option, and nothing else.`,
      [{ path: 'body.variants', message: `Missing: [${missing.join(', ')}]. Unknown: [${extra.join(', ')}].` }],
    );
  }

  const unknown = given.filter((name) => !declared.get(name)?.has(optionValues[name] ?? ''));
  if (unknown.length > 0) {
    throw AppError.unprocessable(
      `Variant ${label} uses a value the product does not declare.`,
      [{ path: 'body.variants', message: `Unknown values for: ${unknown.join(', ')}` }],
    );
  }
}

function prepareVariant(
  variant: CreateVariantInput,
  options: DeclaredOption[],
  valueIds: Map<string, string>,
): PreparedVariant {
  assertVariantCoversOptions(variant.optionValues, options, variant.sku);

  const price = decimal(variant.price);
  const salePrice =
    variant.salePrice === undefined || variant.salePrice === null ? null : decimal(variant.salePrice);

  if (salePrice !== null && salePrice.greaterThan(price)) {
    throw AppError.unprocessable(`The sale price of ${variant.sku} is higher than its price.`, [
      { path: 'body.variants', message: 'salePrice must not be greater than price.' },
    ]);
  }

  const optionValueIds = Object.entries(variant.optionValues).map(([name, value]) => {
    const id = valueIds.get(`${name}\u0000${value}`);
    if (!id) {
      throw AppError.unprocessable(`Variant ${variant.sku} points at a value that does not exist.`);
    }
    return id;
  });

  return {
    sku: variant.sku,
    price,
    salePrice,
    stockOnHand: variant.stockOnHand,
    lowStockThreshold: variant.lowStockThreshold,
    optionKey: buildOptionKey(variant.optionValues),
    optionValueIds,
  };
}

export function createAdminProductsService(deps: {
  prisma: PrismaClient;
  imageStorage: ImageStorage;
  products: ProductsService;
}) {
  const { prisma, imageStorage, products } = deps;

  /**
   * Recomputes the product's price range from its active variants, in the same
   * transaction as the change that made it stale. This is the price of keeping
   * sorting and filtering on the product row: one place must always refresh it.
   */
  async function refreshPriceRange(tx: Tx, productId: string): Promise<void> {
    const rows = await tx.$queryRaw<Array<{ min: string | null; max: string | null }>>`
      SELECT MIN(COALESCE("salePrice", "price"))::text AS min,
             MAX(COALESCE("salePrice", "price"))::text AS max
      FROM "ProductVariant"
      WHERE "productId" = ${productId}::uuid AND "isActive" = true
    `;

    const range = rows[0];
    await tx.product.update({
      where: { id: productId },
      data: {
        minPrice: new Prisma.Decimal(range?.min ?? '0'),
        maxPrice: new Prisma.Decimal(range?.max ?? '0'),
      },
    });
  }

  /**
   * Rebuilds the normalized search text: name, description, sku and every
   * variant sku, folded by the database function the migration created. It runs
   * in the same transaction as the write that made it stale, so a product is
   * never searchable by its old name and never invisible under its new one.
   */
  async function refreshSearchText(tx: Tx, productId: string): Promise<void> {
    await tx.$executeRaw`
      UPDATE "Product" p
      SET "searchText" = nexastore_search_normalize(
        p."name" || ' ' || p."description" || ' ' || p."sku" || ' ' ||
        COALESCE(
          (SELECT string_agg(v."sku", ' ') FROM "ProductVariant" v WHERE v."productId" = p."id"),
          ''
        )
      )
      WHERE p."id" = ${productId}::uuid
    `;
  }

  async function resolveSlug(
    tx: Tx,
    explicit: string | undefined,
    name: string,
    ignoreId: string | null,
  ): Promise<string> {
    const notSelf = ignoreId ? { id: { not: ignoreId } } : {};

    if (explicit) {
      const taken = await tx.product.findFirst({ where: { slug: explicit, ...notSelf }, select: { id: true } });
      if (taken) {
        throw AppError.conflict(ERROR_CODES.SLUG_TAKEN, 'That slug already belongs to a product.');
      }
      return explicit;
    }

    return uniqueSlug(
      name,
      async (candidate) => (await tx.product.count({ where: { slug: candidate, ...notSelf } })) > 0,
      'product',
    );
  }

  async function assertCategoryAndBrand(tx: Tx, categoryId: string, brandId: string): Promise<void> {
    const [category, brand] = await Promise.all([
      tx.category.findUnique({ where: { id: categoryId }, select: { id: true } }),
      tx.brand.findUnique({ where: { id: brandId }, select: { id: true } }),
    ]);

    if (!category) {
      throw AppError.unprocessable('That category does not exist.', [
        { path: 'body.categoryId', message: 'Unknown category.' },
      ]);
    }
    if (!brand) {
      throw AppError.unprocessable('That brand does not exist.', [
        { path: 'body.brandId', message: 'Unknown brand.' },
      ]);
    }
  }

  /** SKUs are unique across products and variants, so a duplicate is a 409 with a name. */
  function asSkuConflict(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const target = String(error.meta?.target ?? '');
      if (target.includes('sku')) {
        throw AppError.conflict(
          ERROR_CODES.SKU_TAKEN,
          'That SKU is already used by another product or variant.',
        );
      }
    }
    throw error;
  }

  async function createProduct(input: CreateProductInput) {
    const optionNames = input.options.map((option) => option.name);
    if (new Set(optionNames).size !== optionNames.length) {
      throw AppError.unprocessable('Each option may appear only once.', [
        { path: 'body.options', message: 'Duplicate option name.' },
      ]);
    }

    let productId: string;
    try {
      productId = await prisma.$transaction(async (tx) => {
        await assertCategoryAndBrand(tx, input.categoryId, input.brandId);
        const slug = await resolveSlug(tx, input.slug, input.name, null);

        const product = await tx.product.create({
          data: {
            name: input.name,
            slug,
            description: input.description,
            sku: input.sku,
            categoryId: input.categoryId,
            brandId: input.brandId,
            status: input.status,
            isFeatured: input.isFeatured,
          },
        });

        const valueIds = new Map<string, string>();
        for (const [optionIndex, option] of input.options.entries()) {
          const optionRow = await tx.productOption.create({
            data: { productId: product.id, name: option.name, position: optionIndex },
          });

          for (const [valueIndex, value] of option.values.entries()) {
            const valueRow = await tx.productOptionValue.create({
              data: { optionId: optionRow.id, value, position: valueIndex },
            });
            valueIds.set(`${option.name}\u0000${value}`, valueRow.id);
          }
        }

        const prepared = input.variants.map((variant) => prepareVariant(variant, input.options, valueIds));
        const keys = prepared.map((variant) => variant.optionKey);
        if (new Set(keys).size !== keys.length) {
          throw AppError.unprocessable('Two variants have the same combination of options.', [
            { path: 'body.variants', message: 'Each combination may appear once.' },
          ]);
        }

        for (const [index, variant] of prepared.entries()) {
          const row = await tx.productVariant.create({
            data: {
              productId: product.id,
              sku: variant.sku,
              price: variant.price,
              salePrice: variant.salePrice,
              stockOnHand: variant.stockOnHand,
              lowStockThreshold: variant.lowStockThreshold,
              optionKey: variant.optionKey,
              position: index,
            },
          });

          await tx.variantOptionValue.createMany({
            data: variant.optionValueIds.map((optionValueId) => ({
              variantId: row.id,
              optionValueId,
            })),
          });

          if (variant.stockOnHand > 0) {
            await tx.inventoryTransaction.create({
              data: {
                variantId: row.id,
                kind: InventoryKind.ADJUST,
                onHandDelta: variant.stockOnHand,
                reservedDelta: 0,
                reason: 'Initial stock',
                operationKey: `initial-stock:${row.id}`,
              },
            });
          }
        }

        await refreshPriceRange(tx, product.id);
        await refreshSearchText(tx, product.id);
        return product.id;
      });
    } catch (error) {
      asSkuConflict(error);
    }

    return products.getById(productId);
  }

  async function updateProduct(id: string, input: UpdateProductInput) {
    try {
      await prisma.$transaction(async (tx) => {
        const existing = await tx.product.findUnique({ where: { id }, select: { id: true } });
        if (!existing) throw AppError.notFound('That product does not exist.');

        if (input.categoryId || input.brandId) {
          const current = await tx.product.findUniqueOrThrow({
            where: { id },
            select: { categoryId: true, brandId: true },
          });
          await assertCategoryAndBrand(
            tx,
            input.categoryId ?? current.categoryId,
            input.brandId ?? current.brandId,
          );
        }

        const slug =
          input.slug === undefined ? undefined : await resolveSlug(tx, input.slug, input.name ?? '', id);

        await tx.product.update({
          where: { id },
          data: {
            ...(input.name === undefined ? {} : { name: input.name }),
            ...(slug === undefined ? {} : { slug }),
            ...(input.description === undefined ? {} : { description: input.description }),
            ...(input.categoryId === undefined ? {} : { categoryId: input.categoryId }),
            ...(input.brandId === undefined ? {} : { brandId: input.brandId }),
            ...(input.status === undefined ? {} : { status: input.status }),
            ...(input.isFeatured === undefined ? {} : { isFeatured: input.isFeatured }),
          },
        });

        // Only the fields that feed the search text can make it stale.
        if (input.name !== undefined || input.description !== undefined) {
          await refreshSearchText(tx, id);
        }
      });
    } catch (error) {
      asSkuConflict(error);
    }

    return products.getById(id);
  }

  /**
   * Products are archived rather than deleted: order items point at them, and an
   * old order must keep naming what was actually bought.
   */
  async function archiveProduct(id: string) {
    const existing = await prisma.product.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw AppError.notFound('That product does not exist.');

    await prisma.product.update({
      where: { id },
      data: { status: 'ARCHIVED', isFeatured: false },
    });

    return products.getById(id);
  }

  async function replaceOptions(productId: string, input: OptionSetInput) {
    await prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({
        where: { id: productId },
        select: {
          id: true,
          options: {
            select: { id: true, name: true, values: { select: { id: true, value: true } } },
          },
        },
      });
      if (!product) throw AppError.notFound('That product does not exist.');

      const incoming = new Map(input.options.map((option) => [option.name, new Set(option.values)]));
      const removedValueIds: string[] = [];
      const removedOptionIds: string[] = [];

      for (const option of product.options) {
        const keptValues = incoming.get(option.name);
        if (!keptValues) {
          removedOptionIds.push(option.id);
          removedValueIds.push(...option.values.map((value) => value.id));
          continue;
        }
        for (const value of option.values) {
          if (!keptValues.has(value.value)) removedValueIds.push(value.id);
        }
      }

      if (removedValueIds.length > 0) {
        const used = await tx.variantOptionValue.findFirst({
          where: { optionValueId: { in: removedValueIds } },
          select: { optionValue: { select: { value: true, option: { select: { name: true } } } } },
        });

        if (used) {
          throw AppError.conflict(
            ERROR_CODES.OPTION_IN_USE,
            `"${used.optionValue.option.name}: ${used.optionValue.value}" is used by a variant. Change or deactivate that variant first.`,
          );
        }
      }

      await tx.productOptionValue.deleteMany({ where: { id: { in: removedValueIds } } });
      await tx.productOption.deleteMany({ where: { id: { in: removedOptionIds } } });

      for (const [optionIndex, option] of input.options.entries()) {
        const existing = product.options.find((row) => row.name === option.name);
        const optionRow = existing
          ? await tx.productOption.update({ where: { id: existing.id }, data: { position: optionIndex } })
          : await tx.productOption.create({
              data: { productId, name: option.name, position: optionIndex },
            });

        for (const [valueIndex, value] of option.values.entries()) {
          const existingValue = existing?.values.find((row) => row.value === value);
          if (existingValue) {
            await tx.productOptionValue.update({
              where: { id: existingValue.id },
              data: { position: valueIndex },
            });
          } else {
            await tx.productOptionValue.create({
              data: { optionId: optionRow.id, value, position: valueIndex },
            });
          }
        }
      }
    });

    return products.getById(productId);
  }

  async function createVariant(productId: string, input: CreateVariantInput) {
    let variantId: string;

    try {
      variantId = await prisma.$transaction(async (tx) => {
        const product = await tx.product.findUnique({
          where: { id: productId },
          select: {
            id: true,
            options: { select: { name: true, values: { select: { id: true, value: true } } } },
          },
        });
        if (!product) throw AppError.notFound('That product does not exist.');

        const options: DeclaredOption[] = product.options.map((option) => ({
          name: option.name,
          values: option.values.map((value) => value.value),
        }));
        const valueIds = new Map<string, string>(
          product.options.flatMap((option) =>
            option.values.map((value) => [`${option.name}\u0000${value.value}`, value.id] as const),
          ),
        );

        const prepared = prepareVariant(input, options, valueIds);
        const clash = await tx.productVariant.findFirst({
          where: { productId, optionKey: prepared.optionKey },
          select: { id: true },
        });
        if (clash) {
          throw AppError.conflict(
            ERROR_CODES.VARIANT_EXISTS,
            'A variant with that exact combination of options already exists.',
          );
        }

        const position = await tx.productVariant.count({ where: { productId } });
        const row = await tx.productVariant.create({
          data: {
            productId,
            sku: prepared.sku,
            price: prepared.price,
            salePrice: prepared.salePrice,
            stockOnHand: prepared.stockOnHand,
            lowStockThreshold: prepared.lowStockThreshold,
            optionKey: prepared.optionKey,
            position,
          },
        });

        await tx.variantOptionValue.createMany({
          data: prepared.optionValueIds.map((optionValueId) => ({
            variantId: row.id,
            optionValueId,
          })),
        });

        if (prepared.stockOnHand > 0) {
          await tx.inventoryTransaction.create({
            data: {
              variantId: row.id,
              kind: InventoryKind.ADJUST,
              onHandDelta: prepared.stockOnHand,
              reservedDelta: 0,
              reason: 'Initial stock',
              operationKey: `initial-stock:${row.id}`,
            },
          });
        }

        await refreshPriceRange(tx, productId);
        await refreshSearchText(tx, productId);
        return row.id;
      });
    } catch (error) {
      asSkuConflict(error);
    }

    const product = await products.getById(productId);
    const variant = product.variants.find((row) => row.id === variantId);
    if (!variant) throw AppError.notFound('That variant does not exist.');
    return { variant, product };
  }

  async function updateVariant(productId: string, variantId: string, input: UpdateVariantInput) {
    await prisma.$transaction(async (tx) => {
      const variant = await tx.productVariant.findFirst({
        where: { id: variantId, productId },
        select: { id: true, price: true, salePrice: true },
      });
      if (!variant) throw AppError.notFound('That variant does not exist.');

      let optionKey: string | undefined;
      let optionValueIds: string[] | undefined;

      if (input.optionValues) {
        const product = await tx.product.findUniqueOrThrow({
          where: { id: productId },
          select: {
            options: { select: { name: true, values: { select: { id: true, value: true } } } },
          },
        });
        const options: DeclaredOption[] = product.options.map((option) => ({
          name: option.name,
          values: option.values.map((value) => value.value),
        }));
        const valueIds = new Map<string, string>(
          product.options.flatMap((option) =>
            option.values.map((value) => [`${option.name}\u0000${value.value}`, value.id] as const),
          ),
        );

        assertVariantCoversOptions(input.optionValues, options, variantId);
        optionKey = buildOptionKey(input.optionValues);
        optionValueIds = Object.entries(input.optionValues).map(([name, value]) => {
          const id = valueIds.get(`${name}\u0000${value}`);
          if (!id) throw AppError.unprocessable('That option value does not exist on this product.');
          return id;
        });

        const clash = await tx.productVariant.findFirst({
          where: { productId, optionKey, id: { not: variantId } },
          select: { id: true },
        });
        if (clash) {
          throw AppError.conflict(
            ERROR_CODES.VARIANT_EXISTS,
            'Another variant already has that combination of options.',
          );
        }
      }

      const nextPrice = input.price === undefined ? variant.price : decimal(input.price);
      const nextSalePrice =
        input.salePrice === undefined
          ? variant.salePrice
          : input.salePrice === null
            ? null
            : decimal(input.salePrice);

      if (nextSalePrice !== null && nextSalePrice.greaterThan(nextPrice)) {
        throw AppError.unprocessable('A sale price must not be higher than the price.', [
          { path: 'body.salePrice', message: 'salePrice must not be greater than price.' },
        ]);
      }

      if (input.imageId) {
        const image = await tx.productImage.findFirst({
          where: { id: input.imageId, productId },
          select: { id: true },
        });
        if (!image) {
          throw AppError.unprocessable('That image does not belong to this product.', [
            { path: 'body.imageId', message: 'Unknown image for this product.' },
          ]);
        }
      }

      await tx.productVariant.update({
        where: { id: variantId },
        data: {
          ...(input.price === undefined ? {} : { price: nextPrice }),
          ...(input.salePrice === undefined ? {} : { salePrice: nextSalePrice }),
          ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
          ...(input.lowStockThreshold === undefined
            ? {}
            : { lowStockThreshold: input.lowStockThreshold }),
          ...(input.imageId === undefined ? {} : { imageId: input.imageId }),
          ...(optionKey === undefined ? {} : { optionKey }),
        },
      });

      if (optionValueIds) {
        await tx.variantOptionValue.deleteMany({ where: { variantId } });
        await tx.variantOptionValue.createMany({
          data: optionValueIds.map((optionValueId) => ({ variantId, optionValueId })),
        });
      }

      await refreshPriceRange(tx, productId);
    });

    const product = await products.getById(productId);
    const variant = product.variants.find((row) => row.id === variantId);
    if (!variant) throw AppError.notFound('That variant does not exist.');
    return { variant, product };
  }

  /**
   * Stock is never written directly: every change is a signed movement with a
   * reason, so the numbers on the shelf can be explained later.
   */
  async function adjustStock(productId: string, variantId: string, input: StockAdjustmentInput) {
    await prisma.$transaction(async (tx) => {
      const variant = await tx.productVariant.findFirst({
        where: { id: variantId, productId },
        select: { id: true, stockOnHand: true, stockReserved: true },
      });
      if (!variant) throw AppError.notFound('That variant does not exist.');

      const next = variant.stockOnHand + input.delta;

      if (next < 0) {
        throw AppError.conflict(
          ERROR_CODES.INSUFFICIENT_STOCK,
          `Stock cannot go below zero. This variant has ${variant.stockOnHand}.`,
        );
      }
      if (next < variant.stockReserved) {
        throw AppError.conflict(
          ERROR_CODES.INSUFFICIENT_STOCK,
          `${variant.stockReserved} of those units are already reserved by open carts or orders.`,
        );
      }

      await tx.productVariant.update({ where: { id: variantId }, data: { stockOnHand: next } });

      await tx.inventoryTransaction.create({
        data: {
          variantId,
          kind: input.delta > 0 ? InventoryKind.RESTOCK : InventoryKind.ADJUST,
          onHandDelta: input.delta,
          reservedDelta: 0,
          reason: input.reason ?? null,
          operationKey: `stock-adjust:${randomUUID()}`,
        },
      });
    });

    const product = await products.getById(productId);
    const variant = product.variants.find((row) => row.id === variantId);
    if (!variant) throw AppError.notFound('That variant does not exist.');
    return { variant, product };
  }

  async function addImages(productId: string, files: IncomingImage[], alt?: string) {
    const product = await prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, name: true },
    });
    if (!product) throw AppError.notFound('That product does not exist.');

    const count = await prisma.productImage.count({ where: { productId } });
    if (count + files.length > MAX_IMAGES_PER_PRODUCT) {
      throw AppError.conflict(
        ERROR_CODES.IMAGE_LIMIT_REACHED,
        `A product can have at most ${MAX_IMAGES_PER_PRODUCT} images.`,
      );
    }

    const stored: Array<{ storageKey: string; url: string; width: number; height: number }> = [];

    try {
      for (const file of files) {
        stored.push(await imageStorage.save(`products/${productId}`, file));
      }

      await prisma.$transaction(async (tx) => {
        const highest = await tx.productImage.aggregate({
          where: { productId },
          _max: { position: true },
        });
        let position = (highest._max.position ?? -1) + 1;

        for (const image of stored) {
          await tx.productImage.create({
            data: {
              productId,
              storageKey: image.storageKey,
              url: image.url,
              alt: alt ?? product.name,
              position,
              width: image.width,
              height: image.height,
            },
          });
          position += 1;
        }
      });
    } catch (error) {
      // A rejected upload must not leave files on disk that nothing points at.
      await Promise.all(stored.map((image) => imageStorage.remove(image.storageKey)));
      throw error;
    }

    return products.getById(productId);
  }

  async function reorderImages(productId: string, imageIds: string[]) {
    const images = await prisma.productImage.findMany({
      where: { productId },
      select: { id: true },
    });
    const current = new Set(images.map((image) => image.id));
    const complete =
      imageIds.length === current.size &&
      new Set(imageIds).size === imageIds.length &&
      imageIds.every((id) => current.has(id));

    if (!complete) {
      throw new AppError(
        422,
        ERROR_CODES.INVALID_IMAGE_ORDER,
        'Send every image of this product exactly once, in the order you want them.',
      );
    }

    await prisma.$transaction(async (tx) => {
      // Positions are unique per product, so everything moves out of the way first.
      await tx.productImage.updateMany({ where: { productId }, data: { position: { increment: 1000 } } });
      for (const [index, id] of imageIds.entries()) {
        await tx.productImage.update({ where: { id }, data: { position: index } });
      }
    });

    return products.getById(productId);
  }

  async function deleteImage(productId: string, imageId: string) {
    const image = await prisma.productImage.findFirst({
      where: { id: imageId, productId },
      select: { id: true, storageKey: true },
    });
    if (!image) throw AppError.notFound('That image does not exist.');

    await prisma.$transaction(async (tx) => {
      await tx.productImage.delete({ where: { id: imageId } });

      const remaining = await tx.productImage.findMany({
        where: { productId },
        orderBy: { position: 'asc' },
        select: { id: true },
      });
      await tx.productImage.updateMany({ where: { productId }, data: { position: { increment: 1000 } } });
      for (const [index, row] of remaining.entries()) {
        await tx.productImage.update({ where: { id: row.id }, data: { position: index } });
      }
    });

    // The row is gone, so the file is garbage. Removing it after the commit means
    // a crash here leaves an unused file rather than a broken image.
    await imageStorage.remove(image.storageKey);

    return products.getById(productId);
  }

  return {
    createProduct,
    updateProduct,
    archiveProduct,
    replaceOptions,
    createVariant,
    updateVariant,
    adjustStock,
    addImages,
    reorderImages,
    deleteImage,
  };
}
