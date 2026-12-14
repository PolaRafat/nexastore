import { z } from 'zod';

/**
 * Every setting the API reads from the environment, in one place.
 * If a required value is missing or malformed the process refuses to start,
 * instead of failing later at the first request.
 */

const flag = (fallback: 'true' | 'false') =>
  z
    .enum(['true', 'false'])
    .default(fallback)
    .transform((value) => value === 'true');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters long'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(86_400).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  BCRYPT_COST: z.coerce.number().int().min(10).max(15).default(12),
  CORS_ORIGINS: z.string().default(''),
  COOKIE_SECURE: flag('false'),
  REQUIRE_EMAIL_VERIFICATION: flag('false'),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(1),
  RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(300),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(20),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  // Where uploaded product images are written. Relative paths resolve from the
  // folder the API is started in.
  UPLOAD_DIR: z.string().min(1).default('uploads'),
  MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(25).default(5),
  // How long a guest cart survives without being touched. A customer cart never
  // expires.
  GUEST_CART_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  // The most of one option a single order may contain, whatever the stock says.
  MAX_LINE_QUANTITY: z.coerce.number().int().min(1).max(1000).default(20),
  // false: a review appears as soon as it is written. true: it waits for an
  // admin to publish it, and does not count towards the product rating until then.
  REVIEWS_REQUIRE_MODERATION: flag('false'),
  REVIEW_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(10),
  // Set to the public address of this API (e.g. https://api.example.com) so image
  // URLs are absolute. Empty means the URLs are relative and the frontend adds
  // its own API origin.
  PUBLIC_ASSET_BASE_URL: z.string().default(''),
  // Flat delivery fee added to every order, in EGP. Zero means delivery is free.
  SHIPPING_FLAT_FEE: z
    .string()
    .regex(/^\d{1,7}(\.\d{1,2})?$/, 'Use a plain amount with up to two decimals, e.g. 50 or 49.90.')
    .default('50'),
  // Goods worth this much or more ship free. Leave it empty to always charge the
  // flat fee, and set both to 0 for a shop with free delivery.
  SHIPPING_FREE_OVER: z
    .string()
    .regex(/^(\d{1,7}(\.\d{1,2})?)?$/, 'Use a plain amount with up to two decimals, e.g. 1000, or leave it empty.')
    .default('1000'),
  // How long an unpaid card order keeps its stock reserved before it is cancelled.
  ORDER_HOLD_MINUTES: z.coerce.number().int().min(5).max(1440).default(30),
  // The storefront's own address, used for the URLs Stripe sends the shopper back to.
  STOREFRONT_URL: z.string().url().default('http://localhost:5173'),
  // The timezone order numbers are dated in, so "today's orders" means the shop's today.
  STORE_TIMEZONE: z.string().min(1).default('Africa/Cairo'),
  // Card payments. Both empty means Stripe is not set up: cash on delivery still works.
  STRIPE_SECRET_KEY: z.string().default(''),
  STRIPE_WEBHOOK_SECRET: z.string().default(''),
});

export type LogLevel = z.infer<typeof envSchema>['LOG_LEVEL'];

export type Config = {
  nodeEnv: 'development' | 'test' | 'production';
  isProduction: boolean;
  port: number;
  databaseUrl: string;
  jwtAccessSecret: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlDays: number;
  bcryptCost: number;
  corsOrigins: string[];
  cookieSecure: boolean;
  requireEmailVerification: boolean;
  trustProxyHops: number;
  rateLimitWindowMs: number;
  rateLimitMax: number;
  authRateLimitMax: number;
  logLevel: LogLevel;
  uploadDir: string;
  maxUploadBytes: number;
  guestCartTtlDays: number;
  maxLineQuantity: number;
  reviewsRequireModeration: boolean;
  reviewRateLimitMax: number;
  publicAssetBaseUrl: string;
  shippingFlatFee: string;
  shippingFreeOver: string;
  orderHoldMinutes: number;
  storefrontUrl: string;
  storeTimezone: string;
  stripeSecretKey: string;
  stripeWebhookSecret: string;
  stripeConfigured: boolean;
};

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

