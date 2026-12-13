import { PrismaClient } from '@prisma/client';
import type { Config } from '../config/env.js';

/**
 * One Prisma client per process. It owns the connection pool, so creating a
 * second one would silently double the number of open connections.
 */
export function createPrismaClient(config: Config): PrismaClient {
  return new PrismaClient({ datasourceUrl: config.databaseUrl });
}
