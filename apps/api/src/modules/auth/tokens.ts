import { createHash, randomBytes, randomUUID } from 'node:crypto';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import { z } from 'zod';
import { Role } from '@prisma/client';
import type { Config } from '../../config/env.js';
import { AppError } from '../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../shared/errors/error-codes.js';

const ISSUER = 'nexastore-api';
const AUDIENCE = 'nexastore-clients';

const accessTokenClaimsSchema = z.object({
  sub: z.string().uuid(),
  // Every role the database knows, so a token for a new one is not rejected
  // here before the route's own check ever runs.
  role: z.nativeEnum(Role),
  sid: z.string().uuid(),
});

export type AccessTokenClaims = z.infer<typeof accessTokenClaimsSchema>;

export type IssuedRefreshToken = {
  token: string;
  tokenHash: string;
  expiresAt: Date;
  familyId: string;
};

export type TokenService = ReturnType<typeof createTokenService>;

/**
 * Access tokens are short-lived JWTs the client sends in the Authorization
 * header. Refresh tokens are opaque random strings the client never reads: the
 * database only ever stores their SHA-256 hash, so a leaked database dump does
 * not hand anyone a session.
 */
export function createTokenService(config: Config) {
  const accessTokenTtlSeconds = config.accessTokenTtlSeconds;

  function signAccessToken(user: { id: string; role: Role }, sessionId: string): string {
    return jwt.sign({ role: user.role, sid: sessionId }, config.jwtAccessSecret, {
      algorithm: 'HS256',
      subject: user.id,
      issuer: ISSUER,
      audience: AUDIENCE,
      expiresIn: accessTokenTtlSeconds,
    });
  }

  function verifyAccessToken(token: string): AccessTokenClaims {
    let decoded: string | JwtPayload;

    try {
      decoded = jwt.verify(token, config.jwtAccessSecret, {
        algorithms: ['HS256'],
        issuer: ISSUER,
        audience: AUDIENCE,
      });
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        throw AppError.unauthorized(
          ERROR_CODES.TOKEN_EXPIRED,
          'Your access token expired. Refresh it and try again.',
        );
      }
      throw AppError.unauthorized(ERROR_CODES.INVALID_TOKEN, 'That access token is not valid.');
    }

    const parsed = accessTokenClaimsSchema.safeParse(decoded);
    if (typeof decoded === 'string' || !parsed.success) {
      throw AppError.unauthorized(ERROR_CODES.INVALID_TOKEN, 'That access token is not valid.');
    }

    return parsed.data;
  }

  function hashRefreshToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  /**
   * A refresh token is 384 bits of randomness, so a plain SHA-256 hash is
   * enough to store it safely and is fast to look up.
   */
  function issueRefreshToken(familyId: string): IssuedRefreshToken {
    const token = randomBytes(48).toString('base64url');
    const expiresAt = new Date(Date.now() + config.refreshTokenTtlDays * 24 * 60 * 60 * 1000);

    return { token, tokenHash: hashRefreshToken(token), expiresAt, familyId };
  }

  function newSessionId(): string {
    return randomUUID();
  }

  return {
    accessTokenTtlSeconds,
    refreshTokenTtlMs: config.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
    signAccessToken,
    verifyAccessToken,
    hashRefreshToken,
    issueRefreshToken,
    newSessionId,
  };
}
