import {
  changePasswordBodySchema,
  forgotPasswordBodySchema,
  invitationAcceptBodySchema,
  invitationVerifyBodySchema,
  loginBodySchema,
  mfaConfirmBodySchema,
  mfaRecoveryVerifyBodySchema,
  mfaVerifyBodySchema,
  reauthenticateBodySchema,
  resetPasswordBodySchema,
  selectCompanyBodySchema,
} from '@vats/validation';
import { Router, type NextFunction, type Request, type Response } from 'express';

import { AuthenticationRequiredError } from '../../common/errors/app-error.js';
import { createRateLimitMiddleware } from '../../middleware/rate-limit.js';
import { validateBody } from '../../middleware/validate.js';
import { requireAuthentication } from '../../security/authorization/middleware.js';

import type { AuthController } from './auth.controller.js';

function requireSessionPresent() {
  return (_req: Request, res: Response, next: NextFunction): void => {
    if (!res.locals.authSession) {
      next(new AuthenticationRequiredError('Authentication session required'));
      return;
    }
    next();
  };
}

export function createAuthRouter(controller: AuthController): Router {
  const router = Router();

  const authRateLimit = createRateLimitMiddleware({ windowMs: 60_000, max: 20 });
  const resetRateLimit = createRateLimitMiddleware({ windowMs: 60_000, max: 10 });

  router.get('/csrf', controller.getCsrf);

  // Public / pre-authentication endpoints
  router.post('/login', authRateLimit, validateBody(loginBodySchema), controller.login);
  router.post(
    '/mfa/verify',
    authRateLimit,
    validateBody(mfaVerifyBodySchema),
    controller.verifyMfa,
  );
  router.post(
    '/mfa/recovery/verify',
    authRateLimit,
    validateBody(mfaRecoveryVerifyBodySchema),
    controller.verifyRecovery,
  );
  router.post(
    '/forgot-password',
    resetRateLimit,
    validateBody(forgotPasswordBodySchema),
    controller.forgotPassword,
  );
  router.post(
    '/reset-password',
    resetRateLimit,
    validateBody(resetPasswordBodySchema),
    controller.resetPassword,
  );
  router.post(
    '/invitations/verify',
    authRateLimit,
    validateBody(invitationVerifyBodySchema),
    controller.verifyInvitation,
  );
  router.post(
    '/invitations/accept',
    authRateLimit,
    validateBody(invitationAcceptBodySchema),
    controller.acceptInvitation,
  );

  // Session-present endpoints (allows partial_company_select or full session)
  router.post('/logout', controller.logout);
  router.post('/logout-all', requireSessionPresent(), controller.logoutAll);
  router.get('/me', requireSessionPresent(), controller.me);
  router.post(
    '/reauthenticate',
    requireSessionPresent(),
    validateBody(reauthenticateBodySchema),
    controller.reauthenticate,
  );
  router.get('/companies', requireSessionPresent(), controller.getCompanies);
  router.post(
    '/select-company',
    requireSessionPresent(),
    validateBody(selectCompanyBodySchema),
    controller.selectOrSwitchCompany,
  );

  // Full authenticated endpoints
  router.post(
    '/switch-company',
    requireAuthentication(),
    validateBody(selectCompanyBodySchema),
    controller.selectOrSwitchCompany,
  );
  router.post(
    '/change-password',
    requireAuthentication(),
    validateBody(changePasswordBodySchema),
    controller.changePassword,
  );
  router.post('/mfa/setup', requireSessionPresent(), controller.setupMfa);
  router.post(
    '/mfa/confirm',
    requireSessionPresent(),
    validateBody(mfaConfirmBodySchema),
    controller.confirmMfa,
  );
  router.post(
    '/mfa/recovery/regenerate',
    requireAuthentication(),
    controller.regenerateRecoveryCodes,
  );
  router.post('/mfa/disable', requireAuthentication(), controller.disableMfa);

  router.get('/sessions', requireAuthentication(), controller.listSessions);
  router.delete('/sessions/:sessionId', requireAuthentication(), controller.revokeSession);
  router.post('/sessions/revoke-others', requireAuthentication(), controller.revokeOtherSessions);

  router.get('/login-history', requireAuthentication(), controller.listLoginHistory);
  router.get('/security-events', requireAuthentication(), controller.listSecurityEvents);

  return router;
}
