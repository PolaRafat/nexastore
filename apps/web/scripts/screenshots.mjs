/**
 * Takes the visual proof for a phase: the real storefront, running in a real
 * browser, talking to the real API. Phone width and desktop width for the pages
 * that matter, plus the state a shopper actually reaches (a cart with lines, a
 * checkout with an address).
 *
 * Run with the API on :4000 and the dev server on :5173:
 *   node scripts/screenshots.mjs http://127.0.0.1:5173 /downloads/phase6-screens
 */
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';

const base = process.argv[2] ?? 'http://127.0.0.1:5173';
const outDir = process.argv[3] ?? '/downloads/phase6-screens';
const email = process.env.SHOP_EMAIL ?? 'customer@nexastore.local';
const password = process.env.SHOP_PASSWORD ?? 'Customer!Pass123';

await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-device-scale-factor=2'],
});

const viewports = [
  { name: 'phone', width: 390, height: 844, isMobile: true },
  { name: 'desktop', width: 1440, height: 900, isMobile: false },
];

async function settle(page) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(600);
}

for (const viewport of viewports) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: 2,
    isMobile: viewport.isMobile,
    hasTouch: viewport.isMobile,
    locale: 'ar-EG',
  });
  const page = await context.newPage();

  // Home
  await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
  await settle(page);
  await page.screenshot({ path: `${outDir}/01-home-${viewport.name}.png`, fullPage: false });

  // Catalog
  await page.goto(`${base}/shop`, { waitUntil: 'domcontentloaded' });
  await settle(page);
  await page.screenshot({ path: `${outDir}/02-catalog-${viewport.name}.png`, fullPage: false });

  // Product page
  await page.goto(`${base}/product/oversized-hoodie`, { waitUntil: 'domcontentloaded' });
  await settle(page);
  await page.screenshot({ path: `${outDir}/03-product-${viewport.name}.png`, fullPage: false });

  console.log('step: login', viewport.name);
  // Sign in, so the cart and checkout are a customer's, not a guest's.
  await page.goto(`${base}/login`, { waitUntil: 'domcontentloaded' });
  await settle(page);
  await page.fill('#email', email);
  await page.fill('#password', password);
  await page.click('button[type=submit]');
  await page.waitForURL(/account/, { timeout: 15000 }).catch((error) => console.log('login redirect failed:', error.message.slice(0, 120)));
  await settle(page);

  console.log('step: cart', viewport.name, 'url=', page.url());
  // Two lines in the cart, added through the same API the page uses, so the
  // screenshot shows the real cart the API priced (not a hand-built DOM state).
  const request = context.request;
  for (const slug of ['oversized-hoodie', 'basic-cotton-tee']) {
    const product = await request.get(`${base}/api/v1/products/${slug}`);
    const body = await product.json();
    const variant = body.product.variants.find((entry) => entry.inStock) ?? body.product.variants[0];
    const added = await request.post(`${base}/api/v1/cart/items`, { data: { variantId: variant.id, quantity: 1 } });
    console.log('cart add', slug, added.status());
  }
  await page.goto(`${base}/cart`, { waitUntil: 'domcontentloaded' });
  await settle(page);
  await page.screenshot({ path: `${outDir}/04-cart-${viewport.name}.png`, fullPage: false });

  console.log('step: checkout', viewport.name);
  // Checkout
  await page.goto(`${base}/checkout`, { waitUntil: 'domcontentloaded' });
  await settle(page);
  await page.screenshot({ path: `${outDir}/05-checkout-${viewport.name}.png`, fullPage: false });

  // Account (proves the session survived the reload)
  await page.goto(`${base}/account`, { waitUntil: 'domcontentloaded' });
  await settle(page);
  await page.screenshot({ path: `${outDir}/06-account-${viewport.name}.png`, fullPage: false });

  await context.close();
}

await browser.close();
console.log(`screenshots written to ${outDir}`);
