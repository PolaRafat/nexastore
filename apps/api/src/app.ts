import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import type { Logger } from 'pino';
import type { PrismaClient } from '@prisma/client';
import type { Config } from './config/env.js';
import { createLogger } from './shared/logger.js';
import { createPrismaClient } from './db/prisma.js';
import { createImageStorage, type ImageStorage } from './shared/storage/image-storage.js';
import { createPaymentGateways, type PaymentGateways } from './shared/payments/gateways.js';
import { requestId } from './middleware/request-id.js';
import { createRequestLogger } from './middleware/request-logger.js';
import { createRateLimiters } from './middleware/rate-limit.js';
import { createOriginGuard } from './middleware/origin-guard.js';
import { createAuthenticate } from './middleware/authenticate.js';
import { notFoundHandler } from './middleware/not-found.js';
import { createErrorHandler } from './middleware/error-handler.js';
import { createTokenService } from './modules/auth/tokens.js';
import { createPasswordService } from './modules/auth/password.js';
import { createAuthRepository } from './modules/auth/auth.repository.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createUsersService } from './modules/users/users.service.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import { createProductsService } from './modules/catalog/products.service.js';
import { createProductPresenter } from './modules/catalog/products.presenter.js';
import { createCategoriesService } from './modules/catalog/categories.service.js';
import { createBrandsService } from './modules/catalog/brands.service.js';
import { createAdminProductsService } from './modules/admin/admin-products.service.js';
import { createCouponsService } from './modules/coupons/coupons.service.js';
import { createCartService } from './modules/cart/cart.service.js';
import { createCartPresenter } from './modules/cart/cart.presenter.js';
import { shippingRuleFrom } from './shared/shipping.js';
import { createWishlistService } from './modules/wishlist/wishlist.service.js';
import { createAddressesService } from './modules/addresses/addresses.service.js';
import { createReviewsService } from './modules/reviews/reviews.service.js';
import { createImageUpload } from './modules/admin/image-upload.js';
import { createOrdersService } from './modules/orders/orders.service.js';
import { createStripeWebhookHandler } from './modules/orders/payments.routes.js';
import { createApiRouter } from './routes.js';

export type Application = {
  app: Express;
  prisma: PrismaClient;
  logger: Logger;
  imageStorage: ImageStorage;
  gateways: PaymentGateways;
};

/**
 * Builds the app and its dependencies without starting a listener, so tests
 * can drive it with supertest and own the database lifecycle.
 * Every dependency is created here and passed down; nothing reaches for a
 * global, which is what makes the modules testable on their own.
 */
export function buildApp(
  config: Config,
  options: { prisma?: PrismaClient; gateways?: PaymentGateways } = {},
): Application {
  const logger = createLogger(config);
  const prisma = options.prisma ?? createPrismaClient(config);
  const imageStorage = createImageStorage({ rootDir: config.uploadDir, publicPrefix: '/uploads' });
  // Card payments behind the same kind of interface as ImageStorage: with no
  // Stripe keys this is a gateway that refuses and says why, and nothing above it
  // has to know the difference.
  const gateways = options.gateways ?? createPaymentGateways(config);

  const tokens = createTokenService(config);
  const passwords = createPasswordService(config.bcryptCost);
  const authRepository = createAuthRepository(prisma);
  const authService = createAuthService({ repository: authRepository, passwords, tokens, config });
  const productPresenter = createProductPresenter({ assetBaseUrl: config.publicAssetBaseUrl });
  const productsService = createProductsService({ prisma, presenter: productPresenter });
  const categoriesService = createCategoriesService(prisma);
  const brandsService = createBrandsService(prisma);
  const couponsService = createCouponsService(prisma);
  const cartPresenter = createCartPresenter({
    assetBaseUrl: config.publicAssetBaseUrl,
    shipping: shippingRuleFrom(config),
  });
  const cartService = createCartService({ prisma, presenter: cartPresenter, coupons: couponsService, config });
  const wishlistService = createWishlistService({ prisma, presenter: productPresenter });
  const addressesService = createAddressesService(prisma);
  const reviewsService = createReviewsService({ prisma, config });
  const usersService = createUsersService({ prisma, passwords, authRepository });
  const adminProductsService = createAdminProductsService({
    prisma,
    imageStorage,
    products: productsService,
  });
  const imageUpload = createImageUpload({ maxBytes: config.maxUploadBytes });
  const ordersService = createOrdersService({ prisma, config, gateway: gateways.stripe });

  const authenticate = createAuthenticate({ prisma, tokens });
  // Same checks, but a request without a token is a guest instead of a 401.
  const optionalAuthenticate = createAuthenticate({ prisma, tokens }, { optional: true });
  const originGuard = createOriginGuard(config);
  const limiters = createRateLimiters(config);

  const app = express();

  app.disable('x-powered-by');
  // Behind one proxy (nginx, a load balancer, a hosting platform), which is
  // what makes req.ip the real client ip for rate limiting.
  app.set('trust proxy', config.trustProxyHops);

  // crossOriginResourcePolicy is relaxed on purpose: product images are served
  // from this API to the storefront on another origin, and helmet's default
  // (same-origin) would make every one of them silently fail to load.
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin(origin, callback) {
        // No Origin header: same-origin, curl, or a native app. Not a CORS
        // request, so there is nothing to grant.
        if (!origin) return callback(null, false);
        return callback(null, config.corsOrigins.includes(origin));
      },
      credentials: true,
    }),
  );
  app.use(requestId);
  app.use(createRequestLogger(logger));
  app.use(limiters.global);

  // Stripe signs the exact bytes it sent, so this one route reads a raw body and is
  // mounted before the JSON parser. Its signature is the authentication.
  app.post(
    '/api/v1/payments/stripe/webhook',
    express.raw({ type: '*/*', limit: '1mb' }),
    createStripeWebhookHandler({ service: ordersService }),
  );

  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // Uploaded product images. Served by the API itself while uploads are local
  // files; when they move to Cloudinary these URLs point at the CDN instead.
  app.use(
    '/uploads',
    express.static(imageStorage.rootDir, { index: false, maxAge: '7d', immutable: true }),
  );

  app.use('/health', createHealthRouter(prisma));
  app.use(
    '/api/v1',
    createApiRouter({
      config,
      prisma,
      authService,
      usersService,
      productsService,
      categoriesService,
      brandsService,
      adminProductsService,
      couponsService,
      cartService,
      wishlistService,
      addressesService,
      reviewsService,
      ordersService,
      imageUpload,
      limiters,
      authenticate,
      optionalAuthenticate,
      originGuard,
    }),
  );

  app.use(notFoundHandler);
  app.use(createErrorHandler(config, logger));

  return { app, prisma, logger, imageStorage, gateways };
}
