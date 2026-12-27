import type { AppLogger } from '@vats/logger';
import type { NextFunction, Request, Response } from 'express';

export function createRequestLoggerMiddleware(logger: AppLogger) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const startNs = process.hrtime.bigint();

    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startNs) / 1_000_000;
      const statusCode = res.statusCode;
      const logPayload = {
        requestId: res.locals.requestId,
        method: req.method,
        route: req.originalUrl,
        statusCode,
        durationMs: Number(durationMs.toFixed(2)),
      };

      if (statusCode >= 500) {
        logger.error(logPayload, 'HTTP request failed');
      } else if (statusCode >= 400) {
        logger.warn(logPayload, 'HTTP request rejected');
      } else {
        logger.info(logPayload, 'HTTP request completed');
      }
    });

    next();
  };
}
