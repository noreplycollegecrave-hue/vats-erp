import { AppError } from '../common/errors/app-error.js';
import { sendError } from '../common/responses/api-response.js';

import type { AppLogger } from '@vats/logger';
import type { NextFunction, Request, Response } from 'express';

export function createErrorHandler(logger: AppLogger) {
  return (err: unknown, _req: Request, res: Response, _next: NextFunction): void => {
    if (res.headersSent) {
      return;
    }

    if (err instanceof AppError) {
      if (err.statusCode >= 500) {
        logger.error({ requestId: res.locals.requestId, errorCode: err.code }, err.message);
      }
      sendError(res, {
        statusCode: err.statusCode,
        code: err.code,
        message: err.message,
        details: err.details,
      });
      return;
    }

    if (
      err instanceof SyntaxError &&
      'status' in err &&
      (err as { status?: number }).status === 400
    ) {
      sendError(res, {
        statusCode: 400,
        code: 'INVALID_REQUEST',
        message: 'Malformed JSON request body',
      });
      return;
    }

    logger.error(
      {
        requestId: res.locals.requestId,
        errorCode: 'INTERNAL_SERVER_ERROR',
        errorName: err instanceof Error ? err.name : 'UnknownError',
      },
      'Unhandled server error',
    );

    sendError(res, {
      statusCode: 500,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected internal error occurred',
    });
  };
}
