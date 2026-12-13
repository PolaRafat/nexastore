import { ERROR_CODES, type ErrorCode } from './error-codes.js';

/**
 * An error we chose to send to the client. Anything thrown that is not an
 * AppError is treated as a bug and reported as a generic 500.
 */
export class AppError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details?: unknown;

  constructor(status: number, code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(code: ErrorCode, message: string, details?: unknown): AppError {
    return new AppError(400, code, message, details);
  }

  static unauthorized(code: ErrorCode, message: string): AppError {
    return new AppError(401, code, message);
  }

  static forbidden(code: ErrorCode, message: string): AppError {
    return new AppError(403, code, message);
  }

  static notFound(message = 'The requested resource does not exist.'): AppError {
    return new AppError(404, ERROR_CODES.NOT_FOUND, message);
  }

  static conflict(code: ErrorCode, message: string, details?: unknown): AppError {
    return new AppError(409, code, message, details);
  }

  static unprocessable(message: string, details?: unknown): AppError {
    return new AppError(422, ERROR_CODES.VALIDATION_FAILED, message, details);
  }

  static tooManyRequests(message = 'Too many requests. Please wait and try again.'): AppError {
    return new AppError(429, ERROR_CODES.RATE_LIMITED, message);
  }
}
