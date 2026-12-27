import { schema, withTransaction } from '@vats/database';

import type { AppLogger } from '@vats/logger';
import type { Pool } from 'pg';

export const VERIFICATION_JOB_NAME = 'system.verification.ping';

export interface VerificationJobData {
  idempotencyKey: string;
  note?: string;
  requestedAt: string;
  requestId: string;
}

export interface VerificationJobResult {
  executed: boolean;
  duplicate: boolean;
  idempotencyKey: string;
}

export async function processVerificationJob(
  pool: Pool,
  logger: AppLogger,
  jobId: string,
  data: VerificationJobData,
): Promise<VerificationJobResult> {
  if (!data.idempotencyKey) {
    throw new Error('Verification job missing required idempotencyKey');
  }

  const inserted = await withTransaction(pool, {}, async (tx) => {
    const rows = await tx
      .insert(schema.verificationExecutions)
      .values({
        idempotencyKey: data.idempotencyKey,
        jobId,
        note: data.note ?? null,
        status: 'completed',
      })
      .onConflictDoNothing({ target: schema.verificationExecutions.idempotencyKey })
      .returning({ id: schema.verificationExecutions.id });

    return rows.length > 0;
  });

  if (!inserted) {
    logger.info(
      { jobId, idempotencyKey: data.idempotencyKey },
      'Verification job already executed; skipping duplicate effect',
    );
    return {
      executed: false,
      duplicate: true,
      idempotencyKey: data.idempotencyKey,
    };
  }

  logger.info(
    { jobId, idempotencyKey: data.idempotencyKey },
    'Verification job completed successfully',
  );

  return {
    executed: true,
    duplicate: false,
    idempotencyKey: data.idempotencyKey,
  };
}
