import { ValidationError } from '../common/errors/app-error.js';

import type { NextFunction, Request, Response } from 'express';
import type { z } from 'zod';

export function validateBody(schema: z.ZodType<unknown>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        field: issue.path.join('.') || undefined,
        message: issue.message,
        code: issue.code,
      }));
      next(new ValidationError('Invalid request body', details));
      return;
    }
    req.body = parsed.data;
    next();
  };
}
