import { AuthenticationRequiredError, InvalidRequestError } from '../../common/errors/app-error.js';
import { sendSuccess } from '../../common/responses/api-response.js';
import { createCsrfCookieOptions, issuePreAuthCsrfToken } from './csrf/csrf.middleware.js';
import {
  createSessionCookieOptions,
  getSessionCookieName,
  type IssuedSessionTokens,
} from './sessions/session.repository.js';

import type { AuthService } from './auth.service.js';
import type { ApiConfig } from '@vats/config';
import type { NextFunction, Request, Response } from 'express';

export const CSRF_COOKIE_NAME = 'vats_csrf';

export class AuthController {
  private readonly isProduction: boolean;
  private readonly sessionCookieName: string;

  constructor(
    private readonly authService: AuthService,
    private readonly config: ApiConfig,
  ) {
    this.isProduction = config.NODE_ENV === 'production';
    this.sessionCookieName = getSessionCookieName(config.SESSION_COOKIE_NAME, this.isProduction);
  }

  private setSessionCookies(res: Response, tokens: IssuedSessionTokens): void {
    res.cookie(
      this.sessionCookieName,
      tokens.rawSessionToken,
      createSessionCookieOptions(this.isProduction, tokens.absoluteExpiresAt),
    );
    res.cookie(CSRF_COOKIE_NAME, tokens.rawCsrfToken, createCsrfCookieOptions(this.isProduction));
  }

  private clearSessionCookies(res: Response): void {
    res.clearCookie(this.sessionCookieName, { path: '/' });
    res.clearCookie(CSRF_COOKIE_NAME, { path: '/' });
  }

  private clientMeta(req: Request, res: Response) {
    return {
      ipAddress: req.ip,
      userAgent: req.header('user-agent'),
      requestId: res.locals.requestId,
    };
  }

