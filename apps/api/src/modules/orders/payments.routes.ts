import type { RequestHandler } from 'express';
import { AppError } from '../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../shared/errors/error-codes.js';
import type { OrdersService } from './orders.service.js';

/**
 * Stripe's webhook. It carries no bearer token: the signature over the raw body is
 * what proves the request came from Stripe, which is why this route is mounted
 * with express.raw() before the JSON parser touches the body.
 *
 * Answers 200 for anything it has understood, including a replay and an event that
 * concerns no payment of ours, so Stripe stops retrying. Anything it cannot verify
 * is a 400 and nothing is written.
 */
export function createStripeWebhookHandler(deps: { service: OrdersService }): RequestHandler {
  return async (req, res) => {
    const signature = req.get('stripe-signature');
    if (!signature) {
      throw new AppError(
        400,
        ERROR_CODES.WEBHOOK_SIGNATURE_INVALID,
        'This webhook could not be verified.',
      );
    }

    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
    const result = await deps.service.handleWebhook(rawBody, signature);
    res.status(200).json(result);
  };
}
