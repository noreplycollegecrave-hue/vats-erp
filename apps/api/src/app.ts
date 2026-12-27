import express, { type Express } from 'express';
import swaggerUi from 'swagger-ui-express';

import { createOpenApiSpec } from './documentation/openapi.js';
import { createErrorHandler } from './middleware/error-handler.js';
import { notFoundMiddleware } from './middleware/not-found.js';
import { createRateLimitMiddleware } from './middleware/rate-limit.js';
import { requestIdMiddleware } from './middleware/request-id.js';
import { createRequestLoggerMiddleware } from './middleware/request-logger.js';
import { createSecurityMiddleware } from './middleware/security.js';
import { HealthController } from './modules/health/health.controller.js';
import { HealthRepository } from './modules/health/health.repository.js';
import { createHealthRouter } from './modules/health/health.routes.js';
import { HealthService } from './modules/health/health.service.js';

import type { JobQueueClient } from './infrastructure/jobs/verification-queue.js';
import type { ApiConfig } from '@vats/config';
import type { AppLogger } from '@vats/logger';
import type { Pool } from 'pg';

export interface CreateAppDependencies {
  config: ApiConfig;
  logger: AppLogger;
  pool: Pool;
  jobQueue?: JobQueueClient;
}

export function createApp(deps: CreateAppDependencies): Express {
  const { config, logger, pool, jobQueue } = deps;
  const isProduction = config.NODE_ENV === 'production';

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.TRUST_PROXY ? 1 : false);

  app.use(requestIdMiddleware);
  app.use(createRequestLoggerMiddleware(logger));
  app.use(
    ...createSecurityMiddleware({
      corsAllowedOrigins: config.CORS_ALLOWED_ORIGINS.split(','),
      isProduction,
    }),
  );
  app.use(
    createRateLimitMiddleware({
      windowMs: config.RATE_LIMIT_WINDOW_MS,
      max: config.RATE_LIMIT_MAX,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));

  const healthRepo = new HealthRepository(pool);
  const healthService = new HealthService(
    healthRepo,
    {
      appName: config.APP_NAME,
      appVersion: config.APP_VERSION,
      environment: config.APP_ENV,
      workerStaleAfterMs: config.WORKER_STALE_AFTER_MS,
    },
    jobQueue,
  );
  const healthController = new HealthController(healthService);

  const openApiSpec = createOpenApiSpec({
    version: config.APP_VERSION,
    environment: config.APP_ENV,
  });

  if (!isProduction) {
    app.get('/api/v1/openapi.json', (_req, res) => {
      res.status(200).json(openApiSpec);
    });
    app.use('/api/v1/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  }

  app.use('/api/v1', createHealthRouter(healthController, { isProduction }));

  app.use(notFoundMiddleware);
  app.use(createErrorHandler(logger));

  return app;
}
