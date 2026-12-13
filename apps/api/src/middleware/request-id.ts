import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';

const ACCEPTED_INCOMING_ID = /^[A-Za-z0-9_-]{8,64}$/;

/**
 * Gives every request an id so a log line, an error body and a client report
 * can be tied together. A caller may supply its own id, if it looks safe.
 */
export const requestId: RequestHandler = (req, res, next) => {
  const incoming = req.get('x-request-id');
  req.requestId = incoming && ACCEPTED_INCOMING_ID.test(incoming) ? incoming : randomUUID();
  res.setHeader('X-Request-Id', req.requestId);
  next();
};
