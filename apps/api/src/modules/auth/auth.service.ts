import { Prisma, Role } from '@prisma/client';
import type { Config } from '../../config/env.js';
import { AppError } from '../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../shared/errors/error-codes.js';
import { toSafeUser, type SafeUser } from '../users/users.presenter.js';
import type { AuthRepository } from './auth.repository.js';
import type { PasswordService } from './password.js';
import type { TokenService } from './tokens.js';
import type { LoginInput, RegisterInput } from './auth.validators.js';

export type AuthSession = {
  user: SafeUser;
  accessToken: string;
  accessTokenExpiresIn: number;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
};

export type AuthService = ReturnType<typeof createAuthService>;

export function createAuthService(deps: {
  repository: AuthRepository;
  passwords: PasswordService;
  tokens: TokenService;
  config: Config;
}) {
  const { repository, passwords, tokens, config } = deps;

  async function register(input: RegisterInput): Promise<SafeUser> {
    const existing = await repository.findUserByEmail(input.email);
    if (existing) {
      throw AppError.conflict(
        ERROR_CODES.EMAIL_TAKEN,
        'An account with this email already exists.',
      );
    }

    const passwordHash = await passwords.hash(input.password);

    try {
      const user = await repository.createUser({
        email: input.email,
        passwordHash,
        name: input.name,
        phone: input.phone ?? null,
        // Public sign-up can only ever create a customer. Admin accounts are
        // created by a seed or by an existing admin, never by this endpoint.
        role: Role.CUSTOMER,
      });
      return toSafeUser(user);
    } catch (error) {
      // Two sign-ups for the same email at the same moment: the unique index
      // decides the winner, and the loser gets the same answer as above.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw AppError.conflict(
          ERROR_CODES.EMAIL_TAKEN,
          'An account with this email already exists.',
        );
      }
      throw error;
    }
  }

  async function login(input: LoginInput): Promise<AuthSession> {
    const user = await repository.findUserByEmail(input.email);

    if (!user) {
      await passwords.verifyAgainstDecoy(input.password);
      throw AppError.unauthorized(
        ERROR_CODES.INVALID_CREDENTIALS,
        'Email or password is incorrect.',
      );
    }

    const passwordMatches = await passwords.verify(input.password, user.passwordHash);
    if (!passwordMatches) {
      throw AppError.unauthorized(
        ERROR_CODES.INVALID_CREDENTIALS,
        'Email or password is incorrect.',
      );
    }

    // Account state is checked only after the password is known to be correct,
    // so the response cannot be used to discover which accounts exist.
    if (user.status !== 'ACTIVE') {
      throw AppError.forbidden(
        ERROR_CODES.ACCOUNT_SUSPENDED,
        'This account is suspended. Contact support if you think this is a mistake.',
      );
    }

    if (config.requireEmailVerification && !user.emailVerifiedAt) {
      throw AppError.forbidden(
        ERROR_CODES.EMAIL_NOT_VERIFIED,
        'Verify your email address before signing in.',
      );
    }

    const sessionId = tokens.newSessionId();
    const refreshToken = tokens.issueRefreshToken(sessionId);

    await repository.createRefreshToken({
      userId: user.id,
      familyId: sessionId,
      tokenHash: refreshToken.tokenHash,
      expiresAt: refreshToken.expiresAt,
    });

    return {
      user: toSafeUser(user),
      accessToken: tokens.signAccessToken(user, sessionId),
      accessTokenExpiresIn: tokens.accessTokenTtlSeconds,
      refreshToken: refreshToken.token,
      refreshTokenExpiresAt: refreshToken.expiresAt,
    };
  }

  /**
   * Refresh tokens rotate: each one can be spent exactly once. Presenting one
   * that was already spent means two parties hold it, so the whole session
   * (the token family) is revoked and both sides have to sign in again.
   */
  async function refresh(rawRefreshToken: string | undefined): Promise<AuthSession> {
    if (!rawRefreshToken) {
      throw AppError.unauthorized(
        ERROR_CODES.INVALID_REFRESH_TOKEN,
        'Your session has ended. Sign in again.',
      );
    }

    const stored = await repository.findRefreshToken(tokens.hashRefreshToken(rawRefreshToken));
    if (!stored) {
      throw AppError.unauthorized(
        ERROR_CODES.INVALID_REFRESH_TOKEN,
        'Your session has ended. Sign in again.',
      );
    }

    if (stored.revokedAt || stored.usedAt) {
      await repository.revokeFamily(stored.familyId, new Date());
      throw AppError.unauthorized(
        ERROR_CODES.REFRESH_TOKEN_REUSED,
        'This session was already used. For your safety every session in it has been ended.',
      );
    }

    if (stored.expiresAt.getTime() <= Date.now()) {
      throw AppError.unauthorized(
        ERROR_CODES.INVALID_REFRESH_TOKEN,
        'Your session expired. Sign in again.',
      );
    }

    if (stored.user.status !== 'ACTIVE') {
      await repository.revokeFamily(stored.familyId, new Date());
      throw AppError.forbidden(
        ERROR_CODES.ACCOUNT_SUSPENDED,
        'This account is suspended. Contact support if you think this is a mistake.',
      );
    }

    const next = tokens.issueRefreshToken(stored.familyId);

    const rotated = await repository.runInTransaction(async (db) => {
      const claimed = await repository.claimRefreshToken(stored.id, new Date(), db);
      if (claimed.count === 0) return false;

      await repository.createRefreshToken(
        {
          userId: stored.userId,
          familyId: stored.familyId,
          tokenHash: next.tokenHash,
          expiresAt: next.expiresAt,
          parentId: stored.id,
        },
        db,
      );
      return true;
    });

    if (!rotated) {
      await repository.revokeFamily(stored.familyId, new Date());
      throw AppError.unauthorized(
        ERROR_CODES.REFRESH_TOKEN_REUSED,
        'This session was already used. For your safety every session in it has been ended.',
      );
    }

    return {
      user: toSafeUser(stored.user),
      accessToken: tokens.signAccessToken(stored.user, stored.familyId),
      accessTokenExpiresIn: tokens.accessTokenTtlSeconds,
      refreshToken: next.token,
      refreshTokenExpiresAt: next.expiresAt,
    };
  }

  /** Signing out always succeeds, even with a token that is already invalid. */
  async function logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) return;

    const stored = await repository.findRefreshToken(tokens.hashRefreshToken(rawRefreshToken));
    if (!stored) return;

    await repository.revokeFamily(stored.familyId, new Date());
  }

  async function logoutEverywhere(userId: string): Promise<void> {
    await repository.revokeAllForUser(userId, new Date());
  }

  return { register, login, refresh, logout, logoutEverywhere };
}
