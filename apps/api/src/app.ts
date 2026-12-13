import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import type { Logger } from 'pino';
import type { PrismaClient } from '@prisma/client';
import type { Config } from './config/env.js';
import { createLogger } from './shared/logger.js';
import { createPrismaClient } from './db/prisma.js';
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
import { createApiRouter } from './routes.js';

export type Application = {
  app: Express;
  prisma: PrismaClient;
  logger: Logger;
};

/**
 * Builds the app and its dependencies without starting a listener, so tests
 * can drive it with supertest and own the database lifecycle.
 * Every dependency is created here and passed down; nothing reaches for a
 * global, which is what makes the modules testable on their own.
 */
export function buildApp(config: Config, options: { prisma?: PrismaClient } = {}): Application {
  const logger = createLogger(config);
  const prisma = options.prisma ?? createPrismaClient(config);

  const tokens = createTokenService(config);
  const passwords = createPasswordService(config.bcryptCost);
  const authRepository = createAuthRepository(prisma);
  const authService = createAuthService({ repository: authRepository, passwords, tokens, config });
  const usersService = createUsersService(prisma);

  const authenticate = createAuthenticate({ prisma, tokens });
  const originGuard = createOriginGuard(config);
  const limiters = createRateLimiters(config);

  const app = express();

  app.disable('x-powered-by');
  // Behind one proxy (nginx, a load balancer, a hosting platform), which is
  // what makes req.ip the real client ip for rate limiting.
  app.set('trust proxy', config.trustProxyHops);

  app.use(helmet());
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
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.use(requestId);
  app.use(createRequestLogger(logger));
  app.use(limiters.global);

  app.use('/health', createHealthRouter(prisma));
  app.use(
    '/api/v1',
    createApiRouter({
      config,
      prisma,
      authService,
      usersService,
      limiters,
      authenticate,
      originGuard,
    }),
  );

  app.use(notFoundHandler);
  app.use(createErrorHandler(config, logger));

  return { app, prisma, logger };
}
