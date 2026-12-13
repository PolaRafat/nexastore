import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import type { Logger } from 'pino';
import type { Config } from '../config/env.js';
import { AppError } from '../shared/errors/app-error.js';
import { ERROR_CODES, type ErrorCode } from '../shared/errors/error-codes.js';

type NormalizedError = {
  status: number;
  code: ErrorCode;
  message: string;
  details?: unknown;
  /** Only filled for 5xx, and only outside production, to help while developing. */
  debug?: string;
};

function isBodyParserError(error: unknown): error is Error & { type?: string; status?: number } {
  return (
    error instanceof SyntaxError &&
    'body' in error &&
    typeof (error as { type?: unknown }).type === 'string'
  );
}

function normalizeError(error: unknown, config: Config): NormalizedError {
  if (error instanceof AppError) {
    return {
      status: error.status,
      code: error.code,
      message: error.message,
      details: error.details,
    };
  }

  if (error instanceof ZodError) {
    return {
      status: 422,
      code: ERROR_CODES.VALIDATION_FAILED,
      message: 'Some fields are missing or invalid. See details for each field.',
      details: error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    };
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      return {
        status: 409,
        code: ERROR_CODES.CONFLICT,
        message: 'A record with these values already exists.',
        details: { fields: error.meta?.target },
      };
    }
    if (error.code === 'P2025') {
      return { status: 404, code: ERROR_CODES.NOT_FOUND, message: 'Record not found.' };
    }
    if (error.code === 'P2003') {
      return {
        status: 409,
        code: ERROR_CODES.CONFLICT,
        message: 'Another record still depends on this one.',
      };
    }
  }

  if (error instanceof jwt.TokenExpiredError) {
    return {
      status: 401,
      code: ERROR_CODES.TOKEN_EXPIRED,
      message: 'Your access token expired. Refresh it and try again.',
    };
  }

  if (error instanceof jwt.JsonWebTokenError) {
    return {
      status: 401,
      code: ERROR_CODES.INVALID_TOKEN,
      message: 'That access token is not valid.',
    };
  }

  if (error instanceof multer.MulterError) {
    // The upload limits are a client problem, and each one deserves its own answer.
    if (error.code === 'LIMIT_FILE_SIZE') {
      return {
        status: 413,
        code: ERROR_CODES.IMAGE_TOO_LARGE,
        message: 'That image is larger than this API accepts.',
      };
    }
    return {
      status: 422,
      code: ERROR_CODES.VALIDATION_FAILED,
      message:
        error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE'
          ? 'Too many images, or a file field this endpoint does not accept.'
          : 'The upload could not be read.',
    };
  }

  if (isBodyParserError(error)) {
    if (error.type === 'entity.too.large') {
      return {
        status: 413,
        code: ERROR_CODES.PAYLOAD_TOO_LARGE,
        message: 'The request body is larger than this endpoint accepts.',
      };
    }
    return {
      status: 400,
      code: ERROR_CODES.MALFORMED_JSON,
      message: 'The request body is not valid JSON.',
    };
  }

  return {
    status: 500,
    code: ERROR_CODES.INTERNAL_ERROR,
    message: 'Something went wrong on our side. The request id above can be used to trace it.',
    debug: config.isProduction
      ? undefined
      : error instanceof Error
        ? error.message
        : String(error),
  };
}

/**
 * The single place where an error becomes an HTTP response. Controllers and
 * services just throw; nothing else builds an error body.
 */
export function createErrorHandler(config: Config, logger: Logger): ErrorRequestHandler {
  return (error, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }

    const normalized = normalizeError(error, config);
    const logPayload = {
      requestId: req.requestId,
      method: req.method,
      url: req.originalUrl,
      status: normalized.status,
      code: normalized.code,
      err: error,
    };

    if (normalized.status >= 500) {
      logger.error(logPayload, 'request failed');
    } else {
      logger.warn(logPayload, 'request rejected');
    }

    res.status(normalized.status).json({
      error: {
        code: normalized.code,
        message: normalized.message,
        ...(normalized.details === undefined ? {} : { details: normalized.details }),
        ...(normalized.debug === undefined ? {} : { debug: normalized.debug }),
      },
      requestId: req.requestId,
    });
  };
}
