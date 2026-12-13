import type { Role } from '@prisma/client';

declare global {
  namespace Express {
    interface Request {
      /** Correlation id for this request, echoed back in the X-Request-Id header. */
      requestId: string;
      /** Set by the authenticate middleware once the access token is verified. */
      auth?: {
        userId: string;
        role: Role;
        /** The refresh-token family, i.e. one signed-in session. */
        sessionId: string;
      };
    }
  }
}

export {};
