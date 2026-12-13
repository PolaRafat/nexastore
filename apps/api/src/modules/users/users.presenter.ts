import type { User } from '@prisma/client';

/** The only shape of a user that ever leaves the API. No hash, no tokens. */
export type SafeUser = {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: User['role'];
  status: User['status'];
  emailVerifiedAt: string | null;
  createdAt: string;
};

export function toSafeUser(user: User): SafeUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone,
    role: user.role,
    status: user.status,
    emailVerifiedAt: user.emailVerifiedAt ? user.emailVerifiedAt.toISOString() : null,
    createdAt: user.createdAt.toISOString(),
  };
}
