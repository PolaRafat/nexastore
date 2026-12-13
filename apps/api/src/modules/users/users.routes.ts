import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { Config } from '../../config/env.js';
import { requireAuth } from '../../middleware/authenticate.js';
import { validate, validatedBody } from '../../middleware/validate.js';
import { clearRefreshCookie } from '../auth/refresh-cookie.js';
import type { UsersService } from './users.service.js';
import {
  changePasswordBodySchema,
  updateProfileBodySchema,
  type ChangePasswordInput,
  type UpdateProfileInput,
} from './users.validators.js';

export function createUsersRouter(deps: {
  service: UsersService;
  authenticate: RequestHandler;
  config: Config;
}): Router {
  const { service, authenticate, config } = deps;
  const router = Router();

  // GET /me is how the frontend asks "is this session still good, and who am I".
  router.get('/me', authenticate, async (req, res) => {
    const { userId } = requireAuth(req);
    const user = await service.getProfile(userId);
    res.status(200).json({ user });
  });

  router.patch('/me', authenticate, validate({ body: updateProfileBodySchema }), async (req, res) => {
    const { userId } = requireAuth(req);
    const input = validatedBody<UpdateProfileInput>(res);
    res.status(200).json({ user: await service.updateProfile(userId, input) });
  });

  router.post(
    '/me/password',
    authenticate,
    validate({ body: changePasswordBodySchema }),
    async (req, res) => {
      const { userId } = requireAuth(req);
      const input = validatedBody<ChangePasswordInput>(res);
      await service.changePassword(userId, input);
      // Every session is revoked, so the cookie this client holds is dead too.
      clearRefreshCookie(res, config);
      res.status(204).end();
    },
  );

  return router;
}