export function loadConfig(source: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.safeParse(source);

  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new ConfigError(`Invalid environment configuration:\n${problems}`);
  }

  const env = parsed.data;

  // Two mistakes that only hurt in production, so they are refused there and
  // allowed in development where the example values are convenient.
  if (env.NODE_ENV === 'production') {
    if (env.JWT_ACCESS_SECRET.includes('replace-me')) {
      throw new ConfigError(
        'JWT_ACCESS_SECRET still holds the example value. Generate a real secret before deploying.',
      );
    }
    if (!env.COOKIE_SECURE) {
      throw new ConfigError('COOKIE_SECURE must be true in production, so the session cookie only travels over HTTPS.');
    }
  }

  // Stripe is either fully configured or absent. Half of it is a mistake that would
  // only show up when a shopper tries to pay, so it is refused at startup instead.
  const stripeSecretKey = env.STRIPE_SECRET_KEY.trim();
  const stripeWebhookSecret = env.STRIPE_WEBHOOK_SECRET.trim();

  if (Boolean(stripeSecretKey) !== Boolean(stripeWebhookSecret)) {
    throw new ConfigError(
      'Set both STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET, or neither. With neither, card payments are off and cash on delivery still works.',
    );
  }

  if (stripeSecretKey && !/^sk_(test|live)_/.test(stripeSecretKey)) {
    throw new ConfigError(
      'STRIPE_SECRET_KEY must be a Stripe secret key (it starts with sk_test_ or sk_live_).',
    );
  }

  if (stripeSecretKey.startsWith('sk_live_') && env.NODE_ENV !== 'production') {
    throw new ConfigError(
      'A live Stripe key is only accepted with NODE_ENV=production. Development and tests use sk_test_ keys.',
    );
  }

  return {
    nodeEnv: env.NODE_ENV,
    isProduction: env.NODE_ENV === 'production',
    port: env.PORT,
    databaseUrl: env.DATABASE_URL,
    jwtAccessSecret: env.JWT_ACCESS_SECRET,
    accessTokenTtlSeconds: env.ACCESS_TOKEN_TTL_SECONDS,
    refreshTokenTtlDays: env.REFRESH_TOKEN_TTL_DAYS,
    bcryptCost: env.BCRYPT_COST,
    corsOrigins: env.CORS_ORIGINS.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    cookieSecure: env.COOKIE_SECURE,
    requireEmailVerification: env.REQUIRE_EMAIL_VERIFICATION,
    trustProxyHops: env.TRUST_PROXY_HOPS,
    rateLimitWindowMs: env.RATE_LIMIT_WINDOW_MINUTES * 60_000,
    rateLimitMax: env.RATE_LIMIT_MAX,
    authRateLimitMax: env.AUTH_RATE_LIMIT_MAX,
    logLevel: env.LOG_LEVEL,
    uploadDir: env.UPLOAD_DIR,
    maxUploadBytes: env.MAX_UPLOAD_MB * 1024 * 1024,
    guestCartTtlDays: env.GUEST_CART_TTL_DAYS,
    maxLineQuantity: env.MAX_LINE_QUANTITY,
    reviewsRequireModeration: env.REVIEWS_REQUIRE_MODERATION,
    reviewRateLimitMax: env.REVIEW_RATE_LIMIT_MAX,
    publicAssetBaseUrl: env.PUBLIC_ASSET_BASE_URL.replace(/\/+$/, ''),
    shippingFlatFee: env.SHIPPING_FLAT_FEE,
    shippingFreeOver: env.SHIPPING_FREE_OVER,
    orderHoldMinutes: env.ORDER_HOLD_MINUTES,
    storefrontUrl: env.STOREFRONT_URL.replace(/\/+$/, ''),
    storeTimezone: env.STORE_TIMEZONE,
    stripeSecretKey,
    stripeWebhookSecret,
    stripeConfigured: Boolean(stripeSecretKey),
  };
}
