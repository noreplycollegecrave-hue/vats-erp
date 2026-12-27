import { maskIpAddress } from '../crypto/token-crypto.js';
import { getSessionCookieName, type SessionRepository } from './session.repository.js';

import type { AuthRepository } from '../auth.repository.js';
import type { ApiConfig } from '@vats/config';
import type { AuthenticatedPrincipal, CompanyContext } from '@vats/contracts';
import type { NextFunction, Request, Response } from 'express';

export function createSessionAuthMiddleware(options: {
  config: ApiConfig;
  sessionRepo: SessionRepository;
  authRepo: AuthRepository;
}) {
  const isProduction = options.config.NODE_ENV === 'production';
  const cookieName = getSessionCookieName(options.config.SESSION_COOKIE_NAME, isProduction);

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const cookies = req.cookies as Record<string, string | undefined> | undefined;
      const rawToken = cookies?.[cookieName];

      const baseContext = {
        requestId: res.locals.requestId,
        principal: null,
        companyContext: null,
        ipAddress: maskIpAddress(req.ip),
        userAgent: req.header('user-agent') ?? null,
      };

      if (!rawToken) {
        res.locals.requestContext = baseContext;
        next();
        return;
      }

      const session = await options.sessionRepo.findByRawToken(rawToken);
      const now = new Date();
      if (
        session?.revokedAt !== null ||
        session.idleExpiresAt <= now ||
        session.absoluteExpiresAt <= now
      ) {
        res.locals.requestContext = baseContext;
        next();
        return;
      }

      const user = await options.authRepo.getUserById(session.userId);
      const credential = await options.authRepo.getCredentialByUserId(session.userId);

      if (
        user?.status !== 'active' ||
        (credential && credential.credentialVersion !== session.credentialVersion)
      ) {
        await options.sessionRepo.revokeSession(
          session.id,
          session.userId,
          'account_or_credential_invalid',
        );
        res.locals.requestContext = baseContext;
        next();
        return;
      }

      const memberships = await options.authRepo.getUserActiveMemberships(user.id);
      const activeMembership = session.activeCompanyId
        ? memberships.find((m) => m.companyId === session.activeCompanyId)
        : undefined;

      if (session.activeCompanyId && !activeMembership) {
        await options.sessionRepo.revokeSession(session.id, session.userId, 'membership_revoked');
        res.locals.requestContext = baseContext;
        next();
        return;
      }

      const principal: AuthenticatedPrincipal = {
        userId: user.id,
        normalizedEmail: user.normalizedEmail,
        displayName: user.displayName,
        status: 'active',
        memberships: memberships.map((m) => ({
          membershipId: m.membershipId,
          companyId: m.companyId,
          status: 'active',
        })),
        roleAssignments: memberships.flatMap((m) =>
          m.roles.map((r) => ({
            roleId: r.roleId,
            roleCode: r.roleCode,
            companyId: m.companyId,
            plantId: r.plantId,
            permissions: r.permissions,
            validFrom: r.validFrom,
            validUntil: r.validUntil,
          })),
        ),
      };

      const companyContext: CompanyContext | null = activeMembership
        ? {
            companyId: activeMembership.companyId,
            membershipId: activeMembership.membershipId,
          }
        : null;

      res.locals.authSession = {
        id: session.id,
        userId: session.userId,
        activeCompanyId: session.activeCompanyId,
        csrfTokenHash: session.csrfTokenHash,
        authenticationLevel: session.authenticationLevel as
          'partial_company_select' | 'password' | 'mfa',
        credentialVersion: session.credentialVersion,
        authenticatedAt: session.authenticatedAt,
        lastActivityAt: session.lastActivityAt,
        idleExpiresAt: session.idleExpiresAt,
        absoluteExpiresAt: session.absoluteExpiresAt,
      };

      // Partial sessions (company selection pending) must not grant full authenticated principal yet
      res.locals.requestContext = {
        ...baseContext,
        principal: session.authenticationLevel === 'partial_company_select' ? null : principal,
        companyContext,
      };

      void options.sessionRepo
        .touchActivity(session.id, options.config.SESSION_IDLE_TIMEOUT_MINUTES)
        .catch(() => undefined);

      next();
    } catch (error) {
      next(error);
    }
  };
}
