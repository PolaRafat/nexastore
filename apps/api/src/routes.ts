import { Router } from 'express';
import type { Request, RequestHandler, Response } from 'express';
import type { PrismaClient } from '@prisma/client';
import type { Config } from './config/env.js';
import type { RateLimiters } from './middleware/rate-limit.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import type { AuthService } from './modules/auth/auth.service.js';
import type { UsersService } from './modules/users/users.service.js';
import { createUsersRouter } from './modules/users/users.routes.js';
import { createBrandsRouter } from './modules/catalog/brands.routes.js';
import { createCategoriesRouter } from './modules/catalog/categories.routes.js';
import { createProductsRouter } from './modules/catalog/products.routes.js';
import type { BrandsService } from './modules/catalog/brands.service.js';
import type { CategoriesService } from './modules/catalog/categories.service.js';
import type { ProductsService } from './modules/catalog/products.service.js';
import { createAdminRouter } from './modules/admin/admin.routes.js';
import type { AdminProductsService } from './modules/admin/admin-products.service.js';
import type { createImageUpload } from './modules/admin/image-upload.js';
import type { CouponsService } from './modules/coupons/coupons.service.js';
import type { CartService } from './modules/cart/cart.service.js';
import { createCartRouter } from './modules/cart/cart.routes.js';
import { clearGuestCartCookie, readGuestCartToken } from './modules/cart/guest-cart.js';
import type { WishlistService } from './modules/wishlist/wishlist.service.js';
import { createWishlistRouter } from './modules/wishlist/wishlist.routes.js';
import type { AddressesService } from './modules/addresses/addresses.service.js';
import { createAddressesRouter } from './modules/addresses/addresses.routes.js';
import type { ReviewsService } from './modules/reviews/reviews.service.js';
import { createMyReviewsRouter, createProductReviewsRouter } from './modules/reviews/reviews.routes.js';
import type { OrdersService } from './modules/orders/orders.service.js';
import { createOrdersRouter } from './modules/orders/orders.routes.js';

/** Everything under /api/v1. */
export function createApiRouter(deps: {
  config: Config;
  prisma: PrismaClient;
  authService: AuthService;
  usersService: UsersService;
  productsService: ProductsService;
  categoriesService: CategoriesService;
  brandsService: BrandsService;
  adminProductsService: AdminProductsService;
  couponsService: CouponsService;
  cartService: CartService;
  wishlistService: WishlistService;
  addressesService: AddressesService;
  reviewsService: ReviewsService;
  ordersService: OrdersService;
  imageUpload: ReturnType<typeof createImageUpload>;
  limiters: RateLimiters;
  authenticate: RequestHandler;
  optionalAuthenticate: RequestHandler;
  originGuard: RequestHandler;
}): Router {
  const router = Router();

  /**
   * A guest cart that turns into an account cart the moment the visitor signs in.
   * It runs on every sign-in, registration and session refresh, so a shopper who
   * filled a cart before signing in does not lose it, whichever way they signed in.
   */
  const afterSignIn = async (req: Request, res: Response, userId: string): Promise<void> => {
    const guestToken = readGuestCartToken(req);
    if (!guestToken) return;
    await deps.cartService.mergeGuestCartIntoUser(guestToken, userId);
    clearGuestCartCookie(res, deps.config);
  };

  router.use(
    '/auth',
    createAuthRouter({
      service: deps.authService,
      config: deps.config,
      limiters: deps.limiters,
      authenticate: deps.authenticate,
      originGuard: deps.originGuard,
      hooks: { afterSignIn },
    }),
  );

  // Catalog: open to everyone, guests included.
  router.use('/categories', createCategoriesRouter({ service: deps.categoriesService }));
  router.use('/brands', createBrandsRouter({ service: deps.brandsService }));
  router.use(
    '/products/:slug/reviews',
    createProductReviewsRouter({
      service: deps.reviewsService,
      authenticate: deps.authenticate,
      limiters: deps.limiters,
    }),
  );
  router.use('/products', createProductsRouter({ service: deps.productsService }));

  // A cart works before and after signing in.
  router.use(
    '/cart',
    createCartRouter({
      service: deps.cartService,
      config: deps.config,
      authenticate: deps.authenticate,
      optionalAuthenticate: deps.optionalAuthenticate,
    }),
  );

  router.use(
    '/wishlist',
    createWishlistRouter({ service: deps.wishlistService, authenticate: deps.authenticate }),
  );
  router.use(
    '/addresses',
    createAddressesRouter({ service: deps.addressesService, authenticate: deps.authenticate }),
  );
  router.use(
    '/me/reviews',
    createMyReviewsRouter({ service: deps.reviewsService, authenticate: deps.authenticate }),
  );

  // Checkout and everything after it. Card payments arrive as Stripe webhooks,
  // which are mounted in app.ts with a raw body parser of their own.
  router.use(
    '/orders',
    createOrdersRouter({ service: deps.ordersService, authenticate: deps.authenticate }),
  );

  // Management: signed-in admins only, checked inside the router.
  router.use(
    '/admin',
    createAdminRouter({
      authenticate: deps.authenticate,
      products: deps.productsService,
      categories: deps.categoriesService,
      brands: deps.brandsService,
      adminProducts: deps.adminProductsService,
      coupons: deps.couponsService,
      reviews: deps.reviewsService,
      orders: deps.ordersService,
      upload: deps.imageUpload,
    }),
  );

  router.use(
    '/',
    createUsersRouter({
      service: deps.usersService,
      authenticate: deps.authenticate,
      config: deps.config,
    }),
  );

  return router;
}
