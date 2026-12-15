import { z } from 'zod';

const optionalString = (schema: z.ZodString = z.string()) =>
  z.preprocess(
    (value) =>
      typeof value === 'string' && value.trim() === '' ? undefined : value,
    schema.optional(),
  );

const environmentSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  APP_URL: z.url().default('http://localhost:3000'),
  CORS_ORIGINS: z.string().min(1).default('http://localhost:8081'),
  SUPABASE_URL: z.url(),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(20),
  SUPABASE_SERVICE_ROLE_KEY: optionalString(z.string().min(20)),
  DATABASE_URL: z.string().min(1),
  DIRECT_URL: optionalString(z.string().min(1)),
  GOOGLE_PLAY_PACKAGE_NAME: optionalString(z.string().min(3)),
  GOOGLE_PLAY_MONTHLY_PRODUCT_ID: optionalString(),
  GOOGLE_PLAY_YEARLY_PRODUCT_ID: optionalString(),
  GOOGLE_PLAY_SERVICE_ACCOUNT_JSON_BASE64: optionalString(),
  GOOGLE_PLAY_RTDN_VERIFICATION_TOKEN: optionalString(),
  APP_ENCRYPTION_KEY: optionalString(z.string().min(32)),
  SENTRY_DSN: optionalString(),
  RATE_LIMIT_TTL_SECONDS: z.coerce.number().int().positive().default(60),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(100),
});

export function validateEnvironment(values: Record<string, unknown>) {
  const result = environmentSchema.safeParse(values);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return result.data;
}
