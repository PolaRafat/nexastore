/**
 * Records the answers a real API gives, so the built storefront can be shown as a
 * static preview where no API can run (a phone opening a file, or a hosted page).
 * The preview is a snapshot, and the page says so; it is never presented as live.
 */
import { writeFile } from 'node:fs/promises';

const api = process.argv[2] ?? 'http://127.0.0.1:4000/api/v1';
const out = process.argv[3] ?? 'src/lib/snapshot-data.json';
const email = process.env.SHOP_EMAIL ?? 'customer@nexastore.local';
const password = process.env.SHOP_PASSWORD ?? 'Customer!Pass123';

const entries = [];

async function call(path, init = {}, auth = true) {
  const response = await fetch(`${api}${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(auth && token ? { authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });
  const body = await response.json().catch(() => null);
  return { status: response.status, body };
}

let token = '';

const login = await call('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }, false);
token = login.body.accessToken;
console.log('login', login.status);

const record = async (key, path, init = {}, auth = true) => {
  const result = await call(path, init, auth);
  entries.push({ key, status: result.status, body: result.body });
  console.log(key, result.status);
};

await record('me', '/me');
await record('categories', '/categories', {}, false);
await record('brands', '/brands', {}, false);
await record('products', '/products?limit=12&sort=newest&page=1', {}, false);
await record('featured', '/products/featured?limit=8', {}, false);
await record('best-sellers', '/products/best-sellers?limit=4', {}, false);

const slugs = ['oversized-hoodie', 'basic-cotton-tee', 'everyday-sneakers', 'canvas-tote-bag'];
for (const slug of slugs) {
  await record(`product:${slug}`, `/products/${slug}`, {}, false);
  await record(`reviews:${slug}`, `/products/${slug}/reviews?page=1&limit=5&sort=newest`, {}, false);
  await record(`related:${slug}`, `/products/${slug}/related?limit=4`, {}, false);
}

await record('orders', '/orders?limit=20');
await record('addresses', '/addresses');
await record('wishlist', '/wishlist');
await record('my-reviews', '/me/reviews');

// Start from an empty cart so the recorded basket is exactly the two lines below.
await call('/cart', { method: 'DELETE' });

// A cart with two real lines, priced by the real API.
const hoodie = entries.find((entry) => entry.key === 'product:oversized-hoodie').body.product;
const tee = entries.find((entry) => entry.key === 'product:basic-cotton-tee').body.product;
const hoodieVariant = hoodie.variants.find((variant) => variant.inStock) ?? hoodie.variants[0];
const teeVariant = tee.variants.find((variant) => variant.inStock) ?? tee.variants[0];
await record('cart-add-1', '/cart/items', { method: 'POST', body: JSON.stringify({ variantId: hoodieVariant.id, quantity: 1 }) });
await record('cart-add-2', '/cart/items', { method: 'POST', body: JSON.stringify({ variantId: teeVariant.id, quantity: 2 }) });
const cart = await call('/cart');
entries.push({ key: 'cart', status: cart.status, body: cart.body });
console.log('cart', cart.status, cart.body?.cart?.items?.length);

await writeFile(out, JSON.stringify(entries, null, 1));
console.log(`wrote ${entries.length} recorded responses to ${out}`);
