/**
 * Development seed data.
 *
 * Run with `npm run db:seed`. It is idempotent: running it twice updates the
 * same rows instead of duplicating them, so it is safe after a reset.
 *
 * The catalog is consumer electronics and tech accessories: seven categories,
 * three NexaStore house lines, fourteen products. Every product has options
 * (colour, sometimes capacity or size) and one variant per combination, each
 * with its own price and stock, so the storefront can show a real buy box.
 *
 * Product images are not uploaded here: the rows point at the art that ships
 * with the storefront (`/img/products/<slug>.svg`), so a seeded catalog looks
 * finished without anyone uploading a file and nothing depends on an ephemeral
 * disk. See apps/web/scripts/generate-product-art.mjs.
 *
 * Four demo orders exist so the review flow has verified purchases behind it:
 * each seeded review hangs off an order item, the way the API requires.
 */
// Reads DATABASE_URL from .env, the same way the server does. Without this the
// seed only works when the variable happens to be exported in the shell.
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import { CouponKind, Prisma, PrismaClient, ProductState, Role } from '@prisma/client';

const prisma = new PrismaClient();
const bcryptCost = Number(process.env.BCRYPT_COST ?? 12);

type SeedOption = { name: string; values: string[] };

type SeedProduct = {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  sku: string;
  categorySlug: string;
  brandSlug: string;
  basePrice: number;
  salePrice?: number;
  /** Price difference between option combinations, e.g. the bigger watch. */
  priceStep?: number;
  featured?: boolean;
  sold: number;
  options: SeedOption[];
};

const categories = [
  { name: 'سماعات', slug: 'audio', description: 'إيربودز وسماعات أوفر إير وصب ووفر' },
  { name: 'ساعات ذكية', slug: 'wearables', description: 'ساعات وبياندات بتتابع صحتك ويومك' },
  { name: 'شواحن', slug: 'chargers', description: 'شواحن سريعة وقواعد شحن لاسلكي' },
  { name: 'باور بانك', slug: 'power-banks', description: 'بطاريات متنقلة تكفي اليوم كله' },
  { name: 'سبيكرات', slug: 'speakers', description: 'سبيكرات بلوتوث للبيت والشغل' },
  { name: 'إكسسوارات', slug: 'accessories', description: 'كابلات وموزعات وحاملات' },
  { name: 'بيت ذكي', slug: 'smart-home', description: 'كاميرات ومقابس بتتحكم فيها من موبايلك' },
];

const brands = [
  { name: 'Nexa', slug: 'nexa' },
  { name: 'Nexa Studio', slug: 'nexa-studio' },
  { name: 'Nexa Home', slug: 'nexa-home' },
];

