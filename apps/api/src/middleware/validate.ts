import type { RequestHandler, Response } from 'express';
import type { ZodTypeAny } from 'zod';
import { AppError } from '../shared/errors/app-error.js';
import { ERROR_CODES } from '../shared/errors/error-codes.js';

export type ValidationSchemas = {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
};

type FieldIssue = { path: string; message: string };

/**
 * Parses the request with Zod before the controller runs. Parsed values are
 * kept on res.locals: Express 5 exposes req.query and req.params as read-only
 * getters, so the parsed copies cannot be written back onto the request.
 */
export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req, res, next) => {
    const parsed: Record<string, unknown> = {};
    const issues: FieldIssue[] = [];

    for (const key of ['params', 'query', 'body'] as const) {
      const schema = schemas[key];
      if (!schema) continue;

      const result = schema.safeParse(req[key]);
      if (!result.success) {
        for (const issue of result.error.issues) {
          issues.push({ path: [key, ...issue.path].join('.'), message: issue.message });
        }
        continue;
      }
      parsed[key] = result.data;
    }

    if (issues.length > 0) {
      next(
        AppError.unprocessable(
          'Some fields are missing or invalid. See details for each field.',
          issues,
        ),
      );
      return;
    }

    res.locals.validated = parsed;
    next();
  };
}

/** Reads the body the matching validate() middleware already parsed and typed. */
export function validatedBody<T>(res: Response): T {
  return res.locals.validated?.body as T;
}

/** Reads the query the matching validate() middleware already parsed and typed. */
export function validatedQuery<T>(res: Response): T {
  return res.locals.validated?.query as T;
}

/** Reads the route params the matching validate() middleware already parsed. */
export function validatedParams<T>(res: Response): T {
  return res.locals.validated?.params as T;
}
