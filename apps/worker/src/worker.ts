import os from 'node:os';

import { loadRootEnv, loadWorkerConfig } from '@vats/config';
import { createDatabasePool } from '@vats/database';
import { createLogger } from '@vats/logger';
import PgBoss from 'pg-boss';

import { upsertWorkerHeartbeat } from './heartbeat.js';
import {
  AUTH_EMAIL_JOB_NAME,
  type AuthEmailJobPayload,
  processAuthEmailJob,
} from './jobs/email.job.js';
import {
  VERIFICATION_JOB_NAME,
  type VerificationJobData,
  processVerificationJob,
} from './jobs/verification.job.js';

loadRootEnv();

async function startWorker(): Promise<void> {
  const config = loadWorkerConfig();
  const logger = createLogger({
    service: 'vats-worker',
    environment: config.APP_ENV,
    level: config.LOG_LEVEL,
    pretty: config.NODE_ENV === 'development',
  });

  const workerId = `${os.hostname()}-${process.pid}`;

  const pool = createDatabasePool({
    connectionString: config.WORKER_DATABASE_URL,
    max: config.DATABASE_POOL_MAX,
    connectionTimeoutMillis: config.DATABASE_CONNECTION_TIMEOUT_MS,
    idleTimeoutMillis: config.DATABASE_IDLE_TIMEOUT_MS,
    statementTimeoutMs: config.DATABASE_STATEMENT_TIMEOUT_MS,
    lockTimeoutMs: config.DATABASE_LOCK_TIMEOUT_MS,
    ssl: config.DATABASE_SSL,
    applicationName: 'vats-erp-worker',
  });

  const boss = new PgBoss({
    connectionString: config.WORKER_DATABASE_URL,
    schema: 'pgboss',
    migrate: false,
  });

  boss.on('error', (error) => {
    logger.error({ errorName: error.name, message: error.message }, 'pg-boss runtime error');
  });

  await boss.start();

  await boss.work<VerificationJobData>(VERIFICATION_JOB_NAME, { batchSize: 1 }, async (jobs) => {
    for (const job of jobs) {
      await processVerificationJob(pool, logger, job.id, job.data);
    }
  });

  await boss.work<AuthEmailJobPayload>(AUTH_EMAIL_JOB_NAME, { batchSize: 1 }, async (jobs) => {
    for (const job of jobs) {
      await processAuthEmailJob(
        {
          driver: config.EMAIL_DRIVER,
          host: config.SMTP_HOST,
          port: config.SMTP_PORT,
          user: config.SMTP_USER,
          password: config.SMTP_PASSWORD,
          fromAddress: config.SMTP_FROM_ADDRESS,
          fromName: config.SMTP_FROM_NAME,
        },
        logger,
        job.id,
        job.data,
      );
    }
  });

  await upsertWorkerHeartbeat(pool, {
    workerId,
    workerType: 'pg-boss-worker',
    status: 'running',
  });

  const heartbeatTimer = setInterval(() => {
    upsertWorkerHeartbeat(pool, {
      workerId,
      workerType: 'pg-boss-worker',
      status: 'running',
    }).catch((err: unknown) => {
      logger.error(
        { errorName: err instanceof Error ? err.name : 'UnknownError' },
        'Failed to update worker heartbeat',
      );
    });
  }, config.WORKER_HEARTBEAT_INTERVAL_MS);

  logger.info(
    { workerId, heartbeatIntervalMs: config.WORKER_HEARTBEAT_INTERVAL_MS },
    'VATS ERP background worker started',
  );

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info({ signal, workerId }, 'Worker graceful shutdown initiated');

    clearInterval(heartbeatTimer);

    await upsertWorkerHeartbeat(pool, {
      workerId,
      workerType: 'pg-boss-worker',
      status: 'stopped',
    }).catch(() => undefined);

    await boss.stop({ graceful: true, timeout: 5000 }).catch(() => undefined);
    await pool.end().catch(() => undefined);

    logger.info({ workerId }, 'Worker shutdown complete');
    process.exit(0);
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

startWorker().catch((error: unknown) => {
  console.error('Fatal worker startup error:', error);
  process.exit(1);
});
