import { z } from 'zod';

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

/** Join and login forms; the server enforces the same password bounds through Better Auth. */
export const credentialsSchema = z.object({
  email: z.email('Enter a valid email address').max(254),
  password: z
    .string()
    .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
    .max(PASSWORD_MAX_LENGTH, `Password must be at most ${PASSWORD_MAX_LENGTH} characters`),
});
export type Credentials = z.infer<typeof credentialsSchema>;

export const meResponseSchema = z.object({
  user: z.object({ id: z.string(), email: z.string() }),
});
export type MeResponse = z.infer<typeof meResponseSchema>;
