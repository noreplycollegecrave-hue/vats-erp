import rateLimit from 'express-rate-limit';

import { sendError } from '../common/responses/api-response.js';

import type { RequestHandler } from 'express';

export function createRateLimitMiddleware(options: {
  windowMs: number;
  max: number;
}): RequestHandler {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler(_req, res) {
      sendError(res, {
        statusCode: 429,
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests, please try again later.',
      });
    },
  });
}
