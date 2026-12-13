import { z } from 'zod';

export const updateProfileBodySchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80).optional(),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9][0-9\s-]{6,19}$/, 'Enter a phone number in international format.')
      .nullable()
      .optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'Send at least one field to change.' });

export const changePasswordBodySchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.').max(200),
    newPassword: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, {
        message: 'Password must be at most 72 bytes.',
      }),
  })
  .refine((value) => value.currentPassword !== value.newPassword, {
    path: ['newPassword'],
    message: 'Choose a password different from the current one.',
  });

export type UpdateProfileInput = z.infer<typeof updateProfileBodySchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordBodySchema>;
