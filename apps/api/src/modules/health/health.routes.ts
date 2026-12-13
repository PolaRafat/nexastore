import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';

/**
 * Two different questions:
 *  - live:  is this process running? (a load balancer restarts it if not)
 *  - ready: can it serve real traffic, i.e. is the database reachable?
 */
export function createHealthRouter(prisma: PrismaClient): Router {
  const router = Router();

  router.get('/live', (_req, res) => {
    res.status(200).json({ status: 'ok', uptimeSeconds: Math.round(process.uptime()) });
  });

  router.get('/ready', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.status(200).json({ status: 'ready' });
    } catch {
      // No internals in the response: a public readiness probe should not leak
      // connection strings or driver errors.
      res.status(503).json({ status: 'unavailable' });
    }
  });

  return router;
}