  getCsrf = (req: Request, res: Response): void => {
    const existingCookie = (req.cookies as Record<string, string | undefined> | undefined)?.[
      CSRF_COOKIE_NAME
    ];
    if (res.locals.authSession && existingCookie) {
      sendSuccess(res, { csrfToken: existingCookie }, 200);
      return;
    }

    const token = issuePreAuthCsrfToken(this.config.SESSION_SECRET);
    res.cookie(CSRF_COOKIE_NAME, token, createCsrfCookieOptions(this.isProduction));
    sendSuccess(res, { csrfToken: token }, 200);
  };

  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = req.body as { companyCode?: string; identifier: string; password: string };
      const result = await this.authService.login(body, this.clientMeta(req, res));
      if (result.issuedSession) {
        this.setSessionCookies(res, result.issuedSession);
      }
      sendSuccess(res, result.data, 200);
    } catch (error) {
      next(error);
    }
  };

  verifyMfa = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = req.body as { challengeToken: string; code: string };
      const result = await this.authService.verifyMfaChallenge(body, this.clientMeta(req, res));
      this.setSessionCookies(res, result.issuedSession);
      sendSuccess(res, result.data, 200);
    } catch (error) {
      next(error);
    }
  };

  verifyRecovery = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = req.body as { challengeToken: string; recoveryCode: string };
      const result = await this.authService.verifyRecoveryCode(body, this.clientMeta(req, res));
      this.setSessionCookies(res, result.issuedSession);
      sendSuccess(res, result.data, 200);
    } catch (error) {
      next(error);
    }
  };

  logout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = res.locals.authSession;
      if (session) {
        await this.authService.logout(session, this.clientMeta(req, res));
      }
      this.clearSessionCookies(res);
      sendSuccess(res, { loggedOut: true }, 200);
    } catch (error) {
      next(error);
    }
  };

  logoutAll = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = res.locals.authSession;
      if (!session) throw new AuthenticationRequiredError('Authentication required');
      const revokedCount = await this.authService.logoutAll(session, this.clientMeta(req, res));
      this.clearSessionCookies(res);
      sendSuccess(res, { loggedOut: true, revokedCount }, 200);
    } catch (error) {
      next(error);
    }
  };

  me = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = res.locals.authSession;
      if (!session) throw new AuthenticationRequiredError('Authentication required');
      const data = await this.authService.getMe(session);
      sendSuccess(res, data, 200);
    } catch (error) {
      next(error);
    }
  };

  reauthenticate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = res.locals.authSession;
      if (!session) throw new AuthenticationRequiredError('Authentication required');
      const body = req.body as { password: string };
      const { rotatedSession } = await this.authService.reauthenticate(
        session,
        body.password,
        this.clientMeta(req, res),
      );
      this.setSessionCookies(res, rotatedSession);
      sendSuccess(res, { reauthenticated: true }, 200);
    } catch (error) {
      next(error);
    }
  };

  forgotPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = req.body as { identifier: string };
      await this.authService.forgotPassword(body.identifier, this.clientMeta(req, res));
      sendSuccess(
        res,
        {
          message:
            'If an eligible account exists, password reset instructions will be sent to the registered email address.',
        },
        200,
      );
    } catch (error) {
      next(error);
    }
  };

  resetPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = req.body as { token: string; newPassword: string };
      await this.authService.resetPassword(body, this.clientMeta(req, res));
      this.clearSessionCookies(res);
      sendSuccess(res, { reset: true }, 200);
    } catch (error) {
      next(error);
    }
  };

  changePassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = res.locals.authSession;
      if (!session) throw new AuthenticationRequiredError('Authentication required');
      const body = req.body as { currentPassword: string; newPassword: string };
      const { rotatedSession } = await this.authService.changePassword(
        session,
        body,
        this.clientMeta(req, res),
      );
      this.setSessionCookies(res, rotatedSession);
      sendSuccess(res, { changed: true }, 200);
    } catch (error) {
      next(error);
    }
  };

  verifyInvitation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = req.body as { token: string };
      const data = await this.authService.verifyInvitation(body.token);
      sendSuccess(res, data, 200);
    } catch (error) {
      next(error);
    }
  };

  acceptInvitation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = req.body as { token: string; newPassword?: string };
      const data = await this.authService.acceptInvitation(
        body,
        res.locals.authSession,
        this.clientMeta(req, res),
      );
      sendSuccess(res, data, 200);
    } catch (error) {
      next(error);
    }
  };

  setupMfa = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = res.locals.authSession;
      if (!session) throw new AuthenticationRequiredError('Authentication required');
      const data = await this.authService.setupMfa(session);
      sendSuccess(res, data, 200);
    } catch (error) {
      next(error);
    }
  };

  confirmMfa = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = res.locals.authSession;
      if (!session) throw new AuthenticationRequiredError('Authentication required');
      const body = req.body as { code: string };
      const { data, rotatedSession } = await this.authService.confirmMfa(
        session,
        body.code,
        this.clientMeta(req, res),
      );
      this.setSessionCookies(res, rotatedSession);
      sendSuccess(res, data, 200);
    } catch (error) {
      next(error);
    }
  };

  regenerateRecoveryCodes = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const session = res.locals.authSession;
      if (!session) throw new AuthenticationRequiredError('Authentication required');
      const data = await this.authService.regenerateRecoveryCodes(
        session,
        this.clientMeta(req, res),
      );
      sendSuccess(res, data, 200);
    } catch (error) {
      next(error);
    }
  };

  disableMfa = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = res.locals.authSession;
      if (!session) throw new AuthenticationRequiredError('Authentication required');
      await this.authService.disableMfa(session, this.clientMeta(req, res));
      sendSuccess(res, { disabled: true }, 200);
    } catch (error) {
      next(error);
    }
  };

  getCompanies = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = res.locals.authSession;
      if (!session) throw new AuthenticationRequiredError('Authentication required');
      const me = await this.authService.getMe(session);
      sendSuccess(res, { activeCompany: me.activeCompany, memberships: me.memberships }, 200);
    } catch (error) {
      next(error);
    }
  };

  selectOrSwitchCompany = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const session = res.locals.authSession;
      if (!session) throw new AuthenticationRequiredError('Authentication required');
      const body = req.body as { companyId: string };
      const { data, rotatedSession } = await this.authService.selectOrSwitchCompany(
        session,
        body.companyId,
        this.clientMeta(req, res),
      );
      this.setSessionCookies(res, rotatedSession);
      sendSuccess(res, data, 200);
    } catch (error) {
      next(error);
    }
  };

  listSessions = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = res.locals.authSession;
      if (!session) throw new AuthenticationRequiredError('Authentication required');
      const sessions = await this.authService.listSessions(session);
      sendSuccess(res, { sessions }, 200);
    } catch (error) {
      next(error);
    }
  };

  revokeSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = res.locals.authSession;
      if (!session) throw new AuthenticationRequiredError('Authentication required');
      const rawParam = req.params.sessionId;
      const sessionId = Array.isArray(rawParam) ? rawParam[0] : rawParam;
      if (!sessionId || !/^[0-9a-f-]{36}$/i.test(sessionId)) {
        throw new InvalidRequestError('Invalid sessionId parameter');
      }
      await this.authService.revokeSession(session, sessionId, this.clientMeta(req, res));
      if (sessionId === session.id) {
        this.clearSessionCookies(res);
      }
      sendSuccess(res, { revoked: true }, 200);
    } catch (error) {
      next(error);
    }
  };

  revokeOtherSessions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = res.locals.authSession;
      if (!session) throw new AuthenticationRequiredError('Authentication required');
      const revokedCount = await this.authService.revokeOtherSessions(
        session,
        this.clientMeta(req, res),
      );
      sendSuccess(res, { revokedCount }, 200);
    } catch (error) {
      next(error);
    }
  };

  listLoginHistory = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = res.locals.authSession;
      if (!session) throw new AuthenticationRequiredError('Authentication required');
      const items = await this.authService.listLoginHistory(session.userId);
      sendSuccess(res, { items }, 200);
    } catch (error) {
      next(error);
    }
  };

  listSecurityEvents = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = res.locals.authSession;
      if (!session) throw new AuthenticationRequiredError('Authentication required');
      const items = await this.authService.listSecurityEvents(session.userId);
      sendSuccess(res, { items }, 200);
    } catch (error) {
      next(error);
    }
  };
}
