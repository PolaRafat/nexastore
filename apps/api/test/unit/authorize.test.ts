import { describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import { authorize, authorizeWrite } from '../../src/middleware/authorize.js';
import { createErrorHandler } from '../../src/middleware/error-handler.js';
import { createLogger } from '../../src/shared/logger.js';
import { loadConfig } from '../../src/config/env.js';

const config = loadConfig(process.env);
const logger = createLogger(config);

/**
 * A miniature app that pretends a user is already signed in, so the role check
 * can be exercised on its own without a database.
 */
function appWithRole(role?: 'CUSTOMER' | 'ADMIN' | 'REVIEWER') {
  const app = express();
  const who = (req: express.Request, _res: express.Response, next: express.NextFunction) => {
    if (role) req.auth = { userId: 'user-1', role, sessionId: 'session-1' };
    next();
  };
  const readPanel = [who, authorize('ADMIN', 'REVIEWER'), authorizeWrite('ADMIN')];

  app.get('/admin-only', ...readPanel, (_req, res) => res.json({ ok: true }));
  app.post('/admin-only', ...readPanel, (_req, res) => res.json({ ok: true }));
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

  it('lets a reviewer read the admin surface', async () => {
    const response = await request(appWithRole('REVIEWER')).get('/admin-only');
    expect(response.status).toBe(200);
  });

  it('refuses a reviewer every write, with 403', async () => {
    const response = await request(appWithRole('REVIEWER')).post('/admin-only');
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('still lets an admin write', async () => {
    const response = await request(appWithRole('ADMIN')).post('/admin-only');
    expect(response.status).toBe(200);
  });

  it('refuses a request with no session at all', async () => {
    const response = await request(appWithRole()).get('/admin-only');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });
});
