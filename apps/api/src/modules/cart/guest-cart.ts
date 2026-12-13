import { createHash, randomBytes } from 'node:crypto';
import type { CookieOptions, Request, Response } from 'express';
import type { Config } from '../../config/env.js';

/**
 * A guest cart is identified by a random token in an httpOnly cookie, and the
 * database stores only its SHA-256 hash, exactly like the refresh token. The
 * cookie is scoped to the API paths that read it, so it never travels to the
 * image routes or anywhere else.
 */
export const GUEST_CART_COOKIE = 'nx_cart';

export function createGuestCartToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashGuestCartToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function cookieOptions(config: Config): CookieOptions {
  return {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'lax',
    path: '/api/v1',
  };
}

export function readGuestCartToken(req: Request): string | undefined {
  const token = req.cookies?.[GUEST_CART_COOKIE];
  return typeof token === 'string' && token.length > 0 ? token : undefined;
}

export function guestCartExpiry(config: Config): Date {
  return new Date(Date.now() + config.guestCartTtlDays * 24 * 60 * 60 * 1000);
}

export function setGuestCartCookie(
  res: Response,
  config: Config,
  token: string,
  expiresAt: Date,
): void {
  res.cookie(GUEST_CART_COOKIE, token, { ...cookieOptions(config), expires: expiresAt });
}

export function clearGuestCartCookie(res: Response, config: Config): void {
  res.clearCookie(GUEST_CART_COOKIE, cookieOptions(config));
}
