import type { Request, RequestHandler, Response } from 'express';
import type { Config } from '../../config/env.js';
import { validatedBody } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/authenticate.js';
import type { AuthService, AuthSession } from './auth.service.js';
import type { LoginInput, RegisterInput } from './auth.validators.js';
import { clearRefreshCookie, readRefreshCookie, setRefreshCookie } from './refresh-cookie.js';

export type AuthController = ReturnType<typeof createAuthController>;

/**
 * Runs after a session is established, before the response goes out. The API
 * uses it to move a guest cart onto the account that just signed in; the auth
 * module itself knows nothing about carts.
 */
export type SignInHook = (req: Request, res: Response, userId: string) => Promise<void>;

export function createAuthController(
  service: AuthService,
  config: Config,
  hooks: { afterSignIn: SignInHook },
) {
  function respondWithSession(res: Response, session: AuthSession): void {
    setRefreshCookie(res, config, session.refreshToken, session.refreshTokenExpiresAt);
    res.status(200).json({
      user: session.user,
      accessToken: session.accessToken,
      expiresIn: session.accessTokenExpiresIn,
    });
  }

  const register: RequestHandler = async (req: Request, res: Response) => {
    const input = validatedBody<RegisterInput>(res);
    const user = await service.register(input);
    await hooks.afterSignIn(req, res, user.id);
    res.status(201).json({ user });
  };

  const login: RequestHandler = async (req: Request, res: Response) => {
    const input = validatedBody<LoginInput>(res);
    const session = await service.login(input);
    await hooks.afterSignIn(req, res, session.user.id);
    respondWithSession(res, session);
  };

  const refresh: RequestHandler = async (req: Request, res: Response) => {
    const session = await service.refresh(readRefreshCookie(req.cookies));
    await hooks.afterSignIn(req, res, session.user.id);
    respondWithSession(res, session);
  };

  const logout: RequestHandler = async (req: Request, res: Response) => {
    await service.logout(readRefreshCookie(req.cookies));
    clearRefreshCookie(res, config);
    res.status(204).end();
  };

  const logoutEverywhere: RequestHandler = async (req: Request, res: Response) => {
    const { userId } = requireAuth(req);
    await service.logoutEverywhere(userId);
    clearRefreshCookie(res, config);
    res.status(204).end();
  };

  return { register, login, refresh, logout, logoutEverywhere };
}
