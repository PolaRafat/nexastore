import type { PrismaClient } from '@prisma/client';
import { AppError } from '../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../shared/errors/error-codes.js';
import type { AuthRepository } from '../auth/auth.repository.js';
import type { PasswordService } from '../auth/password.js';
import { toSafeUser, type SafeUser } from './users.presenter.js';
import type { ChangePasswordInput, UpdateProfileInput } from './users.validators.js';

export type UsersService = ReturnType<typeof createUsersService>;

export function createUsersService(deps: {
  prisma: PrismaClient;
  passwords: PasswordService;
  authRepository: AuthRepository;
}) {
  const { prisma, passwords, authRepository } = deps;

  async function getProfile(userId: string): Promise<SafeUser> {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw AppError.notFound('That account no longer exists.');
    return toSafeUser(user);
  }

  async function updateProfile(userId: string, input: UpdateProfileInput): Promise<SafeUser> {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) throw AppError.notFound('That account no longer exists.');

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(input.phone === undefined ? {} : { phone: input.phone }),
      },
    });

    return toSafeUser(updated);
  }

  /**
   * Changing a password ends every session, including the one asking: if the old
   * password leaked, the person who leaked it loses their refresh token with it.
   * The caller has to sign in again with the new password.
   */
  async function changePassword(userId: string, input: ChangePasswordInput): Promise<void> {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw AppError.notFound('That account no longer exists.');

    const matches = await passwords.verify(input.currentPassword, user.passwordHash);
    if (!matches) {
      throw AppError.unauthorized(
        ERROR_CODES.INVALID_CREDENTIALS,
        'That is not the password on this account.',
      );
    }

    const passwordHash = await passwords.hash(input.newPassword);
    await prisma.user.update({ where: { id: userId }, data: { passwordHash } });
    await authRepository.revokeAllForUser(userId, new Date());
  }

  return { getProfile, updateProfile, changePassword };
}
