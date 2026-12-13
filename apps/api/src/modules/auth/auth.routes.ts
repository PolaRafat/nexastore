import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { Config } from '../../config/env.js';
import type { RateLimiters } from '../../middleware/rate-limit.js';
import { validate } from '../../middleware/validate.js';
import { createAuthController, type SignInHook } from './auth.controller.js';
import type { AuthService } from './auth.service.js';
import { loginBodySchema, registerBodySchema } from './auth.validators.js';

export function createAuthRouter(deps: {
  service: AuthService;
  config: Config;
  limiters: RateLimiters;
  authenticate: RequestHandler;
  originGuard: RequestHandler;
  hooks: { afterSignIn: SignInHook };
}): Router {
  const { service, config, limiters, authenticate, originGuard, hooks } = deps;
  const controller = createAuthController(service, config, hooks);
  const router = Router();

  router.post(
    '/register',
    limiters.auth,
    validate({ body: registerBodySchema }),
    controller.register,
  );

  router.post('/login', limiters.auth, validate({ body: loginBodySchema }), controller.login);

  // These two read a cookie, so they also check where the request came from.
  router.post('/refresh', originGuard, limiters.refresh, controller.refresh);
  router.post('/logout', originGuard, controller.logout);

  router.post('/logout-all', authenticate, controller.logoutEverywhere);

  return router;
}
