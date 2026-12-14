import axios, { type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import raw from './snapshot-data.json';
import { api } from './api';

/**
 * A snapshot build serves recorded API answers instead of calling a server.
 *
 * It exists for exactly one job: showing the storefront where no API can run, such
 * as a single HTML file opened on a phone. It is not a mock of the shop's rules —
 * every price, stock number and order in it was answered by the real API and
 * recorded, and the page carries a banner saying so.
 */
export const SNAPSHOT_MODE = import.meta.env.VITE_SNAPSHOT === '1';

type Recorded = { key: string; status: number; body: unknown };

const recorded = raw as Recorded[];
const byKey = new Map(recorded.map((entry) => [entry.key, entry]));

/** Product photos are embedded in the snapshot so it renders with no network. */
const photos: Record<string, string> = (() => {
  const modules = import.meta.glob('../assets/snapshot/*.jpg', { eager: true, query: '?inline', import: 'default' }) as Record<string, string>;
  const map: Record<string, string> = {};
  for (const [path, url] of Object.entries(modules)) {
    const slug = path.split('/').pop()?.replace('.jpg', '') ?? '';
    map[slug] = url;
  }
  return map;
})();

/** The homepage photograph, embedded the same way, for the offline preview. */
export function snapshotHero(): string | null {
  return photos['hero-rail'] ?? null;
}

export function snapshotPhoto(url: string): string | null {
  const slug = url.split('/').pop()?.replace(/\.(png|jpe?g|webp)$/i, '');
  return slug && photos[slug] ? photos[slug] : null;
}

function keyFor(config: InternalAxiosRequestConfig): string | null {
  const url = (config.url ?? '').replace(/^.*\/api\/v1/, '').replace(/^\//, '');
  const method = (config.method ?? 'get').toLowerCase();
  const [path] = url.split('?');

  if (path === 'auth/refresh') return 'me';
  if (path === 'me') return 'me';
  if (path === 'me/reviews') return 'my-reviews';
  if (path === 'categories') return 'categories';
  if (path === 'brands') return 'brands';
  if (path === 'products') return 'products';
  if (path === 'products/featured') return 'featured';
  if (path === 'products/best-sellers') return 'best-sellers';
  if (path === 'cart') return 'cart';
  if (path === 'cart/items' && method === 'post') return 'cart-add-2';
  if (path === 'orders') return 'orders';
  if (path === 'addresses') return 'addresses';
  if (path === 'wishlist') return 'wishlist';

  const productMatch = path?.match(/^products\/([^/]+)(\/(reviews|related))?$/);
  if (productMatch) {
    const [, slug, , kind] = productMatch;
    if (kind === 'reviews') return `reviews:${decodeURIComponent(slug)}`;
    if (kind === 'related') return `related:${decodeURIComponent(slug)}`;
    return `product:${decodeURIComponent(slug)}`;
  }

  return null;
}

/** Rewrites recorded image URLs to the embedded photos. */
function withLocalPhotos(body: unknown): unknown {
  const walk = (value: unknown): unknown => {
    if (typeof value === 'string') return snapshotPhoto(value) ?? value;
    if (Array.isArray(value)) return value.map(walk);
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, inner]) => [key, walk(inner)]));
    }
    return value;
  };
  return walk(body);
}

const adapter: AxiosAdapter = async (config) => {
  const key = keyFor(config);
  const entry = key ? byKey.get(key) : undefined;

  // A little delay keeps the loading skeletons visible, the way a real request would.
  await new Promise((resolve) => setTimeout(resolve, 120));

  if (!entry) {
    return {
      data: { error: { code: 'SNAPSHOT', message: 'This action is not part of the preview.' } },
      status: 503,
      statusText: 'Snapshot',
      headers: {},
      config,
    };
  }

  const body =
    key === 'auth/refresh'
      ? { accessToken: 'snapshot-token', expiresIn: 900 }
      : withLocalPhotos(entry.body);

  return { data: body, status: entry.status, statusText: 'OK', headers: {}, config };
};

/** Installs the adapter on the shared axios defaults, so refresh() is covered too. */
export function installSnapshot(): void {
  // The app's instance was created with axios.create, which copies the defaults at
  // that moment: both have to be pointed at the recorded answers.
  api.defaults.adapter = adapter;
  axios.defaults.adapter = adapter;
}
