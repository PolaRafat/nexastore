import { describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { loadConfig } from '../../src/config/env.js';
import { createTokenService } from '../../src/modules/auth/tokens.js';
import { AppError } from '../../src/shared/errors/app-error.js';

const config = loadConfig({
  ...process.env,
  JWT_ACCESS_SECRET: 'unit-test-secret-0123456789abcdefghijklmnop',
  ACCESS_TOKEN_TTL_SECONDS: '900',
});
const tokens = createTokenService(config);
const user = { id: randomUUID(), role: 'CUSTOMER' as const };

describe('access tokens', () => {
  it('round-trips the user, role and session', () => {
    const sessionId = tokens.newSessionId();
    const claims = tokens.verifyAccessToken(tokens.signAccessToken(user, sessionId));

    expect(claims.sub).toBe(user.id);
    expect(claims.role).toBe('CUSTOMER');
    expect(claims.sid).toBe(sessionId);
  });

  it('rejects a token signed with another secret', () => {
    const foreign = jwt.sign({ role: 'ADMIN', sid: randomUUID() }, 'a-different-secret-that-is-long-enough', {
      subject: user.id,
      issuer: 'nexastore-api',
      audience: 'nexastore-clients',
      algorithm: 'HS256',
      expiresIn: 900,
    });

    expect(() => tokens.verifyAccessToken(foreign)).toThrowError(AppError);
  });

  it('rejects a token issued for another audience', () => {
    const wrongAudience = jwt.sign({ role: 'CUSTOMER', sid: randomUUID() }, config.jwtAccessSecret, {
      subject: user.id,
      issuer: 'nexastore-api',
      audience: 'some-other-app',
      algorithm: 'HS256',
      expiresIn: 900,
    });

    expect(() => tokens.verifyAccessToken(wrongAudience)).toThrowError(AppError);
  });

  it('rejects a token that does not carry the claims we require', () => {
    const incomplete = jwt.sign({ role: 'CUSTOMER' }, config.jwtAccessSecret, {
      subject: user.id,
      issuer: 'nexastore-api',
      audience: 'nexastore-clients',
      algorithm: 'HS256',
      expiresIn: 900,
    });

    expect(() => tokens.verifyAccessToken(incomplete)).toThrowError(AppError);
  });
});

describe('refresh tokens', () => {
  it('issues a random token and a stable hash', () => {
    const first = tokens.issueRefreshToken(randomUUID());
    const second = tokens.issueRefreshToken(randomUUID());

    expect(first.token).not.toBe(second.token);
    expect(first.token.length).toBeGreaterThan(60);
    expect(tokens.hashRefreshToken(first.token)).toBe(first.tokenHash);
    expect(first.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(first.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });
});
