import fs from 'node:fs';
import path from 'node:path';

import dotenv from 'dotenv';
import { z } from 'zod';

export function loadRootEnv(startDir: string = process.cwd()): void {
  let current = path.resolve(startDir);
  for (let i = 0; i < 6; i++) {
    const candidate = path.join(current, '.env');
    if (fs.existsSync(candidate)) {
      dotenv.config({ path: candidate, override: false });
      return;
    }
    const parent = path.dirname(current);
    if (parent === current) {
      break;
    }
    current = parent;
  }
}

const booleanFromString = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((val) => val === true || val === 'true' || val === '1');

const commonEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_ENV: z
    .enum(['local', 'docker', 'development', 'test', 'staging', 'production'])
    .default('local'),
  APP_NAME: z.string().trim().min(1).default('VATS ERP'),
  APP_VERSION: z.string().trim().min(1).default('0.1.0'),
  APP_TIMEZONE: z.string().trim().min(1).default('Asia/Kolkata'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

const databasePoolEnvSchema = z.object({
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  DATABASE_CONNECTION_TIMEOUT_MS: z.coerce.number().int().min(500).max(60000).default(5000),
  DATABASE_IDLE_TIMEOUT_MS: z.coerce.number().int().min(1000).max(300000).default(30000),
  DATABASE_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(500).max(120000).default(10000),
  DATABASE_LOCK_TIMEOUT_MS: z.coerce.number().int().min(500).max(60000).default(5000),
  DATABASE_SSL: booleanFromString.default(false),
});

export const apiEnvSchema = commonEnvSchema
  .merge(databasePoolEnvSchema)
  .extend({
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    WEB_ORIGIN: z.string().url().default('http://localhost:3000'),
    DATABASE_URL: z.string().url('DATABASE_URL must be a valid PostgreSQL connection URL'),
    CORS_ALLOWED_ORIGINS: z.string().default('http://localhost:3000,http://localhost:8080'),
    TRUST_PROXY: booleanFromString.default(false),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60000),
    RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(120),
    SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
    STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
    LOCAL_STORAGE_PATH: z.string().default('./.local-storage'),
    STORAGE_MAX_FILE_SIZE_BYTES: z.coerce.number().int().positive().default(10485760),
    AWS_REGION: z.string().optional(),
    AWS_S3_BUCKET: z.string().optional(),
    AWS_ACCESS_KEY_ID: z.string().optional(),
    AWS_SECRET_ACCESS_KEY: z.string().optional(),
    WORKER_STALE_AFTER_MS: z.coerce.number().int().min(5000).default(35000),
  })
  .superRefine((env, ctx) => {
    if (env.STORAGE_DRIVER === 's3') {
      if (!env.AWS_REGION || !env.AWS_S3_BUCKET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['AWS_S3_BUCKET'],
          message: 'AWS_REGION and AWS_S3_BUCKET are required when STORAGE_DRIVER=s3',
        });
      }
    }
    if (env.NODE_ENV === 'production') {
      if (env.CORS_ALLOWED_ORIGINS.includes('*')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CORS_ALLOWED_ORIGINS'],
          message: 'Wildcard CORS origins are forbidden in production',
        });
      }
      if (env.SESSION_SECRET.includes('replace-with')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['SESSION_SECRET'],
          message: 'Default placeholder SESSION_SECRET is forbidden in production',
        });
      }
    }
  });

export const workerEnvSchema = commonEnvSchema.merge(databasePoolEnvSchema).extend({
  WORKER_DATABASE_URL: z
    .string()
    .url('WORKER_DATABASE_URL must be a valid PostgreSQL connection URL'),
  WORKER_HEARTBEAT_INTERVAL_MS: z.coerce.number().int().min(1000).default(10000),
  WORKER_STALE_AFTER_MS: z.coerce.number().int().min(5000).default(35000),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(20).default(2),
});

export const databaseEnvSchema = commonEnvSchema.merge(databasePoolEnvSchema).extend({
  DATABASE_URL: z.string().url().optional(),
  MIGRATION_DATABASE_URL: z.string().url().optional(),
  TEST_DATABASE_URL: z.string().url().optional(),
});

export type ApiConfig = z.infer<typeof apiEnvSchema>;
export type WorkerConfig = z.infer<typeof workerEnvSchema>;
export type DatabaseConfig = z.infer<typeof databaseEnvSchema>;

function formatZodIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
    .join('; ');
}

export function loadApiConfig(env: NodeJS.ProcessEnv = process.env): ApiConfig {
  const parsed = apiEnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid API environment configuration: ${formatZodIssues(parsed.error)}`);
  }
  return parsed.data;
}

export function loadWorkerConfig(env: NodeJS.ProcessEnv = process.env): WorkerConfig {
  const parsed = workerEnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid Worker environment configuration: ${formatZodIssues(parsed.error)}`);
  }
  return parsed.data;
}

export function loadDatabaseConfig(env: NodeJS.ProcessEnv = process.env): DatabaseConfig {
  const parsed = databaseEnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid Database environment configuration: ${formatZodIssues(parsed.error)}`);
  }
  return parsed.data;
}
