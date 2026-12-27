import type { AuthenticationLevel, RequestContext } from '@vats/contracts';

export interface ActiveSessionRecord {
  id: string;
  userId: string;
  activeCompanyId: string | null;
  csrfTokenHash: string;
  authenticationLevel: AuthenticationLevel;
  credentialVersion: number;
  authenticatedAt: Date;
  lastActivityAt: Date;
  idleExpiresAt: Date;
  absoluteExpiresAt: Date;
}

declare global {
  namespace Express {
    interface Locals {
      requestId: string;
      requestContext?: RequestContext;
      authSession?: ActiveSessionRecord;
    }
  }
}

export {};
