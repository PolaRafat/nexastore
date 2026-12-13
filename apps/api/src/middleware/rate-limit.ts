import { rateLimit, type RateLimitRequestHandler } from 'express-rate-limit';
import type { Request, Response } from 'express';
import type { Config } from '../config/env.js';
import { ERROR_CODES } from '../shared/errors/error-codes.js';

export type RateLimiters = {
  global: RateLimitRequestHandler;
  auth: RateLimitRequestHandler;
  refresh: RateLimitRequestHandler;
  reviews: RateLimitRequestHandler;
};

export function createRateLimiters(config: Config): RateLimiters {
  const shared = {
    standardHeaders: 'draft-8' as const,
    legacyHeaders: false,
    handler: (req: Request, res: Response) => {
      res.status(429).json({
        error: {
          code: ERROR_CODES.RATE_LIMITED,
          message: 'Too many requests. Please wait a moment and try again.',
        },
        requestId: req.requestId,
      });
    },
  };

  return {
    global: rateLimit({
      windowMs: config.rateLimitWindowMs,
      limit: config.rateLimitMax,
      ...shared,
    }),
    // Sign-up and sign-in: a tight budget per IP, because this is the door
    // attackers try. Successful logins still count, which keeps it simple and
    // predictable for the client.
    auth: rateLimit({
      windowMs: config.rateLimitWindowMs,
      limit: config.authRateLimitMax,
      ...shared,
    }),
    // Refresh is called by the app itself on a timer, so it gets its own budget
    // instead of eating the sign-in one.
    refresh: rateLimit({
      windowMs: config.rateLimitWindowMs,
      limit: config.authRateLimitMax * 10,
      ...shared,
    }),
    // Writing reviews is the one public write a customer can repeat, so it gets a
    // budget of its own instead of eating the global one.
    reviews: rateLimit({
      windowMs: config.rateLimitWindowMs,
      limit: config.reviewRateLimitMax,
      ...shared,
    }),
  };
}
