/**
 * Development seed data.
 *
 * Run with `npm run db:seed`. It is idempotent: running it twice updates the
 * same rows instead of duplicating them, so it is safe after a reset.
 *
 * It creates one admin, one customer and a small Arabic catalog where every
 * product has options (colour, size) and one variant per combination, each with
 * its own price and stock. Passwords are printed once, or taken from
 * SEED_ADMIN_PASSWORD / SEED_CUSTOMER_PASSWORD.
 *
 * Product images come from prisma/seed-images: the seed copies each file into
 * the upload folder and points the row at it, so the catalog looks like a shop
 * before anyone has uploaded anything. They are plain placeholders, not photos.
 */
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import bcrypt from 'bcrypt';
import { PrismaClient, ProductState, Role } from '@prisma/client';

const prisma = new PrismaClient();
const bcryptCost = Number(process.env.BCRYPT_COST ?? 12);

// Same place the API serves uploads from, so a seeded image is a normal image.
const uploadDir = path.resolve(process.env.UPLOAD_DIR ?? 'uploads');
const seedImagesDir = path.join(import.meta.dirname, 'seed-images');

type SeedOption = { name: string; values: string[] };

type SeedProduct = {
  slug: string;
  name: string;
  description: string;
  sku: string;
  categorySlug: string;
  brandSlug: string;
  basePrice: number;
  salePrice?: number;
  featured?: boolean;
  options: SeedOption[];
};

const categories = [
  { name: 'ملابس', slug: 'clothing', description: 'تيشيرتات وهوديز وقمصان قطنية' },
  { name: 'أحذية', slug: 'shoes', description: 'سنيكرز وأحذية كاجوال' },
  { name: 'إكسسوارات', slug: 'accessories', description: 'شنط وكابات وساعات' },
];

const brands = [
  { name: 'أوريكس', slug: 'oryx' },
  { name: 'بيلا', slug: 'bella' },
];

const products: SeedProduct[] = [
  {
    slug: 'basic-cotton-tee',
    name: 'تيشيرت قطن أساسي',
    description: 'تيشيرت قطن ١٠٠٪ بقصة مستقيمة، مناسب للاستخدام اليومي.',
    sku: 'NX-TEE-001',
    categorySlug: 'clothing',
    brandSlug: 'oryx',
    basePrice: 499,
    salePrice: 399,
    featured: true,
    options: [
      { name: 'اللون', values: ['أبيض', 'أسود', 'رمادي'] },
      { name: 'المقاس', values: ['S', 'M', 'L'] },
    ],
  },
  {
    slug: 'oversized-hoodie',
    name: 'هودي واسع بقبعة',
    description: 'هودي قطن ثقيل بقصة واسعة وجيب أمامي وقبعة مزدوجة.',
    sku: 'NX-HOD-002',
    categorySlug: 'clothing',
    brandSlug: 'oryx',
    basePrice: 899,
    featured: true,
    options: [
      { name: 'اللون', values: ['بيج', 'كحلي'] },
      { name: 'المقاس', values: ['M', 'L', 'XL'] },
    ],
  },
  {
    slug: 'everyday-sneakers',
    name: 'سنيكرز يومي',
    description: 'سنيكرز خفيف بنعل مطاطي مرن، مريح للمشي الطويل.',
    sku: 'NX-SNK-003',
    categorySlug: 'shoes',
    brandSlug: 'bella',
    basePrice: 1450,
    salePrice: 1250,
    options: [
      { name: 'اللون', values: ['أبيض', 'أسود'] },
      { name: 'المقاس', values: ['40', '41', '42', '43'] },
    ],
  },
  {
    slug: 'canvas-tote-bag',
    name: 'شنطة توت قماش',
    description: 'شنطة قماش سميك بحزام كتف طويل وجيب داخلي صغير.',
    sku: 'NX-BAG-004',
    categorySlug: 'accessories',
    brandSlug: 'bella',
    basePrice: 650,
    options: [{ name: 'اللون', values: ['بيج', 'أسود', 'زيتي'] }],
  },
];

/**
 * The product row carries the price range of its active variants (the migration
 * documents why). The seed writes variants directly, so it has to refresh it.
 */
async function refreshPriceRange(productId: string): Promise<void> {
  await prisma.$executeRaw`
    UPDATE "Product" p
    SET "minPrice" = COALESCE(price_range.min, 0),
        "maxPrice" = COALESCE(price_range.max, 0)
    FROM (
      SELECT MIN(COALESCE("salePrice", "price")) AS min,
             MAX(COALESCE("salePrice", "price")) AS max
      FROM "ProductVariant"
      WHERE "productId" = ${productId}::uuid AND "isActive" = true
    ) AS price_range
    WHERE p."id" = ${productId}::uuid
  `;
}

/** Copies the placeholder for this product into the upload folder and links it. */
async function upsertSeedImage(productId: string, slug: string, name: string): Promise<void> {
  const source = path.join(seedImagesDir, `${slug}.png`);
  if (!existsSync(source)) return;

  const storageKey = `products/seed/${slug}.png`;
  const target = path.join(uploadDir, storageKey);
  await mkdir(path.dirname(target), { recursive: true });
  await copyFile(source, target);

  await prisma.productImage.upsert({
    where: { storageKey },
    update: { url: `/uploads/${storageKey}`, alt: name, position: 0 },
    create: {
      productId,
      storageKey,
      url: `/uploads/${storageKey}`,
      alt: name,
      position: 0,
      width: 800,
      height: 800,
    },
  });
}

