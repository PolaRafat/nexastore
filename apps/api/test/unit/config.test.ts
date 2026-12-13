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
