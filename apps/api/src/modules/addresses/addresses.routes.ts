import { Router } from 'express';
import type { RequestHandler } from 'express';
import { requireAuth } from '../../middleware/authenticate.js';
import { validate, validatedBody, validatedParams } from '../../middleware/validate.js';
import type { AddressesService } from './addresses.service.js';
import {
  addressBodySchema,
  addressParamsSchema,
  updateAddressBodySchema,
  type AddressInput,
  type UpdateAddressInput,
} from './addresses.validators.js';

export function createAddressesRouter(deps: {
  service: AddressesService;
  authenticate: RequestHandler;
}): Router {
  const { service, authenticate } = deps;
  const router = Router();

  router.use(authenticate);

  router.get('/', async (req, res) => {
    const { userId } = requireAuth(req);
    res.status(200).json(await service.list(userId));
  });

  router.post('/', validate({ body: addressBodySchema }), async (req, res) => {
    const { userId } = requireAuth(req);
    const input = validatedBody<AddressInput>(res);
    res.status(201).json({ address: await service.create(userId, input) });
  });

  router.patch(
    '/:addressId',
    validate({ params: addressParamsSchema, body: updateAddressBodySchema }),
    async (req, res) => {
      const { userId } = requireAuth(req);
      const { addressId } = validatedParams<{ addressId: string }>(res);
      const input = validatedBody<UpdateAddressInput>(res);
      res.status(200).json({ address: await service.update(userId, addressId, input) });
    },
  );

  router.put('/:addressId/default', validate({ params: addressParamsSchema }), async (req, res) => {
    const { userId } = requireAuth(req);
    const { addressId } = validatedParams<{ addressId: string }>(res);
    res.status(200).json({ address: await service.setDefault(userId, addressId) });
  });

  router.delete('/:addressId', validate({ params: addressParamsSchema }), async (req, res) => {
    const { userId } = requireAuth(req);
    const { addressId } = validatedParams<{ addressId: string }>(res);
    res.status(200).json(await service.remove(userId, addressId));
  });

  return router;
}
