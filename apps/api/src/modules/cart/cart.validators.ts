import { z } from 'zod';

export const addCartItemBodySchema = z.object({
  variantId: z.string().uuid(),
  quantity: z.coerce.number().int().min(1).max(999).default(1),
});

export const updateCartItemBodySchema = z.object({
  quantity: z.coerce.number().int().min(1).max(999),
});

export const cartItemParamsSchema = z.object({ itemId: z.string().uuid() });

export type AddCartItemInput = z.infer<typeof addCartItemBodySchema>;
export type UpdateCartItemInput = z.infer<typeof updateCartItemBodySchema>;
