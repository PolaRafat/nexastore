import { Router } from 'express';
import type { Request, RequestHandler, Response } from 'express';
import type { Config } from '../../config/env.js';
import { requireAuth } from '../../middleware/authenticate.js';
import { validate, validatedBody, validatedParams } from '../../middleware/validate.js';
import { applyCouponBodySchema, type ApplyCouponInput } from '../coupons/coupons.validators.js';
import type { CartIdentity, CartResult, CartService } from './cart.service.js';
import {
  clearGuestCartCookie,
  guestCartExpiry,
  readGuestCartToken,
  setGuestCartCookie,
} from './guest-cart.js';
import {
  addCartItemBodySchema,
  cartItemParamsSchema,
  updateCartItemBodySchema,
  type AddCartItemInput,
  type UpdateCartItemInput,
} from './cart.validators.js';

/**
 * The cart works before signing in and after. A request with a valid access
 * token uses that account's cart; anything else uses the guest cart its cookie
 * points at, and the first write issues the cookie.
 */
export function createCartRouter(deps: {
  service: CartService;
  config: Config;
  authenticate: RequestHandler;
  optionalAuthenticate: RequestHandler;
}): Router {
  const { service, config, authenticate, optionalAuthenticate } = deps;
  const router = Router();

  function identityOf(req: Request): CartIdentity {
    if (req.auth) return { userId: req.auth.userId, guestToken: null };
    return { userId: null, guestToken: readGuestCartToken(req) ?? null };
  }

  function respond(res: Response, result: CartResult): void {
    if (result.guestToken) {
      setGuestCartCookie(res, config, result.guestToken, guestCartExpiry(config));
    }
    res.status(200).json({ cart: result.cart });
  }

  router.get('/', optionalAuthenticate, async (req, res) => {
    respond(res, await service.view(identityOf(req)));
  });

  router.post(
    '/items',
    optionalAuthenticate,
    validate({ body: addCartItemBodySchema }),
    async (req, res) => {
      const input = validatedBody<AddCartItemInput>(res);
      respond(res, await service.addItem(identityOf(req), input));
    },
  );

  router.patch(
    '/items/:itemId',
    optionalAuthenticate,
    validate({ params: cartItemParamsSchema, body: updateCartItemBodySchema }),
    async (req, res) => {
      const { itemId } = validatedParams<{ itemId: string }>(res);
      const { quantity } = validatedBody<UpdateCartItemInput>(res);
      respond(res, await service.updateItem(identityOf(req), itemId, quantity));
    },
  );

  router.delete(
    '/items/:itemId',
    optionalAuthenticate,
    validate({ params: cartItemParamsSchema }),
    async (req, res) => {
      const { itemId } = validatedParams<{ itemId: string }>(res);
      respond(res, await service.removeItem(identityOf(req), itemId));
    },
  );

  router.delete('/', optionalAuthenticate, async (req, res) => {
    respond(res, await service.clear(identityOf(req)));
  });

  router.put(
    '/coupon',
    optionalAuthenticate,
    validate({ body: applyCouponBodySchema }),
    async (req, res) => {
      const { code } = validatedBody<ApplyCouponInput>(res);
      respond(res, await service.applyCoupon(identityOf(req), code));
    },
  );

  router.delete('/coupon', optionalAuthenticate, async (req, res) => {
    respond(res, await service.removeCoupon(identityOf(req)));
  });

  // Signing in merges the guest cart automatically; this endpoint is for a client
  // that signed in elsewhere and still holds the guest cookie.
  router.post('/merge', authenticate, async (req, res) => {
    const { userId } = requireAuth(req);
    await service.mergeGuestCartIntoUser(readGuestCartToken(req), userId);
    clearGuestCartCookie(res, config);
    respond(res, await service.view({ userId, guestToken: null }));
  });

  return router;
}
