import cors from 'cors';
import helmet from 'helmet';

import type { RequestHandler } from 'express';

export function createSecurityMiddleware(options: {
  corsAllowedOrigins: string[];
  isProduction: boolean;
}): RequestHandler[] {
  const allowedSet = new Set(options.corsAllowedOrigins.map((o) => o.trim()).filter(Boolean));

  const helmetMiddleware = helmet({
    contentSecurityPolicy: options.isProduction
      ? {
          directives: {
            defaultSrc: ["'self'"],
            baseUri: ["'self'"],
            frameAncestors: ["'none'"],
            objectSrc: ["'none'"],
          },
        }
      : false,
    crossOriginEmbedderPolicy: false,
    hsts: options.isProduction ? { maxAge: 31536000, includeSubDomains: true } : false,
  });

  const corsMiddleware = cors({
    origin(origin, callback) {
      if (!origin) {
        callback(null, true);
        return;
      }
      if (allowedSet.has(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-Request-Id', 'X-CSRF-Token'],
    maxAge: 600,
  });

  return [helmetMiddleware, corsMiddleware];
}
