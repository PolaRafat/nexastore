import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../../src/config/env.js';

const valid = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  JWT_ACCESS_SECRET: 'a-real-secret-that-is-long-enough-0123456789',
  COOKIE_SECURE: 'true',
};

describe('loadConfig', () => {
  it('fills in defaults for optional settings', () => {
    const config = loadConfig({ ...valid });
    expect(config.port).toBe(4000);
    expect(config.accessTokenTtlSeconds).toBe(900);
    expect(config.refreshTokenTtlDays).toBe(30);
    expect(config.nodeEnv).toBe('development');
  });

  it('turns the CORS list into an array', () => {
    const config = loadConfig({ ...valid, CORS_ORIGINS: 'http://a.test, http://b.test' });
    expect(config.corsOrigins).toEqual(['http://a.test', 'http://b.test']);
  });

  it('refuses to start when a required value is missing', () => {
    expect(() => loadConfig({ JWT_ACCESS_SECRET: valid.JWT_ACCESS_SECRET })).toThrowError(
      ConfigError,
    );
  });

  it('refuses a weak signing secret', () => {
    expect(() => loadConfig({ ...valid, JWT_ACCESS_SECRET: 'too-short' })).toThrowError(ConfigError);
  });

  it('reads the order and payment settings, with safe defaults', () => {
    const config = loadConfig({ ...valid });
    expect(config.shippingFlatFee).toBe('50');
    expect(config.shippingFreeOver).toBe('1000');
    expect(config.orderHoldMinutes).toBe(30);
    expect(config.storeTimezone).toBe('Africa/Cairo');
    expect(config.storefrontUrl).toBe('http://localhost:5173');
    expect(config.stripeConfigured).toBe(false);
    expect(config.stripeSecretKey).toBe('');
  });

  it('accepts a test-mode Stripe key pair and says card payments are on', () => {
    const config = loadConfig({
      ...valid,
      STRIPE_SECRET_KEY: 'sk_test_1234567890',
      STRIPE_WEBHOOK_SECRET: 'whsec_1234567890',
    });
    expect(config.stripeConfigured).toBe(true);
  });

  it('refuses half a Stripe configuration', () => {
    expect(() => loadConfig({ ...valid, STRIPE_SECRET_KEY: 'sk_test_1234567890' })).toThrowError(
      /both STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET/,
    );
    expect(() => loadConfig({ ...valid, STRIPE_WEBHOOK_SECRET: 'whsec_1234567890' })).toThrowError(
      ConfigError,
    );
  });

  it('refuses a key that is not a Stripe secret key', () => {
    expect(() =>
      loadConfig({
        ...valid,
        STRIPE_SECRET_KEY: 'pk_test_1234567890',
        STRIPE_WEBHOOK_SECRET: 'whsec_1234567890',
      }),
    ).toThrowError(/secret key/);
  });

  it('refuses a live Stripe key outside production', () => {
    expect(() =>
      loadConfig({
        ...valid,
        STRIPE_SECRET_KEY: 'sk_live_1234567890',
        STRIPE_WEBHOOK_SECRET: 'whsec_1234567890',
      }),
    ).toThrowError(/live Stripe key/);

    expect(() =>
      loadConfig({
        ...valid,
        NODE_ENV: 'production',
        STRIPE_SECRET_KEY: 'sk_live_1234567890',
        STRIPE_WEBHOOK_SECRET: 'whsec_1234567890',
      }),
    ).not.toThrow();
  });

  it('refuses a delivery fee that is not a plain amount', () => {
    expect(() => loadConfig({ ...valid, SHIPPING_FLAT_FEE: 'free' })).toThrowError(ConfigError);
    expect(loadConfig({ ...valid, SHIPPING_FLAT_FEE: '49.90' }).shippingFlatFee).toBe('49.90');
  });

  it('refuses the example secret and an insecure cookie in production', () => {
    expect(() =>
      loadConfig({
        ...valid,
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'replace-me-with-a-48-byte-random-string',
      }),
    ).toThrowError(ConfigError);

    expect(() =>
      loadConfig({ ...valid, NODE_ENV: 'production', COOKIE_SECURE: 'false' }),
    ).toThrowError(ConfigError);

    expect(() => loadConfig({ ...valid, NODE_ENV: 'production' })).not.toThrow();
  });
});
