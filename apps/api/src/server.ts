import { loadApiConfig, loadRootEnv } from '@vats/config';
import { createDatabasePool } from '@vats/database';
import { createLogger } from '@vats/logger';

import { createApp } from './app.js';
import { recordAuditEvent } from './infrastructure/audit/audit.service.js';
import { createPgBossQueueClient } from './infrastructure/jobs/verification-queue.js';
import { createPgBossEmailQueueClient } from './modules/auth/notifications/email-queue.js';

loadRootEnv();

function startServer(): void {
  const config = loadApiConfig();
  const logger = createLogger({
    service: 'vats-api',
    environment: config.APP_ENV,
    level: config.LOG_LEVEL,
    pretty: config.NODE_ENV === 'development',
  });

  const pool = createDatabasePool({
    connectionString: config.DATABASE_URL,
    max: config.DATABASE_POOL_MAX,
    connectionTimeoutMillis: config.DATABASE_CONNECTION_TIMEOUT_MS,
    idleTimeoutMillis: config.DATABASE_IDLE_TIMEOUT_MS,
    statementTimeoutMs: config.DATABASE_STATEMENT_TIMEOUT_MS,
    lockTimeoutMs: config.DATABASE_LOCK_TIMEOUT_MS,
    ssl: config.DATABASE_SSL,
    applicationName: 'vats-erp-api',
  });

  const jobQueue = createPgBossQueueClient(config.DATABASE_URL);
  const emailQueue = createPgBossEmailQueueClient(config.DATABASE_URL);

  const app = createApp({ config, logger, pool, jobQueue, emailQueue });

  const server = app.listen(config.API_PORT, () => {
    logger.info(
      { port: config.API_PORT, environment: config.APP_ENV },
      'VATS ERP API server started',
    );
  });

  server.requestTimeout = 30000;
  server.headersTimeout = 35000;

  // Record system startup audit event without blocking server startup
  recordAuditEvent(pool, {
    companyId: null,
    actorUserId: null,
    action: 'system.api.started',
    entityType: 'service',
    entityId: 'vats-api',
    requestId: 'system-startup',
    outcome: 'success',
    safeMetadata: { environment: config.APP_ENV, version: config.APP_VERSION },
  }).catch((err: unknown) => {
    logger.warn(
      { errName: err instanceof Error ? err.name : 'UnknownError' },
      'Startup audit event skipped',
    );
  });

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info({ signal }, 'Graceful shutdown initiated');

    server.close(() => {
      logger.info('HTTP server closed');
    });

    await jobQueue.stop().catch(() => undefined);
    await emailQueue.stop().catch(() => undefined);
    await pool.end().catch(() => undefined);
    logger.info('Database pool closed');
    process.exit(0);
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

try {
  startServer();
} catch (error: unknown) {
  console.error('Fatal API startup error:', error);
  process.exit(1);
}
