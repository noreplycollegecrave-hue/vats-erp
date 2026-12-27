import crypto from 'node:crypto';

import { PermissionDeniedError } from '../../../common/errors/app-error.js';
import { constantTimeEquals, digestToken, generateOpaqueToken } from '../crypto/token-crypto.js';

import type { NextFunction, Request, Response } from 'express';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function signPreAuthCsrfToken(nonce: string, sessionSecret: string): string {
  const sig = crypto.createHmac('sha256', sessionSecret).update(nonce, 'utf8').digest('base64url');
  return `${nonce}.${sig}`;
}

export function verifyPreAuthCsrfToken(token: string, sessionSecret: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [nonce, sig] = parts;
  if (!nonce || !sig) return false;
  const expected = crypto
    .createHmac('sha256', sessionSecret)
    .update(nonce, 'utf8')
    .digest('base64url');
  return constantTimeEquals(sig, expected);
}

export function createCsrfCookieOptions(isProduction: boolean) {
  return {
    httpOnly: false,
    secure: isProduction,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 12 * 60 * 60 * 1000,
  };
}

export function issuePreAuthCsrfToken(sessionSecret: string): string {
  return signPreAuthCsrfToken(generateOpaqueToken(16), sessionSecret);
}

export function createCsrfProtectionMiddleware(options: {
  sessionSecret: string;
  allowedOrigins: string[];
  csrfCookieName: string;
}) {
  const allowedOriginSet = new Set(options.allowedOrigins.map((o) => o.trim()).filter(Boolean));

  return (req: Request, res: Response, next: NextFunction): void => {
    if (SAFE_METHODS.has(req.method)) {
      next();
      return;
    }

    const origin = req.header('origin');
    if (origin && !allowedOriginSet.has(origin)) {
      next(new PermissionDeniedError('Cross-origin request rejected by CSRF origin policy'));
      return;
    }

    const headerToken = req.header('x-csrf-token');
    if (!headerToken) {
      next(new PermissionDeniedError('Missing CSRF token'));
      return;
    }

    const activeSession = res.locals.authSession;
    if (activeSession) {
      const headerHash = digestToken(headerToken);
      if (!constantTimeEquals(headerHash, activeSession.csrfTokenHash)) {
        next(new PermissionDeniedError('Invalid session CSRF token'));
        return;
      }
      next();
      return;
    }

    const cookieToken = (req.cookies as Record<string, string | undefined> | undefined)?.[
      options.csrfCookieName
    ];
    if (
      !cookieToken ||
      !constantTimeEquals(headerToken, cookieToken) ||
      !verifyPreAuthCsrfToken(headerToken, options.sessionSecret)
    ) {
      next(new PermissionDeniedError('Invalid pre-authentication CSRF token'));
      return;
    }

    next();
  };
}
