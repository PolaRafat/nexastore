import { z } from 'zod';

const trimmed = (min: number, max: number) => z.string().trim().min(min).max(max);

const phone = trimmed(6, 20).regex(
  /^\+?[0-9][0-9\s-]{5,19}$/,
  'Use digits, spaces or dashes, with an optional leading +.',
);

export const addressBodySchema = z.object({
  label: trimmed(1, 40),
  recipient: trimmed(2, 80),
  phone,
  country: z
    .string()
    .trim()
    .length(2, 'Use the two-letter country code, e.g. EG.')
    .transform((value) => value.toUpperCase())
    .default('EG'),
  region: trimmed(2, 80),
  city: trimmed(2, 80),
  line1: trimmed(4, 200),
  line2: trimmed(1, 200).nullable().optional(),
  postalCode: trimmed(1, 20).nullable().optional(),
  isDefault: z.boolean().default(false),
});

export const updateAddressBodySchema = addressBodySchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: 'Send at least one field to change.' });

export const addressParamsSchema = z.object({ addressId: z.string().uuid() });

export type AddressInput = z.infer<typeof addressBodySchema>;
export type UpdateAddressInput = z.infer<typeof updateAddressBodySchema>;
