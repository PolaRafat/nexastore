import { Router } from 'express';
import { requireAuth } from '../../middleware/authenticate.js';
import { validate, validatedBody, validatedParams, validatedQuery } from '../../middleware/validate.js';
import type { OrdersService } from '../orders/orders.service.js';
import {
  adminOrderListQuerySchema,
  adminOrderStatusBodySchema,
  adminRefundBodySchema,
  orderParamsSchema,
  type AdminOrderListQuery,
  type AdminOrderStatusInput,
  type AdminRefundInput,
} from '../orders/orders.validators.js';

/**
 * Order management: what the shop does with an order after it exists. Mounted
 * under /admin, so the token check and the ADMIN role check already ran.
 */
export function createAdminOrdersRouter(deps: { service: OrdersService }): Router {
  const router = Router();

  router.get('/', validate({ query: adminOrderListQuerySchema }), async (_req, res) => {
    const query = validatedQuery<AdminOrderListQuery>(res);
    res.status(200).json(await deps.service.adminList(query));
  });

  // Fixed path before "/:orderId", so it is never read as an order id.
  router.post('/expire-holds', async (_req, res) => {
    res.status(200).json(await deps.service.expireHolds());
  });

  router.get('/:orderId', validate({ params: orderParamsSchema }), async (_req, res) => {
    const { orderId } = validatedParams<{ orderId: string }>(res);
    res.status(200).json({ order: await deps.service.adminGet(orderId) });
  });

  router.post(
    '/:orderId/status',
    validate({ params: orderParamsSchema, body: adminOrderStatusBodySchema }),
    async (req, res) => {
      const { userId } = requireAuth(req);
      const { orderId } = validatedParams<{ orderId: string }>(res);
      const input = validatedBody<AdminOrderStatusInput>(res);
      res.status(200).json({ order: await deps.service.adminSetStatus(orderId, input, userId) });
    },
  );

  router.post(
    '/:orderId/refund',
    validate({ params: orderParamsSchema, body: adminRefundBodySchema }),
    async (req, res) => {
      const { userId } = requireAuth(req);
      const { orderId } = validatedParams<{ orderId: string }>(res);
      const input = validatedBody<AdminRefundInput>(res);
      res.status(200).json({ order: await deps.service.adminRefund(orderId, input, userId) });
    },
  );

  return router;
}
