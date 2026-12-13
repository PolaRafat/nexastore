import request from 'supertest';
import { buildApp } from '../../src/app.js';
import { loadConfig, type Config } from '../../src/config/env.js';
import { prisma } from './db.js';
import type { PaymentGateways } from '../../src/shared/payments/gateways.js';

/**
 * Builds a real app (real middleware, real database) with the test environment.
 * `overrides` lets a single test change one setting, e.g. a tight rate limit.
 * `dependencies` lets a test swap the card gateway for a fake, which is how the
 * whole payment flow runs without a Stripe account.
 */
export function createTestApp(
  overrides: Record<string, string> = {},
  dependencies: { gateways?: PaymentGateways } = {},
) {
  const config: Config = loadConfig({ ...process.env, ...overrides });
  const application = buildApp(config, { prisma, gateways: dependencies.gateways });
  return { ...application, config, api: request(application.app) };
}

export const DEFAULT_PASSWORD = 'Str0ngPass!23';

export async function registerUser(
  api: ReturnType<typeof createTestApp>['api'],
  overrides: { email?: string; password?: string; name?: string } = {},
) {
  const email =
    overrides.email ?? `pola.${Date.now()}.${Math.random().toString(16).slice(2)}@example.com`;
  const password = overrides.password ?? DEFAULT_PASSWORD;

  const response = await api.post('/api/v1/auth/register').send({
    name: overrides.name ?? 'Pola Rafat',
    email,
    password,
  });

  return { response, email, password };
}

/** Pulls the refresh cookie pair out of a Set-Cookie header, ready to send back. */
export function readRefreshCookie(response: request.Response): {
  cookiePair: string;
  setCookieHeader: string;
} {
  const headers = (response.headers['set-cookie'] ?? []) as unknown as string[];
  const setCookieHeader = headers.find((cookie) => cookie.startsWith('nx_refresh=')) ?? '';
  const cookiePair = setCookieHeader.split(';')[0] ?? '';
  return { cookiePair, setCookieHeader };
}

/** Signs a user in through the real endpoint and returns what it issued. */
export async function signIn(
  api: ReturnType<typeof createTestApp>['api'],
  email: string,
  password: string = DEFAULT_PASSWORD,
) {
  const response = await api.post('/api/v1/auth/login').send({ email, password });
  const { cookiePair, setCookieHeader } = readRefreshCookie(response);

  return {
    response,
    accessToken: response.body?.accessToken as string | undefined,
    cookiePair,
    setCookieHeader,
    refreshToken: cookiePair.split('=')[1] ?? '',
  };
}

/** Creates a user directly in the database, for states the API will not create. */
export async function createUserDirectly(options: {
  email: string;
  password: string;
  role?: 'CUSTOMER' | 'ADMIN';
  status?: 'ACTIVE' | 'SUSPENDED';
  emailVerifiedAt?: Date | null;
}) {
  const bcrypt = await import('bcrypt');
  return prisma.user.create({
    data: {
      email: options.email.toLowerCase(),
      name: 'Direct User',
      passwordHash: await bcrypt.default.hash(options.password, 10),
      role: options.role ?? 'CUSTOMER',
      status: options.status ?? 'ACTIVE',
      emailVerifiedAt: options.emailVerifiedAt ?? null,
    },
  });
}
