import { Router } from 'express';
import type { RequestHandler } from 'express';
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
  imageUpload: ReturnType<typeof createImageUpload>;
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

  // Catalog: open to everyone, guests included.
  router.use('/categories', createCategoriesRouter({ service: deps.categoriesService }));
  router.use('/brands', createBrandsRouter({ service: deps.brandsService }));
  router.use('/products', createProductsRouter({ service: deps.productsService }));

  // Management: signed-in admins only, checked inside the router.
  router.use(
    '/admin',
    createAdminRouter({
      authenticate: deps.authenticate,
      products: deps.productsService,
      categories: deps.categoriesService,
      brands: deps.brandsService,
      adminProducts: deps.adminProductsService,
      upload: deps.imageUpload,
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
