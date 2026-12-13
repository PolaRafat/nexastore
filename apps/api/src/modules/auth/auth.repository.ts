import type { Prisma, PrismaClient } from '@prisma/client';

export type Db = PrismaClient | Prisma.TransactionClient;

/**
 * Every query the auth module needs, in one place. The optional `db` argument
 * lets the same function run inside a transaction.
 */
export function createAuthRepository(prisma: PrismaClient) {
  return {
    findUserByEmail(email: string, db: Db = prisma) {
      return db.user.findUnique({ where: { email } });
    },

    createUser(data: Prisma.UserUncheckedCreateInput, db: Db = prisma) {
      return db.user.create({ data });
    },

    findRefreshToken(tokenHash: string, db: Db = prisma) {
      return db.refreshToken.findUnique({
        where: { tokenHash },
        include: { user: true },
      });
    },

    /**
     * Marks a refresh token as spent, but only if nobody else has already spent
     * it. The count tells the caller whether this request won the race.
     */
    claimRefreshToken(id: string, usedAt: Date, db: Db = prisma) {
      return db.refreshToken.updateMany({
        where: { id, usedAt: null, revokedAt: null },
        data: { usedAt },
      });
    },

    createRefreshToken(data: Prisma.RefreshTokenUncheckedCreateInput, db: Db = prisma) {
      return db.refreshToken.create({ data });
    },

    revokeFamily(familyId: string, revokedAt: Date, db: Db = prisma) {
      return db.refreshToken.updateMany({
        where: { familyId, revokedAt: null },
        data: { revokedAt },
      });
    },

    revokeAllForUser(userId: string, revokedAt: Date) {
      return prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt },
      });
    },

    runInTransaction<T>(work: (db: Prisma.TransactionClient) => Promise<T>): Promise<T> {
      return prisma.$transaction(work);
    },
  };
}

export type AuthRepository = ReturnType<typeof createAuthRepository>;