const products: SeedProduct[] = [
  {
    slug: 'nexa-buds-pro',
    name: 'Nexa Buds Pro',
    tagline: 'إيربودز بعزل ضجيج نشط',
    description:
      'إيربودز لاسلكية بعزل ضجيج نشط حتى ٤٢ ديسيبل، ووضع شفافية يخليك سامع اللي حواليك من غير ما تشيلها. البطارية بتقعد ٨ ساعات في السماعة و٣٢ ساعة مع العلبة، والشحن السريع بيديك ساعة سماع في ٥ دقايق.',
    sku: 'NX-BDS-PRO',
    categorySlug: 'audio',
    brandSlug: 'nexa-studio',
    basePrice: 3499,
    salePrice: 2799,
    featured: true,
    sold: 412,
    options: [{ name: 'اللون', values: ['رمادي فضائي', 'أبيض لؤلؤي'] }],
  },
  {
    slug: 'nexa-buds-air',
    name: 'Nexa Buds Air',
    tagline: 'إيربودز خفيفة للاستخدام اليومي',
    description:
      'إيربودز وزنها ٤.٢ جرام للسماعة، بتقعد ٦ ساعات متواصلة و٢٤ ساعة مع العلبة. مقاومة للعرق والرشاش (IPX4)، واتصال بلوتوث ٥.٣ بيثبت مع الموبايل واللابتوب.',
    sku: 'NX-BDS-AIR',
    categorySlug: 'audio',
    brandSlug: 'nexa',
    basePrice: 1899,
    sold: 268,
    options: [{ name: 'اللون', values: ['أسود', 'أبيض', 'أزرق'] }],
  },
  {
    slug: 'nexa-studio-over-ear',
    name: 'Nexa Studio Over-Ear',
    tagline: 'سماعة أوفر إير للاستوديو',
    description:
      'درايفرات ٤٠ مم بصوت متوازن، وسادات أذن من الجلد الصناعي الناعم، وسماعة بتقعد ٦٠ ساعة على الشحنة الواحدة. بتتوصل بكابل USB-C أو جاك ٣.٥ مم لو حبيت تسمع من غير بلوتوث.',
    sku: 'NX-STD-OE',
    categorySlug: 'audio',
    brandSlug: 'nexa-studio',
    basePrice: 7900,
    salePrice: 6490,
    featured: true,
    sold: 143,
    options: [{ name: 'اللون', values: ['أسود مطفي', 'رمادي حجري'] }],
  },
  {
    slug: 'nexa-speaker-mini',
    name: 'Nexa Speaker Mini',
    tagline: 'سبيكر بلوتوث محمول',
    description:
      'سبيكر ٢٠ وات بصوت أكبر من حجمه، مقاوم للماء IPX7 فينفع على البحر أو في الحمام. ١٨ ساعة تشغيل، وتقدر توصل سبيكرين مع بعض لو عايز صوت ستيريو.',
    sku: 'NX-SPK-MINI',
    categorySlug: 'speakers',
    brandSlug: 'nexa',
    basePrice: 2199,
    sold: 187,
    options: [{ name: 'اللون', values: ['أسود', 'أزرق ليلي'] }],
  },
  {
    slug: 'nexa-watch-s2',
    name: 'Nexa Watch S2',
    tagline: 'ساعة ذكية بشاشة AMOLED',
    description:
      'شاشة AMOLED ١.٤ بوصة دايماً شغالة، ومتابعة لنبض القلب والأكسجين والنوم، وأكتر من ١٠٠ وضع رياضي. بطارية ١٤ يوم في الاستخدام العادي، ومقاومة للماء 5ATM.',
    sku: 'NX-WCH-S2',
    categorySlug: 'wearables',
    brandSlug: 'nexa-studio',
    basePrice: 5400,
    salePrice: 4499,
    priceStep: 400,
    featured: true,
    sold: 231,
    options: [
      { name: 'اللون', values: ['أسود', 'فضي'] },
      { name: 'المقاس', values: ['41 مم', '45 مم'] },
    ],
  },
  {
    slug: 'nexa-band-3',
    name: 'Nexa Band 3',
    tagline: 'بياند خفيف لمتابعة اليوم',
    description:
      'بياند وزنها ٢٤ جرام، شاشة ١.٦ بوصة، وتتابع الخطوات والنبض والنوم. بطارية ١٢ يوم، وسوار سيليكون بيتبدل من غير أدوات.',
    sku: 'NX-BND-3',
    categorySlug: 'wearables',
    brandSlug: 'nexa',
    basePrice: 1349,
    sold: 356,
    options: [{ name: 'اللون', values: ['أسود', 'أزرق'] }],
  },
  {
    slug: 'nexa-power-20k',
    name: 'Nexa Power 20K',
    tagline: 'باور بانك ٢٠٠٠٠ مللي أمبير',
    description:
      'سعة ٢٠٠٠٠ مللي أمبير بشحن سريع ٤٥ وات، بتشحن اللابتوب والموبايل في نفس الوقت من مخرجين USB-C. شاشة صغيرة بتوريك النسبة الباقية، والشحن الكامل بياخد ٢ ساعة.',
    sku: 'NX-PWR-20K',
    categorySlug: 'power-banks',
    brandSlug: 'nexa',
    basePrice: 999,
    sold: 512,
    options: [{ name: 'اللون', values: ['أسود', 'أبيض'] }],
  },
  {
    slug: 'nexa-gan-65',
    name: 'Nexa GaN 65W',
    tagline: 'شاحن GaN بثلاث مخارج',
    description:
      'شاحن GaN صغير الحجم بقدرة ٦٥ وات، بيشحن لابتوب وموبايل وتابلت في نفس الوقت. منافذ ٢× USB-C و١× USB-A، وبيشتغل بجهد ١١٠–٢٤٠ فولت.',
    sku: 'NX-CHG-GAN65',
    categorySlug: 'chargers',
    brandSlug: 'nexa',
    basePrice: 849,
    featured: true,
    sold: 604,
    options: [{ name: 'اللون', values: ['أبيض', 'أسود'] }],
  },
  {
    slug: 'nexa-charge-pad',
    name: 'Nexa Charge Pad',
    tagline: 'قاعدة شحن لاسلكي ٣ في ١',
    description:
      'بتشحن الموبايل والساعة والسماعة في نفس الوقت بقوة ١٥ وات للموبايل. تصميم قائم بيسند الموبايل في وضع مناسب لمكالمات الفيديو، وحماية من السخونة الزيادة.',
    sku: 'NX-CHG-PAD3',
    categorySlug: 'chargers',
    brandSlug: 'nexa-studio',
    basePrice: 1590,
    salePrice: 1290,
    sold: 168,
    options: [{ name: 'اللون', values: ['أبيض', 'أسود'] }],
  },
  {
    slug: 'nexa-cable-usbc',
    name: 'Nexa Cable USB-C',
    tagline: 'كابل مضفّر ١٠٠ وات',
    description:
      'كابل USB-C مضفّر بالنايلون بيتحمل اللف والفتل، بيشحن ١٠٠ وات وبينقل بيانات ٤٨٠ ميجابت. الرأس المعدني مقوى ومختبر على ١٠٠٠٠ عملية وصل وفصل.',
    sku: 'NX-CBL-USBC',
    categorySlug: 'accessories',
    brandSlug: 'nexa',
    basePrice: 249,
    priceStep: 80,
    sold: 890,
    options: [{ name: 'الطول', values: ['١ متر', '٢ متر'] }],
  },
  {
    slug: 'nexa-hub-7',
    name: 'Nexa Hub 7',
    tagline: 'موزع USB-C بسبعة منافذ',
    description:
      'موزع بيحول منفذ USB-C واحد لسبعة: HDMI 4K واثنين USB 3.0 وقارئ كارت SD وmicroSD ومنفذ شبكة وUSB-C للشحن. جسم ألومنيوم بيساعد على التبريد.',
    sku: 'NX-HUB-7',
    categorySlug: 'accessories',
    brandSlug: 'nexa',
    basePrice: 1190,
    sold: 214,
    options: [{ name: 'اللون', values: ['فضي', 'رمادي'] }],
  },
  {
    slug: 'nexa-grip-ring',
    name: 'Nexa Grip Ring',
    tagline: 'حلقة مغناطيسية للموبايل',
    description:
      'حلقة بتتلزق على الموبايل أو الجراب، بتشتغل حامل في إيدك وستاند على الترابيزة، ومغناطيس بيثبتها على قواعد الشحن المغناطيسية.',
    sku: 'NX-GRP-RING',
    categorySlug: 'accessories',
    brandSlug: 'nexa',
    basePrice: 349,
    sold: 431,
    options: [{ name: 'اللون', values: ['أزرق', 'أسود'] }],
  },
  {
    slug: 'nexa-cam-indoor',
    name: 'Nexa Cam Indoor',
    tagline: 'كاميرا مراقبة داخلية',
    description:
      'كاميرا 2K بتدور ٣٦٠ درجة وتتابع الحركة، وبتشوف في الضلمة بالرؤية الليلية. بتسجل على كارت ذاكرة، وبتنبّهك على الموبايل لما تلاقي حركة أو صوت.',
    sku: 'NX-CAM-IN1',
    categorySlug: 'smart-home',
    brandSlug: 'nexa-home',
    basePrice: 1450,
    sold: 122,
    options: [{ name: 'اللون', values: ['أبيض'] }],
  },
  {
    slug: 'nexa-plug-mini',
    name: 'Nexa Plug Mini',
    tagline: 'مقبس ذكي واي فاي',
    description:
      'مقبس صغير بيخليك تشغّل أي جهاز من الموبايل، وتعمله جدول تشغيل وإطفاء. بيقرأ استهلاك الكهرباء وبيشتغل مع أليكسا وجوجل.',
    sku: 'NX-PLG-MINI',
    categorySlug: 'smart-home',
    brandSlug: 'nexa-home',
    basePrice: 399,
    sold: 298,
    options: [{ name: 'اللون', values: ['أبيض'] }],
  },
];