/** Deterministic stock so the seed is reproducible. */
function stockFor(index: number): number {
  return [12, 4, 0, 25, 8, 2, 17, 30, 6, 0, 21, 9][index % 12] as number;
}

async function upsertProduct(product: SeedProduct): Promise<void> {
  const category = await prisma.category.findUniqueOrThrow({
    where: { slug: product.categorySlug },
  });
  const brand = await prisma.brand.findUniqueOrThrow({ where: { slug: product.brandSlug } });

  const saved = await prisma.product.upsert({
    where: { slug: product.slug },
    update: {
      name: product.name,
      description: product.description,
      status: ProductState.ACTIVE,
      isFeatured: product.featured ?? false,
      categoryId: category.id,
      brandId: brand.id,
    },
    create: {
      slug: product.slug,
      name: product.name,
      description: product.description,
      sku: product.sku,
      status: ProductState.ACTIVE,
      isFeatured: product.featured ?? false,
      categoryId: category.id,
      brandId: brand.id,
    },
  });

  // Options and their values.
  const optionValues: Array<{ optionName: string; value: string; id: string }> = [];

  for (const [optionIndex, option] of product.options.entries()) {
    const savedOption = await prisma.productOption.upsert({
      where: { productId_name: { productId: saved.id, name: option.name } },
      update: { position: optionIndex },
      create: { productId: saved.id, name: option.name, position: optionIndex },
    });

    for (const [valueIndex, value] of option.values.entries()) {
      const savedValue = await prisma.productOptionValue.upsert({
        where: { optionId_value: { optionId: savedOption.id, value } },
        update: { position: valueIndex },
        create: { optionId: savedOption.id, value, position: valueIndex },
      });
      optionValues.push({ optionName: option.name, value, id: savedValue.id });
    }
  }

  // One variant per combination of option values.
  const combinations: Array<Array<{ optionName: string; value: string; id: string }>> = [[]];
  for (const option of product.options) {
    const values = optionValues.filter((entry) => entry.optionName === option.name);
    const expanded: Array<Array<{ optionName: string; value: string; id: string }>> = [];
    for (const combination of combinations) {
      for (const value of values) {
        expanded.push([...combination, value]);
      }
    }
    combinations.splice(0, combinations.length, ...expanded);
  }

  for (const [index, combination] of combinations.entries()) {
    const skuSuffix = combination
      .map((entry) => entry.value.replace(/\s+/g, '-'))
      .join('-');
    const optionKey = combination
      .map((entry) => `${entry.optionName}=${entry.value}`)
      .sort()
      .join('|');

    const price = product.basePrice + index * 10;
    const variant = await prisma.productVariant.upsert({
      where: { sku: `${product.sku}-${skuSuffix}` },
      update: {
        price,
        salePrice: product.salePrice === undefined ? null : product.salePrice + index * 10,
        stockOnHand: stockFor(index),
        optionKey,
        position: index,
        isActive: true,
      },
      create: {
        productId: saved.id,
        sku: `${product.sku}-${skuSuffix}`,
        price,
        salePrice: product.salePrice === undefined ? null : product.salePrice + index * 10,
        stockOnHand: stockFor(index),
        optionKey,
        position: index,
      },
    });

    await prisma.variantOptionValue.deleteMany({ where: { variantId: variant.id } });
    await prisma.variantOptionValue.createMany({
      data: combination.map((entry) => ({ variantId: variant.id, optionValueId: entry.id })),
    });
  }

  await refreshPriceRange(saved.id);
  await upsertSeedImage(saved.id, product.slug, product.name);

  console.log(`  ${product.name}: ${combinations.length} variants`);
}

async function upsertUser(options: {
  email: string;
  name: string;
  role: Role;
  password: string;
}): Promise<void> {
  const passwordHash = await bcrypt.hash(options.password, bcryptCost);
  await prisma.user.upsert({
    where: { email: options.email },
    update: { name: options.name, role: options.role, passwordHash, status: 'ACTIVE' },
    create: {
      email: options.email,
      name: options.name,
      role: options.role,
      passwordHash,
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
    },
  });
}

async function main(): Promise<void> {
  const generatedAdminPassword = randomBytes(9).toString('base64url');
  const generatedCustomerPassword = randomBytes(9).toString('base64url');
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? generatedAdminPassword;
  const customerPassword = process.env.SEED_CUSTOMER_PASSWORD ?? generatedCustomerPassword;

  console.log('Seeding NexaStore');

  await upsertUser({
    email: 'admin@nexastore.local',
    name: 'مدير المتجر',
    role: Role.ADMIN,
    password: adminPassword,
  });
  await upsertUser({
    email: 'customer@nexastore.local',
    name: 'عميل تجريبي',
    role: Role.CUSTOMER,
    password: customerPassword,
  });

  for (const category of categories) {
    await prisma.category.upsert({
      where: { slug: category.slug },
      update: { name: category.name, description: category.description },
      create: category,
    });
  }

  for (const brand of brands) {
    await prisma.brand.upsert({
      where: { slug: brand.slug },
      update: { name: brand.name },
      create: brand,
    });
  }

  for (const product of products) {
    await upsertProduct(product);
  }

  console.log('Done.');
  console.log('  admin@nexastore.local    ' + (process.env.SEED_ADMIN_PASSWORD ? '(SEED_ADMIN_PASSWORD)' : adminPassword));
  console.log('  customer@nexastore.local ' + (process.env.SEED_CUSTOMER_PASSWORD ? '(SEED_CUSTOMER_PASSWORD)' : customerPassword));
  console.log('  The passwords above are shown once. Set SEED_ADMIN_PASSWORD to choose your own.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
