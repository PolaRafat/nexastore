import type { RequestHandler } from 'express';
import type { Config } from '../config/env.js';
import { AppError } from '../shared/errors/app-error.js';
import { ERROR_CODES } from '../shared/errors/error-codes.js';

/**
 * The refresh token travels in an httpOnly cookie, so a state-changing cookie
 * request must come from a page we trust. Browsers send Origin on those
 * requests; a request without one (curl, a native app) is not a cross-site
 * browser request and is allowed through.
 */
export function createOriginGuard(config: Config): RequestHandler {
  return (req, _res, next) => {
    const origin = req.get('origin');
    if (!origin) return next();
    if (config.corsOrigins.includes(origin)) return next();

    next(
      AppError.forbidden(
        ERROR_CODES.ORIGIN_NOT_ALLOWED,
        'This request came from an origin this API does not serve.',
      ),
    );
  };
}
