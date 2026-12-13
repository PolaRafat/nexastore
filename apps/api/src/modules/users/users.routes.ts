import { Router } from 'express';
import type { RequestHandler } from 'express';
import { requireAuth } from '../../middleware/authenticate.js';
import type { UsersService } from './users.service.js';

export function createUsersRouter(deps: {
  service: UsersService;
  authenticate: RequestHandler;
}): Router {
  const { service, authenticate } = deps;
  const router = Router();

  // GET /me is how the frontend asks "is this session still good, and who am I".
  router.get('/me', authenticate, async (req, res) => {
    const { userId } = requireAuth(req);
    const user = await service.getProfile(userId);
    res.status(200).json({ user });
  });

  return router;
}
