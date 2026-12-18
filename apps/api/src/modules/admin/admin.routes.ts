import { Router } from 'express';
import type { RequestHandler } from 'express';
import { authorize, authorizeWrite } from '../../middleware/authorize.js';
import type { ProductsService } from '../catalog/products.service.js';
import type { CategoriesService } from '../catalog/categories.service.js';
import type { BrandsService } from '../catalog/brands.service.js';
import type { CouponsService } from '../coupons/coupons.service.js';
import type { ReviewsService } from '../reviews/reviews.service.js';
import type { OrdersService } from '../orders/orders.service.js';
import { createAdminOrdersRouter } from './admin-orders.routes.js';
import { createAdminBrandsRouter } from './admin-brands.routes.js';
import { createAdminCouponsRouter } from './admin-coupons.routes.js';
import { createAdminReviewsRouter } from './admin-reviews.routes.js';
import { createAdminCategoriesRouter } from './admin-categories.routes.js';
import { createAdminProductsRouter } from './admin-products.routes.js';
import type { AdminProductsService } from './admin-products.service.js';
import type { createImageUpload } from './image-upload.js';

/**
 * Every admin route is behind the same checks, applied once here rather than
 * repeated per route: a valid access token, then a role that may read the panel,
 * then, for anything that is not a read, the ADMIN role. A route added under
 * this router cannot forget them.
 */
export function createAdminRouter(deps: {
  authenticate: RequestHandler;
  products: ProductsService;
  categories: CategoriesService;
  brands: BrandsService;
  adminProducts: AdminProductsService;
  coupons: CouponsService;
  reviews: ReviewsService;
  orders: OrdersService;
  upload: ReturnType<typeof createImageUpload>;
}): Router {
  const router = Router();

  router.use(deps.authenticate, authorize('ADMIN', 'REVIEWER'), authorizeWrite('ADMIN'));

  router.use('/categories', createAdminCategoriesRouter({ service: deps.categories }));
  router.use('/coupons', createAdminCouponsRouter({ service: deps.coupons }));
  router.use('/orders', createAdminOrdersRouter({ service: deps.orders }));
  router.use('/reviews', createAdminReviewsRouter({ service: deps.reviews }));
  router.use('/brands', createAdminBrandsRouter({ service: deps.brands }));
  router.use(
    '/products',
    createAdminProductsRouter({
      service: deps.adminProducts,
      products: deps.products,
      upload: deps.upload,
    }),
  );

  return router;
}