/** Deterministic stock so the seed is reproducible; a few lines sell out. */
const stockPlan = [24, 6, 0, 18, 3, 12, 40, 9, 0, 15, 7, 22];

type DemoItem = { slug: string; rating: number; body: string };

type DemoOrder = {
  email: string;
  number: string;
  idempotencyKey: string;
  daysAgo: number;
  items: DemoItem[];
};

const demoOrders: DemoOrder[] = [
  {
    email: 'customer@nexastore.local',
    number: 'NX-DEMO-1001',
    idempotencyKey: 'seed-demo-order-1001',
    daysAgo: 24,
    items: [
      { slug: 'nexa-buds-pro', rating: 5, body: 'العزل ممتاز في المواصلات، والصوت نضيف. الشحن السريع فعلاً بيقعد معايا اليوم كله.' },
      { slug: 'nexa-gan-65', rating: 4, body: 'صغير وبيسخنش، بيشحن اللابتوب والموبايل مع بعض. بس الكابل مش في العلبة.' },
      { slug: 'nexa-cable-usbc', rating: 5, body: 'الكابل متين والمضفّر مريح، شغال على الشحن السريع من غير أي مشكلة.' },
    ],
  },
  {
    email: 'sara@nexastore.local',
    number: 'NX-DEMO-1002',
    idempotencyKey: 'seed-demo-order-1002',
    daysAgo: 17,
    items: [
      { slug: 'nexa-buds-pro', rating: 4, body: 'السماعة مريحة جدًا في الودان والبطارية كويسة، بس التاتش حساس زيادة شوية.' },
      { slug: 'nexa-watch-s2', rating: 5, body: 'الشاشة واضحة في الشمس، والبطارية قعدت معايا ١٢ يوم. مقاس 41 مناسب لمعصمي.' },
      { slug: 'nexa-charge-pad', rating: 5, body: 'شكلها شيك على التسريحة وبتشحن التلاتة في نفس الوقت من غير زحمة كابلات.' },
    ],
  },
  {
    email: 'omar@nexastore.local',
    number: 'NX-DEMO-1003',
    idempotencyKey: 'seed-demo-order-1003',
    daysAgo: 11,
    items: [
      { slug: 'nexa-studio-over-ear', rating: 5, body: 'الصوت متوازن والوسادات مريحة لساعات. أحسن سماعة جربتها في السعر ده.' },
      { slug: 'nexa-speaker-mini', rating: 4, body: 'صوت عالي بالنسبة لحجمها، واخدتها البحر واشتغلت عادي بعد ما اتغطست.' },
      { slug: 'nexa-power-20k', rating: 5, body: 'بتشحن اللابتوب والموبايل مرة واحدة، والنسبة اللي على الشاشة بتريحك من التخمين.' },
      { slug: 'nexa-cable-usbc', rating: 4, body: 'كابل كويس وطويل، بس العلبة كانت مفتوحة شوية لما وصل.' },
    ],
  },
  {
    email: 'nour@nexastore.local',
    number: 'NX-DEMO-1004',
    idempotencyKey: 'seed-demo-order-1004',
    daysAgo: 6,
    items: [
      { slug: 'nexa-watch-s2', rating: 4, body: 'ساعة جميلة والخطوات والنوم دقيقين، بس التطبيق محتاج شغل في الترجمة.' },
      { slug: 'nexa-band-3', rating: 5, body: 'خفيفة لدرجة إني بنساها على إيدي، والبطارية بتقعد أسبوعين تقريبًا.' },
      { slug: 'nexa-hub-7', rating: 5, body: 'الموزع حل مشكلة الشاشة الخارجية مع اللابتوب، ومفيش سخونة.' },
      { slug: 'nexa-plug-mini', rating: 4, body: 'بتوصل بسهولة مع الواي فاي والجدولة شغالة تمام، بس المقاس كبير شوية على المقبس.' },
      { slug: 'nexa-cam-indoor', rating: 5, body: 'الصورة بالليل واضحة والإشعارات بتوصل بسرعة. ركبتها في دقيقة.' },
      { slug: 'nexa-grip-ring', rating: 4, body: 'الحلقة مريحة وبتثبت كويس على القاعدة المغناطيسية في العربية.' },
    ],
  },
];

