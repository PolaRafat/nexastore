import { Router } from 'express';
import type { Request, RequestHandler } from 'express';
import { requireAuth } from '../../middleware/authenticate.js';
import { validate, validatedBody, validatedParams, validatedQuery } from '../../middleware/validate.js';
import { AppError } from '../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../shared/errors/error-codes.js';
import type { OrdersService } from './orders.service.js';
import {
  cancelOrderBodySchema,
  checkoutBodySchema,
  idempotencyKeySchema,
  orderListQuerySchema,
  orderParamsSchema,
  type CancelOrderInput,
  type CheckoutInput,
  type OrderListQuery,
} from './orders.validators.js';

/**
 * The customer's side of orders. Everything here needs a signed-in customer, and
 * every order is looked up by (id, userId), so one customer can never read or
 * change another's order by guessing an id.
 */
export function createOrdersRouter(deps: { service: OrdersService; authenticate: RequestHandler }): Router {
  const router = Router();
  router.use(deps.authenticate);

  /**
   * Checkout is the one request in this API where a retry must not become a second
   * order, so the client has to name the attempt. A missing key is refused rather
   * than generated, because a generated one protects nothing.
   */
  function readIdempotencyKey(req: Request): string {
    const raw = req.get('idempotency-key');
    if (!raw || raw.trim() === '') {
      throw new AppError(
        422,
        ERROR_CODES.IDEMPOTENCY_KEY_REQUIRED,
        'Send an Idempotency-Key header: one value per checkout attempt, reused when the same request is retried.',
      );
    }

    const parsed = idempotencyKeySchema.safeParse(raw);
    if (!parsed.success) {
      throw AppError.unprocessable('That Idempotency-Key is not usable.', [
        { path: 'headers.idempotency-key', message: parsed.error.issues[0]?.message ?? 'Invalid key.' },
      ]);
    }
    return parsed.data;
  }

  router.post('/', validate({ body: checkoutBodySchema }), async (req, res) => {
    const { userId } = requireAuth(req);
    const idempotencyKey = readIdempotencyKey(req);
    const input = validatedBody<CheckoutInput>(res);

    const result = await deps.service.checkout(userId, input, idempotencyKey);
    // 201 for a new order, 200 when the same key replays the order it already made.
    res.status(result.created ? 201 : 200).json({ order: result.order });
  });

  router.get('/', validate({ query: orderListQuerySchema }), async (req, res) => {
    const { userId } = requireAuth(req);
    const query = validatedQuery<OrderListQuery>(res);
    res.status(200).json(await deps.service.listMine(userId, query));
  });

  router.get('/:orderId', validate({ params: orderParamsSchema }), async (req, res) => {
    const { userId } = requireAuth(req);
    const { orderId } = validatedParams<{ orderId: string }>(res);
    res.status(200).json({ order: await deps.service.getMine(userId, orderId) });
  });

  router.post(
    '/:orderId/cancel',
    validate({ params: orderParamsSchema, body: cancelOrderBodySchema }),
    async (req, res) => {
      const { userId } = requireAuth(req);
      const { orderId } = validatedParams<{ orderId: string }>(res);
      const { reason } = validatedBody<CancelOrderInput>(res);
      res.status(200).json({ order: await deps.service.cancelMine(userId, orderId, reason) });
    },
  );

  // A second card attempt, for a payment that failed or was closed.
  router.post('/:orderId/payment', validate({ params: orderParamsSchema }), async (req, res) => {
    const { userId } = requireAuth(req);
    const { orderId } = validatedParams<{ orderId: string }>(res);
    const result = await deps.service.retryPayment(userId, orderId);
    res.status(200).json({ order: result.order, redirectUrl: result.redirectUrl });
  });

  // Asks the provider what happened, for when the webhook has not arrived yet.
  router.post('/:orderId/payment/sync', validate({ params: orderParamsSchema }), async (req, res) => {
    const { userId } = requireAuth(req);
    const { orderId } = validatedParams<{ orderId: string }>(res);
    res.status(200).json({ order: await deps.service.syncPayment(userId, orderId) });
  });

  return router;
}
