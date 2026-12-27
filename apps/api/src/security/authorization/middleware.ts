import {
  AuthenticationRequiredError,
  InvalidRequestError,
  PermissionDeniedError,
} from '../../common/errors/app-error.js';
import { evaluateAuthorization } from './evaluator.js';

import type { PermissionCode } from '@vats/contracts';
import type { NextFunction, Request, Response } from 'express';

export function requireAuthentication() {
  return (_req: Request, res: Response, next: NextFunction): void => {
    const principal = res.locals.requestContext?.principal ?? null;
    if (!principal) {
      next(new AuthenticationRequiredError('Authentication is required for this endpoint'));
      return;
    }
    next();
  };
}

export function requireCompanyScope() {
  return (_req: Request, res: Response, next: NextFunction): void => {
    const ctx = res.locals.requestContext;
    if (!ctx?.principal) {
      next(new AuthenticationRequiredError('Authentication is required'));
      return;
    }
    if (!ctx.companyContext) {
      next(new InvalidRequestError('Active company scope is required'));
      return;
    }
    const membership = ctx.principal.memberships.find(
      (m) => m.companyId === ctx.companyContext?.companyId && m.status === 'active',
    );
    if (!membership) {
      next(
        new PermissionDeniedError('User does not have active membership in the requested company'),
      );
      return;
    }
    next();
  };
}

export function requirePermission(permission: PermissionCode) {
  return (_req: Request, res: Response, next: NextFunction): void => {
    const ctx = res.locals.requestContext;
    if (!ctx?.principal) {
      next(new AuthenticationRequiredError('Authentication is required'));
      return;
    }
    if (!ctx.companyContext) {
      next(new PermissionDeniedError('Company scope is required for permission evaluation'));
      return;
    }

    const decision = evaluateAuthorization({
      principal: ctx.principal,
      permission,
      scope: {
        companyId: ctx.companyContext.companyId,
        ...(ctx.companyContext.plantId ? { plantId: ctx.companyContext.plantId } : {}),
      },
    });

    if (!decision.allowed) {
      next(new PermissionDeniedError(decision.reason));
      return;
    }

    next();
  };
}
