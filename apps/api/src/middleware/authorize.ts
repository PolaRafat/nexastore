import type { RequestHandler } from 'express';
import type { Role } from '@prisma/client';
import { AppError } from '../shared/errors/app-error.js';
import { ERROR_CODES } from '../shared/errors/error-codes.js';

/**
 * Role check for routes that must not be reachable by every signed-in user.
 * It runs on the server, after the token is verified: the frontend hiding a
 * button is a convenience, never the protection.
 */
export function authorize(...allowedRoles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) {
      next(AppError.unauthorized(ERROR_CODES.UNAUTHENTICATED, 'Sign in to continue.'));
      return;
    }

    if (!allowedRoles.includes(req.auth.role)) {
      next(
        AppError.forbidden(ERROR_CODES.FORBIDDEN, 'You do not have access to this resource.'),
      );
      return;
    }

    next();
  };
}
