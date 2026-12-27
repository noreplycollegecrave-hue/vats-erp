import { sendSuccess } from '../../common/responses/api-response.js';

import type { HealthService } from './health.service.js';
import type { NextFunction, Request, Response } from 'express';

export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  getLive = (_req: Request, res: Response): void => {
    const data = this.healthService.getLiveHealth();
    sendSuccess(res, data, 200);
  };

  getReady = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { ready, data } = await this.healthService.getReadyHealth();
      sendSuccess(res, data, ready ? 200 : 503);
    } catch (error) {
      next(error);
    }
  };

  getSystemStatus = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.healthService.getSystemStatus();
      sendSuccess(res, data, 200);
    } catch (error) {
      next(error);
    }
  };

  getVersion = (_req: Request, res: Response): void => {
    const data = this.healthService.getVersion();
    sendSuccess(res, data, 200);
  };

  triggerVerificationJob = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const body = req.body as { idempotencyKey?: string; note?: string };
      const data = await this.healthService.triggerVerificationJob({
        ...(body.idempotencyKey ? { idempotencyKey: body.idempotencyKey } : {}),
        ...(body.note ? { note: body.note } : {}),
        requestId: res.locals.requestId,
      });
      sendSuccess(res, data, 201);
    } catch (error) {
      next(error);
    }
  };
}
