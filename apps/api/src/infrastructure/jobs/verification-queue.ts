import crypto from 'node:crypto';

import PgBoss from 'pg-boss';

export const VERIFICATION_JOB_NAME = 'system.verification.ping';

export interface VerificationJobPayload {
  idempotencyKey: string;
  note?: string;
  requestedAt: string;
  requestId: string;
}

export interface JobQueueClient {
  enqueueVerificationJob(payload: VerificationJobPayload): Promise<string>;
  stop(): Promise<void>;
}

export function createPgBossQueueClient(connectionString: string): JobQueueClient {
  const boss = new PgBoss({
    connectionString,
    schema: 'pgboss',
    migrate: false,
  });

  let started = false;
  let startPromise: Promise<void> | null = null;

  async function ensureStarted(): Promise<void> {
    if (started) {
      return;
    }
    startPromise ??= boss
      .start()
      .then(() => {
        started = true;
      })
      .catch((err: unknown) => {
        startPromise = null;
        throw err;
      });
    await startPromise;
  }

  return {
    async enqueueVerificationJob(payload: VerificationJobPayload): Promise<string> {
      await ensureStarted();
      const jobId = await boss.send(VERIFICATION_JOB_NAME, payload, {
        singletonKey: payload.idempotencyKey,
        retryLimit: 3,
        retryDelay: 2,
        retryBackoff: true,
      });
      return jobId ?? crypto.randomUUID();
    },
    async stop(): Promise<void> {
      if (started) {
        await boss.stop({ graceful: true, timeout: 3000 });
        started = false;
        startPromise = null;
      }
    },
  };
}
