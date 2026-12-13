import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { Config } from './config/env.js';
import type { RateLimiters } from './middleware/rate-limit.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import type { AuthService } from './modules/auth/auth.service.js';
import type { UsersService } from './modules/users/users.service.js';
import { createUsersRouter } from './modules/users/users.routes.js';

/** Everything under /api/v1. */
export function createApiRouter(deps: {
  config: Config;
  prisma: PrismaClient;
  authService: AuthService;
  usersService: UsersService;
  limiters: RateLimiters;
  authenticate: RequestHandler;
  originGuard: RequestHandler;
}): Router {
  const router = Router();

  router.use(
    '/auth',
    createAuthRouter({
      service: deps.authService,
      config: deps.config,
      limiters: deps.limiters,
      authenticate: deps.authenticate,
      originGuard: deps.originGuard,
    }),
  );

  router.use(
    '/',
    createUsersRouter({
      service: deps.usersService,
      authenticate: deps.authenticate,
    }),
  );

  return router;
}