/** The old clothing catalog this seed replaced, kept so a re-run cleans up. */
const legacySlugs = ['basic-cotton-tee', 'oversized-hoodie', 'everyday-sneakers', 'canvas-tote-bag'];
const legacyCategories = ['clothing', 'shoes'];
const legacyBrands = ['oryx', 'bella'];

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

/**
 * Fills the folded search text. It uses the database function the phase 4
 * migration created, the same one the API calls after every catalog write, so
 * the seed cannot produce a product that search does not know about.
 */
async function refreshSearchText(productId: string): Promise<void> {
  await prisma.$executeRaw`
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

/**
 * Points the product at the art that ships with the storefront. Two images per
 * product: the studio shot and a tighter angle for the gallery.
 */
async function upsertSeedImages(productId: string, slug: string, name: string): Promise<void> {
  const images = [
    { key: `seed/${slug}.svg`, url: `/img/products/${slug}.svg`, position: 0, alt: name },
    { key: `seed/${slug}-detail.svg`, url: `/img/products/${slug}-detail.svg`, position: 1, alt: `${name} — لقطة قريبة` },
  ];

  for (const image of images) {
    await prisma.productImage.upsert({
      where: { storageKey: image.key },
      update: { url: image.url, alt: image.alt, position: image.position, width: 1000, height: 1000 },
      create: {
        productId,
        storageKey: image.key,
        url: image.url,
        alt: image.alt,
        position: image.position,
        width: 1000,
        height: 1000,
      },
    });
  }
}

function stockFor(index: number): number {
  return stockPlan[index % stockPlan.length] as number;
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
      unitsSold: product.sold,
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
      unitsSold: product.sold,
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

  const step = product.priceStep ?? 0;

  for (const [index, combination] of combinations.entries()) {
    const skuSuffix = combination
      .map((entry) => entry.value.replace(/\s+/g, '-'))
      .join('-');
    const optionKey = combination
      .map((entry) => `${entry.optionName}=${entry.value}`)
      .sort()
      .join('|');

    const price = product.basePrice + index * step;
    const variant = await prisma.productVariant.upsert({
      where: { sku: `${product.sku}-${skuSuffix}` },
      update: {
        price,
        salePrice: product.salePrice === undefined ? null : product.salePrice + index * step,
        stockOnHand: stockFor(index),
        optionKey,
        position: index,
        isActive: true,
      },
      create: {
        productId: saved.id,
        sku: `${product.sku}-${skuSuffix}`,
        price,
        salePrice: product.salePrice === undefined ? null : product.salePrice + index * step,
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
  await refreshSearchText(saved.id);
  await upsertSeedImages(saved.id, product.slug, product.name);

  console.log(`  ${product.name}: ${combinations.length} variants`);
}

async function upsertUser(options: {
  email: string;
  name: string;
  role: Role;
  password: string;
  phone?: string;
}): Promise<void> {
  // An existing account keeps its password: re-seeding a live demo must not
  // silently change the credentials someone is holding.
  const existing = await prisma.user.findUnique({ where: { email: options.email }, select: { id: true } });
  if (existing) {
    await prisma.user.update({
      where: { email: options.email },
      data: { name: options.name, role: options.role, status: 'ACTIVE' },
    });
    return;
  }

  const passwordHash = await bcrypt.hash(options.password, bcryptCost);
  await prisma.user.create({
    data: {
      email: options.email,
      name: options.name,
      role: options.role,
      passwordHash,
      status: 'ACTIVE',
      ...(options.phone ? { phone: options.phone } : {}),
      emailVerifiedAt: new Date(),
    },
  });
}

/**
 * Two coupons that between them exercise both kinds: a percentage with a cap,
 * and a fixed amount with a minimum subtotal. Idempotent by code.
 */
const coupons = [
  {
    code: 'WELCOME10',
    kind: CouponKind.PERCENT,
    percentBps: 1000,
    fixedAmount: null,
    minSubtotal: 0,
    maxDiscount: 500,
    globalLimit: null,
    perUserLimit: 1,
  },
  {
    code: 'SAVE100',
    kind: CouponKind.FIXED,
    percentBps: null,
    fixedAmount: 100,
    minSubtotal: 800,
    maxDiscount: null,
    globalLimit: 500,
    perUserLimit: 2,
  },
];

async function upsertCoupons(): Promise<void> {
  for (const coupon of coupons) {
    await prisma.coupon.upsert({
      where: { code: coupon.code },
      update: { ...coupon, isActive: true },
      create: {
        ...coupon,
        // Already running, never expiring: a demo coupon that cannot be used is
        // worse than no demo coupon.
        startsAt: new Date('2025-01-01T00:00:00.000Z'),
        endsAt: null,
        isActive: true,
      },
    });
  }
}

/**
 * The demo orders the seed used to create for the old catalog. They are the
 * seed's own rows, so replacing them is safe; anything the shopper ordered is
 * left alone.
 */
async function clearLegacyDemoOrders(): Promise<void> {
  const legacy = await prisma.order.findMany({
    where: { number: 'NX-DEMO-0001' },
    select: { id: true, items: { select: { id: true } } },
  });

  for (const order of legacy) {
    const itemIds = order.items.map((item) => item.id);
    await prisma.review.deleteMany({ where: { verifiedOrderItemId: { in: itemIds } } });
    await prisma.orderItem.deleteMany({ where: { orderId: order.id } });
    await prisma.orderStatusEvent.deleteMany({ where: { orderId: order.id } });
    await prisma.payment.deleteMany({ where: { orderId: order.id } });
    await prisma.order.delete({ where: { id: order.id } });
    console.log(`  removed legacy demo order ${order.id}`);
  }
}

/** One delivered order per demo customer, with a published review on each line. */
async function upsertDemoOrder(order: DemoOrder): Promise<void> {
  const customer = await prisma.user.findUniqueOrThrow({ where: { email: order.email } });

  const existing = await prisma.order.findUnique({
    where: { userId_idempotencyKey: { userId: customer.id, idempotencyKey: order.idempotencyKey } },
    select: { id: true, number: true },
  });
  if (existing) {
    console.log(`  demo order ${existing.number} already there`);
    return;
  }

  const slugs = order.items.map((item) => item.slug);
  const found = await prisma.product.findMany({
    where: { slug: { in: slugs }, status: ProductState.ACTIVE },
    include: {
      category: true,
      variants: {
        orderBy: { position: 'asc' },
        take: 1,
        include: { optionValues: { include: { optionValue: { include: { option: true } } } } },
      },
    },
  });

  const lines = order.items.flatMap((item) => {
    const product = found.find((candidate) => candidate.slug === item.slug);
    const variant = product?.variants[0];
    if (!product || !variant) return [];

    const unitPrice = variant.salePrice ?? variant.price;
    return [
      {
        product,
        variant,
        unitPrice,
        quantity: 1,
        label: [...variant.optionValues]
          .sort((a, b) => a.optionValue.option.position - b.optionValue.option.position)
          .map((entry) => entry.optionValue.value)
          .join(' / '),
        lineSubtotal: unitPrice.mul(1),
        rating: item.rating,
        body: item.body,
      },
    ];
  });

  if (lines.length === 0) return;

  const subtotal = lines.reduce((total, line) => total.add(line.lineSubtotal), new Prisma.Decimal(0));
  const placedAt = new Date(Date.now() - order.daysAgo * 24 * 60 * 60 * 1000);

  const created = await prisma.order.create({
    data: {
      userId: customer.id,
      number: order.number,
      status: 'DELIVERED',
      paymentMethod: 'COD',
      emailSnapshot: customer.email,
      customerName: customer.name,
      phoneSnapshot: customer.phone ?? '+201000000000',
      shippingAddress: {
        recipient: customer.name,
        phone: customer.phone ?? '+201000000000',
        country: 'EG',
        region: 'القاهرة',
        city: 'مدينة نصر',
        line1: '١٢ شارع عباس العقاد',
        label: 'البيت',
      },
      currency: 'EGP',
      subtotal,
      discount: 0,
      shipping: 0,
      total: subtotal,
      idempotencyKey: order.idempotencyKey,
      requestHash: 'seed',
      placedAt,
      items: {
        create: lines.map((line) => ({
          variantId: line.variant.id,
          productId: line.product.id,
          categoryIdAtSale: line.product.categoryId,
          productName: line.product.name,
          variantLabel: line.label,
          skuSnapshot: line.variant.sku,
          categoryName: line.product.category.name,
          unitPrice: line.unitPrice,
          quantity: line.quantity,
          lineSubtotal: line.lineSubtotal,
        })),
      },
      statusEvents: {
        create: [
          { toStatus: 'CONFIRMED', fromStatus: 'PENDING', createdAt: new Date(placedAt.getTime() + 2 * 60 * 60 * 1000) },
          { toStatus: 'PROCESSING', fromStatus: 'CONFIRMED', createdAt: new Date(placedAt.getTime() + 20 * 60 * 60 * 1000) },
          { toStatus: 'SHIPPED', fromStatus: 'PROCESSING', createdAt: new Date(placedAt.getTime() + 30 * 60 * 60 * 1000) },
          { toStatus: 'DELIVERED', fromStatus: 'SHIPPED', createdAt: new Date(placedAt.getTime() + 2 * 24 * 60 * 60 * 1000) },
        ],
      },
    },
    include: { items: true },
  });

  for (const item of created.items) {
    const line = lines.find((candidate) => candidate.variant.id === item.variantId);
    if (!line) continue;
    await prisma.product.update({
      where: { id: item.productId },
      data: { unitsSold: { increment: item.quantity } },
    });

    const alreadyReviewed = await prisma.review.findUnique({
      where: { userId_productId: { userId: customer.id, productId: item.productId } },
      select: { id: true },
    });
    if (alreadyReviewed) continue;

    await prisma.review.create({
      data: {
        userId: customer.id,
        productId: item.productId,
        verifiedOrderItemId: item.id,
        rating: line.rating,
        body: line.body,
        state: 'PUBLISHED',
        moderatedAt: placedAt,
        createdAt: new Date(placedAt.getTime() + 3 * 24 * 60 * 60 * 1000),
      },
    });
  }

  // A delivered cash order is a paid one: the courier collected it, so the demo
  // data records the payment the admin panel reads.
  await prisma.payment.create({
    data: {
      orderId: created.id,
      provider: created.paymentMethod,
      state: 'PAID',
      attempt: 1,
      amount: created.total,
      currency: created.currency,
      settledAt: new Date(placedAt.getTime() + 2 * 24 * 60 * 60 * 1000),
    },
  });

  console.log(`  demo order ${created.number} for ${customer.email}: ${lines.length} lines`);
}

/** Recomputes the rating columns the storefront reads from every published review. */
async function refreshRatings(): Promise<void> {
  await prisma.$executeRaw`
    UPDATE "Product" p
    SET "ratingAvg" = COALESCE(r."avg", 0), "reviewCount" = COALESCE(r."count", 0)
    FROM (
      SELECT "productId", AVG("rating")::numeric(3,2) AS "avg", COUNT(*)::int AS "count"
      FROM "Review" WHERE "state" = 'PUBLISHED' GROUP BY "productId"
    ) AS r
    WHERE p."id" = r."productId"
  `;
  await prisma.$executeRaw`
    UPDATE "Product" p SET "ratingAvg" = 0, "reviewCount" = 0
    WHERE NOT EXISTS (SELECT 1 FROM "Review" r WHERE r."productId" = p."id" AND r."state" = 'PUBLISHED')
  `;
}

/** Anything the old catalog left behind stops being shoppable. */
async function archiveLegacyCatalog(): Promise<void> {
  const slugs = products.map((product) => product.slug);
  const archived = await prisma.product.updateMany({
    where: { slug: { notIn: slugs }, status: { not: ProductState.ARCHIVED } },
    data: { status: ProductState.ARCHIVED, isFeatured: false },
  });

  await prisma.category.updateMany({ where: { slug: { in: legacyCategories } }, data: { isActive: false } });
  await prisma.brand.updateMany({ where: { slug: { in: legacyBrands } }, data: { isActive: false } });

  if (archived.count > 0) console.log(`  archived ${archived.count} products from the old catalog`);
}

async function main(): Promise<void> {
  const generatedAdminPassword = randomBytes(9).toString('base64url');
  const generatedCustomerPassword = randomBytes(9).toString('base64url');
  const reviewerPassword = process.env.SEED_REVIEWER_PASSWORD ?? randomBytes(9).toString('base64url');
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? generatedAdminPassword;
  const customerPassword = process.env.SEED_CUSTOMER_PASSWORD ?? generatedCustomerPassword;

  console.log('Seeding NexaStore');

  await upsertUser({
    email: 'admin@nexastore.local',
    name: 'مدير المتجر',
    role: Role.ADMIN,
    password: adminPassword,
  });
  // The account the public README can document: every admin screen opens, and
  // every write is refused by the API. Its password is meant to be public.
  await upsertUser({
    email: 'reviewer@nexastore.local',
    name: 'مراجع تجريبي',
    role: Role.REVIEWER,
    password: reviewerPassword,
  });
  await upsertUser({
    email: 'customer@nexastore.local',
    name: 'عميل تجريبي',
    role: Role.CUSTOMER,
    password: customerPassword,
  });
  await upsertUser({ email: 'sara@nexastore.local', name: 'سارة محمود', role: Role.CUSTOMER, password: randomBytes(12).toString('base64url') });
  await upsertUser({ email: 'omar@nexastore.local', name: 'عمر خالد', role: Role.CUSTOMER, password: randomBytes(12).toString('base64url') });
  await upsertUser({ email: 'nour@nexastore.local', name: 'نور حسن', role: Role.CUSTOMER, password: randomBytes(12).toString('base64url') });

  for (const category of categories) {
    await prisma.category.upsert({
      where: { slug: category.slug },
      update: { name: category.name, description: category.description, isActive: true },
      create: { ...category, isActive: true },
    });
  }

  for (const brand of brands) {
    await prisma.brand.upsert({
      where: { slug: brand.slug },
      update: { name: brand.name, isActive: true },
      create: { ...brand, isActive: true },
    });
  }

  for (const product of products) {
    await upsertProduct(product);
  }

  await archiveLegacyCatalog();
  await upsertCoupons();
  await clearLegacyDemoOrders();

  for (const order of demoOrders) {
    await upsertDemoOrder(order);
  }

  await refreshRatings();

  console.log('Done.');
  console.log('  admin@nexastore.local    ' + (process.env.SEED_ADMIN_PASSWORD ? '(SEED_ADMIN_PASSWORD)' : adminPassword));
  console.log('  reviewer@nexastore.local ' + (process.env.SEED_REVIEWER_PASSWORD ? '(SEED_REVIEWER_PASSWORD)' : reviewerPassword));
  console.log('  customer@nexastore.local ' + (process.env.SEED_CUSTOMER_PASSWORD ? '(SEED_CUSTOMER_PASSWORD)' : customerPassword));
  console.log('  The passwords above are shown once, and only for accounts created by this run.');
  console.log(`  legacy slugs kept archived: ${legacySlugs.join(', ')}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
