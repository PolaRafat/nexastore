import { readFileSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import type request from 'supertest';
import { createUserDirectly, signIn } from './app.js';

type Api = ReturnType<typeof import('./app.js').createTestApp>['api'];

export const ADMIN_EMAIL = 'admin@nexastore.test';
export const ADMIN_PASSWORD = 'Admin!2345';
export const CUSTOMER_EMAIL = 'customer@nexastore.test';
export const CUSTOMER_PASSWORD = 'Customer!2345';

/** A real 800x800 PNG from the repository, so upload tests use a real image. */
export const SAMPLE_PNG = readFileSync(
  path.join(import.meta.dirname, '..', '..', 'prisma', 'seed-images', 'basic-cotton-tee.png'),
);

export async function signInAsAdmin(api: Api): Promise<string> {
  await createUserDirectly({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD, role: 'ADMIN' });
  const { accessToken } = await signIn(api, ADMIN_EMAIL, ADMIN_PASSWORD);
  return accessToken ?? '';
}

export async function signInAsCustomer(api: Api): Promise<string> {
  await createUserDirectly({ email: CUSTOMER_EMAIL, password: CUSTOMER_PASSWORD });
  const { accessToken } = await signIn(api, CUSTOMER_EMAIL, CUSTOMER_PASSWORD);
  return accessToken ?? '';
}

let counter = 0;
function unique(prefix: string): string {
  counter += 1;
  return `${prefix}-${process.pid}-${counter}`;
}

export type Category = { id: string; name: string; slug: string };
export type Brand = { id: string; name: string; slug: string };

export async function createCategory(
  api: Api,
  token: string,
  overrides: Record<string, unknown> = {},
): Promise<Category> {
  const response = await api
    .post('/api/v1/admin/categories')
    .set('Authorization', `Bearer ${token}`)
    .send({ name: unique('قسم'), ...overrides });

  if (response.status !== 201) {
    throw new Error(`category create failed: ${response.status} ${JSON.stringify(response.body)}`);
  }
  return response.body.category as Category;
}

export async function createBrand(
  api: Api,
  token: string,
  overrides: Record<string, unknown> = {},
): Promise<Brand> {
  const response = await api
    .post('/api/v1/admin/brands')
    .set('Authorization', `Bearer ${token}`)
    .send({ name: unique('ماركة'), ...overrides });

  if (response.status !== 201) {
    throw new Error(`brand create failed: ${response.status} ${JSON.stringify(response.body)}`);
  }
  return response.body.brand as Brand;
}

export type ProductPayload = {
  name: string;
  description: string;
  sku: string;
  categoryId: string;
  brandId: string;
  status?: 'DRAFT' | 'ACTIVE';
  isFeatured?: boolean;
  slug?: string;
  options: Array<{ name: string; values: string[] }>;
  variants: Array<{
    sku: string;
    price: number;
    salePrice?: number | null;
    stockOnHand?: number;
    optionValues: Record<string, string>;
  }>;
};

/** A two-colour, one-size product: two variants, both in stock. */
export function productPayload(categoryId: string, brandId: string, overrides: Partial<ProductPayload> = {}): ProductPayload {
  const suffix = unique('P');
  return {
    name: 'تيشيرت قطن أساسي',
    description: 'تيشيرت قطن مئة بالمئة بقصة مستقيمة، مناسب للاستخدام اليومي.',
    sku: `SKU-${suffix}`,
    categoryId,
    brandId,
    status: 'ACTIVE',
    options: [{ name: 'اللون', values: ['أحمر', 'أزرق'] }],
    variants: [
      { sku: `SKU-${suffix}-RED`, price: 500, stockOnHand: 10, optionValues: { اللون: 'أحمر' } },
      { sku: `SKU-${suffix}-BLUE`, price: 550, stockOnHand: 4, optionValues: { اللون: 'أزرق' } },
    ],
    ...overrides,
  };
}

export async function createProduct(
  api: Api,
  token: string,
  payload: ProductPayload,
): Promise<request.Response> {
  return api.post('/api/v1/admin/products').set('Authorization', `Bearer ${token}`).send(payload);
}

export async function createProductOrThrow(
  api: Api,
  token: string,
  payload: ProductPayload,
): Promise<Record<string, any>> {
  const response = await createProduct(api, token, payload);
  if (response.status !== 201) {
    throw new Error(`product create failed: ${response.status} ${JSON.stringify(response.body)}`);
  }
  return response.body.product;
}

/** Empties the upload folder so one test cannot see another test's files. */
export async function resetUploads(): Promise<void> {
  const dir = process.env.UPLOAD_DIR ?? '/tmp/nexastore-test-uploads';
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
}
