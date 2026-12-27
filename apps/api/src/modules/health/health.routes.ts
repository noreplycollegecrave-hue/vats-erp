import { triggerVerificationJobBodySchema } from '@vats/validation';
import { Router } from 'express';

import { validateBody } from '../../middleware/validate.js';
import { requireAuthentication } from '../../security/authorization/middleware.js';

import type { HealthController } from './health.controller.js';

export function createHealthRouter(
  controller: HealthController,
  options: { isProduction: boolean },
): Router {
  const router = Router();

  router.get('/health/live', controller.getLive);
  router.get('/health/ready', controller.getReady);
  router.get('/version', controller.getVersion);

  if (options.isProduction) {
    router.get('/system/status', requireAuthentication(), controller.getSystemStatus);
    // Development verification-job endpoint is intentionally disabled in production
  } else {
    router.get('/system/status', controller.getSystemStatus);
    router.post(
      '/system/verification-job',
      validateBody(triggerVerificationJobBodySchema),
      controller.triggerVerificationJob,
    );
  }

  return router;
}
