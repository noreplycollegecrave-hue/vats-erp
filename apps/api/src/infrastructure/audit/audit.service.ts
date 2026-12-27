import crypto from 'node:crypto';

import { schema, withTransaction } from '@vats/database';

import type { Pool } from 'pg';

export type AuditActorType = 'user' | 'worker' | 'system';

export interface AuditEventInput {
  companyId?: string | null;
  actorUserId?: string | null;
  actorType?: AuditActorType;
  action: string;
  entityType: string;
  entityId: string;
  requestId: string;
  outcome: 'success' | 'denied' | 'failure';
  safeMetadata?: Record<string, unknown>;
}

const SENSITIVE_KEY_RE =
  /(password|secret|token|cookie|authorization|apikey|accesskey|database_url)/i;

export function sanitizeAuditMetadata(
  metadata: Record<string, unknown> | undefined,
): Record<string, unknown> {
  if (!metadata) {
    return {};
  }
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (SENSITIVE_KEY_RE.test(key)) {
      sanitized[key] = '[REDACTED]';
    } else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      sanitized[key] = sanitizeAuditMetadata(value as Record<string, unknown>);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

export async function recordAuditEvent(pool: Pool, input: AuditEventInput): Promise<string> {
  const actorType: AuditActorType = input.actorType ?? (input.actorUserId ? 'user' : 'system');

  const tenantContext = {
    ...(input.companyId ? { companyId: input.companyId } : {}),
    ...(input.actorUserId ? { actorUserId: input.actorUserId } : {}),
  };

  const metadata = {
    actorType,
    ...sanitizeAuditMetadata(input.safeMetadata),
  };

  const auditId = crypto.randomUUID();
  await withTransaction(pool, { tenantContext }, async (tx) => {
    await tx.insert(schema.auditLogs).values({
      id: auditId,
      companyId: input.companyId ?? null,
      actorUserId: input.actorUserId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      requestId: input.requestId,
      outcome: input.outcome,
      safeMetadata: metadata,
    });
  });

  return auditId;
}
