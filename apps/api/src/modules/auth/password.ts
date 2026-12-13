import bcrypt from 'bcrypt';

export type PasswordService = ReturnType<typeof createPasswordService>;

/**
 * bcrypt with a configurable cost. A hash is deliberately slow, which is the
 * point: it makes guessing passwords offline expensive.
 */
export function createPasswordService(cost: number) {
  // A real hash of a throwaway string. When someone signs in with an email that
  // does not exist we still run one bcrypt comparison against this, so the
  // response time does not reveal which emails have accounts.
  const decoyHash = bcrypt.hashSync('nexastore-decoy-password', cost);

  return {
    hash(plainPassword: string): Promise<string> {
      return bcrypt.hash(plainPassword, cost);
    },

    verify(plainPassword: string, passwordHash: string): Promise<boolean> {
      return bcrypt.compare(plainPassword, passwordHash);
    },

    async verifyAgainstDecoy(plainPassword: string): Promise<false> {
      await bcrypt.compare(plainPassword, decoyHash);
      return false;
    },
  };
}
