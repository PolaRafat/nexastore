import { PrismaClient } from '@prisma/client';
import { TEST_DATABASE_URL } from '../test-env.js';

/** The single client the whole suite shares. */
export const prisma = new PrismaClient({ datasourceUrl: TEST_DATABASE_URL });

/** Empties every table so each test starts from a known state. */
export async function resetDatabase(): Promise<void> {
  const tables = await prisma.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  `;

  if (tables.length === 0) return;

  const list = tables.map((table) => `"public"."${table.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}
