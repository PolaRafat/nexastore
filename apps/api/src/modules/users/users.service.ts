import type { PrismaClient } from '@prisma/client';
import { AppError } from '../../shared/errors/app-error.js';
import { toSafeUser, type SafeUser } from './users.presenter.js';

export type UsersService = ReturnType<typeof createUsersService>;

export function createUsersService(prisma: PrismaClient) {
  async function getProfile(userId: string): Promise<SafeUser> {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw AppError.notFound('That account no longer exists.');
    return toSafeUser(user);
  }

  return { getProfile };
}
