import { z } from 'zod';

export const serviceHealthStateSchema = z.enum(['healthy', 'degraded', 'unavailable']);

export const apiMetaSchema = z.object({
  requestId: z.string().min(1),
  timestamp: z.string().datetime({ offset: true }),
});

export const apiErrorPayloadSchema = z.object({
  code: z.enum([
    'INVALID_REQUEST',
    'AUTHENTICATION_REQUIRED',
    'PERMISSION_DENIED',
    'RESOURCE_NOT_FOUND',
    'CONFLICT',
    'VALIDATION_ERROR',
    'RATE_LIMIT_EXCEEDED',
    'INTERNAL_SERVER_ERROR',
    'SERVICE_UNAVAILABLE',
  ]),
  message: z.string().min(1),
  details: z.array(
    z.object({
      field: z.string().optional(),
      message: z.string(),
      code: z.string().optional(),
    }),
  ),
});

export const liveHealthDataSchema = z.object({
  status: z.literal('ok'),
  service: z.string(),
  uptimeSeconds: z.number().nonnegative(),
});

export const readyCheckItemSchema = z.object({
  status: serviceHealthStateSchema,
  latencyMs: z.number().nonnegative().optional(),
  message: z.string().optional(),
});

export const readyHealthDataSchema = z.object({
  status: z.enum(['ready', 'unavailable']),
  checks: z.object({
    database: readyCheckItemSchema,
    migrations: readyCheckItemSchema,
  }),
});

export const systemStatusDataSchema = z.object({
  application: z.object({
    name: z.string(),
    version: z.string(),
    environment: z.string(),
    phase: z.number().int().positive(),
    phaseName: z.string(),
  }),
  services: z.object({
    api: serviceHealthStateSchema,
    database: serviceHealthStateSchema,
    migrations: serviceHealthStateSchema,
    worker: serviceHealthStateSchema,
  }),
  worker: z.object({
    activeWorkers: z.number().int().nonnegative(),
    lastHeartbeatAt: z.string().nullable(),
    staleAfterMs: z.number().int().positive(),
  }),
  migrations: z.object({
    appliedCount: z.number().int().nonnegative().nullable(),
    status: z.enum(['up_to_date', 'pending_or_unknown', 'unavailable']),
  }),
  checkedAt: z.string(),
});

export const versionDataSchema = z.object({
  name: z.string(),
  version: z.string(),
  environment: z.string(),
  apiVersion: z.string(),
});

export const triggerVerificationJobBodySchema = z.object({
  idempotencyKey: z
    .string()
    .trim()
    .min(3)
    .max(128)
    .regex(/^[a-zA-Z0-9_-]+$/, 'Idempotency key must contain only alphanumeric, _ or -')
    .optional(),
  note: z.string().trim().max(200).optional(),
});

export const verificationJobTriggerDataSchema = z.object({
  jobId: z.string().min(1),
  jobName: z.string().min(1),
  idempotencyKey: z.string().min(1),
  queuedAt: z.string(),
});

export function apiSuccessSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.object({
    success: z.literal(true),
    data: dataSchema,
    meta: apiMetaSchema,
  });
}

export const apiErrorSchema = z.object({
  success: z.literal(false),
  error: apiErrorPayloadSchema,
  meta: apiMetaSchema,
});
