import { describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import { authorize } from '../../src/middleware/authorize.js';
import { createErrorHandler } from '../../src/middleware/error-handler.js';
import { createLogger } from '../../src/shared/logger.js';
import { loadConfig } from '../../src/config/env.js';

const config = loadConfig(process.env);
const logger = createLogger(config);

/**
 * A miniature app that pretends a user is already signed in, so the role check
 * can be exercised on its own without a database.
 */
function appWithRole(role?: 'CUSTOMER' | 'ADMIN') {
  const app = express();
  app.get(
    '/admin-only',
    (req, _res, next) => {
      if (role) req.auth = { userId: 'user-1', role, sessionId: 'session-1' };
      next();
    },
    authorize('ADMIN'),
    (_req, res) => res.json({ ok: true }),
  );
  app.use(createErrorHandler(config, logger));
  return app;
}

describe('authorize', () => {
  it('lets an admin through', async () => {
    const response = await request(appWithRole('ADMIN')).get('/admin-only');
    expect(response.status).toBe(200);
  });

  it('refuses a customer with 403, not 401', async () => {
    const response = await request(appWithRole('CUSTOMER')).get('/admin-only');
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('refuses a request with no session at all', async () => {
    const response = await request(appWithRole()).get('/admin-only');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });
});
