import type { Request, RequestHandler } from 'express';
import type { PrismaClient, Role } from '@prisma/client';
import { AppError } from '../shared/errors/app-error.js';
import { ERROR_CODES } from '../shared/errors/error-codes.js';
import type { TokenService } from '../modules/auth/tokens.js';

export type AuthenticatedRequest = Request & {
  auth: { userId: string; role: Role; sessionId: string };
};

/**
 * Verifies the bearer access token, then loads the account so a suspension or
 * a deleted user takes effect immediately instead of when the token expires.
 *
 * `optional` serves the routes that work for guests too, like the cart: no
 * header means "carry on as a guest", but a header that is present and broken is
 * still a 401, because silently falling back to a guest cart would look like the
 * customer's cart had been emptied.
 */
export function createAuthenticate(
  deps: {
    prisma: PrismaClient;
    tokens: TokenService;
  },
  options: { optional?: boolean } = {},
): RequestHandler {
  const { prisma, tokens } = deps;

  return async (req, _res, next) => {
    const header = req.get('authorization');
    if (!header || !header.startsWith('Bearer ')) {
      if (options.optional) {
        next();
        return;
      }
      next(AppError.unauthorized(ERROR_CODES.UNAUTHENTICATED, 'Sign in to continue.'));
      return;
    }

    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      next(AppError.unauthorized(ERROR_CODES.UNAUTHENTICATED, 'Sign in to continue.'));
      return;
    }

    // verifyAccessToken throws an AppError for an expired or malformed token.
    // Express 5 forwards anything thrown in an async handler to the error
    // handler, so there is no try/catch here on purpose.
    const claims = tokens.verifyAccessToken(token);

    const user = await prisma.user.findUnique({
      where: { id: claims.sub },
      select: { id: true, role: true, status: true },
    });

    if (!user) {
      next(AppError.unauthorized(ERROR_CODES.INVALID_TOKEN, 'That access token is not valid.'));
      return;
    }

    if (user.status !== 'ACTIVE') {
      next(
        AppError.forbidden(
          ERROR_CODES.ACCOUNT_SUSPENDED,
          'This account is suspended. Contact support if you think this is a mistake.',
        ),
      );
      return;
    }

    req.auth = { userId: user.id, role: user.role, sessionId: claims.sid };
    next();
  };
}

/** Narrows the request for controllers that sit behind createAuthenticate. */
export function requireAuth(req: Request): AuthenticatedRequest['auth'] {
  if (!req.auth) {
    throw AppError.unauthorized(ERROR_CODES.UNAUTHENTICATED, 'Sign in to continue.');
  }
  return req.auth;
}
