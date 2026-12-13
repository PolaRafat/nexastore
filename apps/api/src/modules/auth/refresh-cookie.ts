import type { CookieOptions, Response } from 'express';
import type { Config } from '../../config/env.js';

export const REFRESH_COOKIE_NAME = 'nx_refresh';

/**
 * The refresh token lives in an httpOnly cookie so page JavaScript can never
 * read it, and it is only sent to the auth endpoints that need it.
 * SameSite=lax keeps it off cross-site POSTs.
 */
function baseCookieOptions(config: Config): CookieOptions {
  return {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'lax',
    path: '/api/v1/auth',
  };
}

export function setRefreshCookie(
  res: Response,
  config: Config,
  token: string,
  expiresAt: Date,
): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    ...baseCookieOptions(config),
    expires: expiresAt,
  });
}

export function clearRefreshCookie(res: Response, config: Config): void {
  res.clearCookie(REFRESH_COOKIE_NAME, baseCookieOptions(config));
}

export function readRefreshCookie(cookies: Record<string, string> | undefined): string | undefined {
  return cookies?.[REFRESH_COOKIE_NAME];
}
