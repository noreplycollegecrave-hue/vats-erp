import { ResourceNotFoundError } from '../common/errors/app-error.js';

import type { NextFunction, Request, Response } from 'express';

export function notFoundMiddleware(req: Request, _res: Response, next: NextFunction): void {
  next(new ResourceNotFoundError(`Route ${req.method} ${req.originalUrl} not found`));
}
