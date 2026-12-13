import { z } from 'zod';

/**
 * Emails are trimmed and lowercased here, once, so the database unique index
 * on User.email catches "Pola@Example.com" and "pola@example.com" as the same
 * account instead of needing a functional index.
 */
const emailField = z
  .string({ required_error: 'Email is required.' })
  .trim()
  .toLowerCase()
  .min(1, 'Email is required.')
  .max(254, 'Email is too long.')
  .email('Enter a valid email address.');

/**
 * bcrypt silently ignores anything past 72 bytes, so the limit is enforced
 * here rather than letting two different long passwords share a hash.
 */
const newPasswordField = z
  .string({ required_error: 'Password is required.' })
  .min(8, 'Password must be at least 8 characters.')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, {
    message: 'Password must be at most 72 bytes.',
  });

export const registerBodySchema = z.object({
  name: z
    .string({ required_error: 'Name is required.' })
    .trim()
    .min(2, 'Name must be at least 2 characters.')
    .max(80, 'Name must be at most 80 characters.'),
  email: emailField,
  password: newPasswordField,
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9][0-9\s-]{6,19}$/, 'Enter a phone number in international format.')
    .optional(),
});

export const loginBodySchema = z.object({
  email: emailField,
  // Only length is checked here: telling a client its password is "too weak"
  // during sign-in would confirm the account exists.
  password: z
    .string({ required_error: 'Password is required.' })
    .min(1, 'Password is required.')
    .max(200, 'Password is too long.'),
});

export type RegisterInput = z.infer<typeof registerBodySchema>;
export type LoginInput = z.infer<typeof loginBodySchema>;
