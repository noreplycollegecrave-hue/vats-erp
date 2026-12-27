import crypto from 'node:crypto';

import { eq, schema } from '@vats/database';
import { createLogger } from '@vats/logger';
import PgBoss from 'pg-boss';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  countFreshWorkers,
  isHeartbeatStale,
  upsertWorkerHeartbeat,
} from '../../apps/worker/src/heartbeat.js';
import {
  VERIFICATION_JOB_NAME,
  processVerificationJob,
} from '../../apps/worker/src/jobs/verification.job.js';
import { createTestPool, getTestDatabaseUrls } from './helpers/test-db.js';

import type { Pool } from 'pg';

describe('Background Worker & pg-boss Integration Tests', () => {
  let workerPool: Pool;
  let boss: PgBoss;
  const logger = createLogger({
    service: 'vats-worker-test',
    environment: 'test',
    level: 'silent',
  });

  beforeAll(async () => {
    const { workerUrl } = getTestDatabaseUrls();
    workerPool = createTestPool(workerUrl, 3);
    boss = new PgBoss({
      connectionString: workerUrl,
      schema: 'pgboss',
      migrate: false,
    });
    await boss.start();
  });

  afterAll(async () => {
    await boss.stop({ graceful: true, timeout: 3000 });
    await workerPool.end();
  });

  it('enqueues, processes, and enforces idempotency for verification jobs', async () => {
    const idempotencyKey = `test-idem-${crypto.randomUUID()}`;
    const jobId = await boss.send(
      VERIFICATION_JOB_NAME,
      {
        idempotencyKey,
        note: 'integration-test',
        requestedAt: new Date().toISOString(),
        requestId: 'req-worker-1',
      },
      { singletonKey: idempotencyKey, retryLimit: 2 },
    );

    expect(jobId).toBeTruthy();

    const first = await processVerificationJob(workerPool, logger, jobId, {
      idempotencyKey,
      note: 'integration-test',
      requestedAt: new Date().toISOString(),
      requestId: 'req-worker-1',
    });
    expect(first.executed).toBe(true);
    expect(first.duplicate).toBe(false);

    // Second execution with same idempotencyKey must not create duplicate effects
    const second = await processVerificationJob(workerPool, logger, jobId, {
      idempotencyKey,
      note: 'integration-test',
      requestedAt: new Date().toISOString(),
      requestId: 'req-worker-1',
    });
    expect(second.executed).toBe(false);
    expect(second.duplicate).toBe(true);

    // Verify only 1 record exists in jobs.verification_executions
    const res = await workerPool.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM jobs.verification_executions WHERE idempotency_key = $1`,
      [idempotencyKey],
    );
    expect(res.rows[0]?.count).toBe(1);
  });

  it('rejects malformed job payload so pg-boss retry/failure policy triggers', async () => {
    await expect(
      processVerificationJob(workerPool, logger, 'bad-job-id', {
        idempotencyKey: '',
        requestedAt: new Date().toISOString(),
        requestId: 'req-bad',
      }),
    ).rejects.toThrow(/missing required idempotencyKey/);
  });

  it('records worker heartbeat and detects stale heartbeats', async () => {
    const workerId = `test-worker-${crypto.randomUUID().slice(0, 8)}`;
    await upsertWorkerHeartbeat(workerPool, {
      workerId,
      workerType: 'pg-boss-worker',
      status: 'running',
    });

    const freshCount = await countFreshWorkers(workerPool, 30000);
    expect(freshCount).toBeGreaterThanOrEqual(1);

    // Verify stale detection logic
    const oldDate = new Date(Date.now() - 60_000);
    expect(isHeartbeatStale(oldDate, 35_000)).toBe(true);
    expect(isHeartbeatStale(new Date(), 35_000)).toBe(false);

    await upsertWorkerHeartbeat(workerPool, {
      workerId,
      workerType: 'pg-boss-worker',
      status: 'stopped',
    });

    // Cleanup test row
    await workerPool.query(`DELETE FROM jobs.worker_heartbeats WHERE worker_id = $1`, [workerId]);
    expect(schema.workerHeartbeats).toBeDefined();
    expect(eq).toBeDefined();
  });
});
