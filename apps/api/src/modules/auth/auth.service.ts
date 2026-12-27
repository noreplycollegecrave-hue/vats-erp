import crypto from 'node:crypto';

import {
  AuthenticationRequiredError,
  InvalidRequestError,
  PermissionDeniedError,
  ResourceNotFoundError,
  ValidationError,
} from '../../common/errors/app-error.js';
import { recordAuditEvent } from '../../infrastructure/audit/audit.service.js';
import {
  decryptSecret,
  digestToken,
  encryptSecret,
  generateOpaqueToken,
  maskIpAddress,
  parseUserAgent,
} from './crypto/token-crypto.js';
import {
  createTotpEnrollment,
  generateRecoveryCodes,
  normalizeRecoveryCodeDigest,
  verifyTotpCode,
} from './mfa/totp.service.js';
import { hashPassword, verifyPassword } from './password/password.service.js';

import type { ActiveSessionRecord } from '../../types/express.d.js';
import type { AuthRepository, UserMembershipRow } from './auth.repository.js';
import type { EmailQueueClient } from './notifications/email-queue.js';
import type { IssuedSessionTokens, SessionRepository } from './sessions/session.repository.js';
import type { ApiConfig } from '@vats/config';
import type {
  AuthCompanyMembershipSummary,
  AuthMeData,
  AuthSessionItem,
  AuthUserSummary,
  InvitationVerifyData,
  LoginHistoryItem,
  LoginResponseData,
  MfaRecoveryCodesData,
  MfaSetupData,
  PermissionCode,
  SecurityEventItem,
} from '@vats/contracts';
import type { Pool } from 'pg';

const PRIVILEGED_ROLE_CODES = new Set([
  'SUPER_ADMIN',
  'MANAGING_DIRECTOR',
  'CFO',
  'FINANCE_APPROVER',
  'HR_ADMIN',
  'IT_ADMIN',
]);

export interface ClientMetadata {
  ipAddress?: string | undefined;
  userAgent?: string | undefined;
  requestId: string;
}

function toCompanySummary(m: UserMembershipRow): AuthCompanyMembershipSummary {
  return {
    membershipId: m.membershipId,
    companyId: m.companyId,
    companyCode: m.companyCode,
    companyName: m.companyName,
    employeeCode: m.employeeCode,
    roles: m.roles.map((r) => ({
      roleId: r.roleId,
      roleCode: r.roleCode,
      roleName: r.roleName,
      plantId: r.plantId,
    })),
  };
}

function hasPrivilegedRole(memberships: UserMembershipRow[]): boolean {
  return memberships.some((m) => m.roles.some((r) => PRIVILEGED_ROLE_CODES.has(r.roleCode)));
}

export class AuthService {
  constructor(
    private readonly pool: Pool,
    private readonly config: ApiConfig,
    private readonly authRepo: AuthRepository,
    private readonly sessionRepo: SessionRepository,
    private readonly emailQueue?: EmailQueueClient,
  ) {}

  private async buildUserSummary(userId: string): Promise<AuthUserSummary> {
    const user = await this.authRepo.getUserById(userId);
    if (!user) throw new AuthenticationRequiredError('User account not found');
    const cred = await this.authRepo.getCredentialByUserId(userId);
    const activeFactor = await this.authRepo.getActiveMfaFactor(userId);
    const recoveryCodesRemaining = activeFactor
      ? await this.authRepo.countRemainingRecoveryCodes(userId)
      : 0;

    return {
      userId: user.id,
      normalizedEmail: user.normalizedEmail,
      displayName: user.displayName,
      status: user.status,
      mfaEnabled: Boolean(activeFactor),
      mfaRequired: user.mfaRequired,
      recoveryCodesRemaining,
      lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
      passwordChangedAt: cred ? cred.passwordChangedAt.toISOString() : null,
      mustChangePassword: cred?.mustChangePassword ?? false,
    };
  }

  private async emitAuditAndSecurityEvent(opts: {
    userId: string | null;
    companyId: string | null;
    action: string;
    severity: 'info' | 'warning' | 'high';
    outcome: 'success' | 'denied' | 'failure';
    requestId: string;
    safeMetadata?: Record<string, unknown>;
  }): Promise<void> {
    await this.authRepo
      .recordSecurityEvent({
        userId: opts.userId,
        companyId: opts.companyId,
        eventType: opts.action,
        severity: opts.severity,
        requestId: opts.requestId,
        ...(opts.safeMetadata ? { safeMetadata: opts.safeMetadata } : {}),
      })
      .catch(() => undefined);

    await recordAuditEvent(this.pool, {
      companyId: opts.companyId,
      actorUserId: opts.userId,
      actorType: opts.userId ? 'user' : 'system',
      action: opts.action,
      entityType: 'auth_session',
      entityId: opts.userId ?? 'anonymous',
      requestId: opts.requestId,
      outcome: opts.outcome,
      ...(opts.safeMetadata ? { safeMetadata: opts.safeMetadata } : {}),
    }).catch(() => undefined);
  }

  async login(
    input: { companyCode?: string | undefined; identifier: string; password: string },
    meta: ClientMetadata,
  ): Promise<{ data: LoginResponseData; issuedSession?: IssuedSessionTokens | undefined }> {
    const ipRef = maskIpAddress(meta.ipAddress);
    const identifierRef = digestToken(input.identifier.trim().toLowerCase()).slice(0, 16);

    const resolved = await this.authRepo.resolveLoginIdentity(input.companyCode, input.identifier);

    if (!resolved?.passwordHash) {
      await this.authRepo.recordFailedLoginAttempt({
        userId: resolved?.userId ?? null,
        companyId: resolved?.resolvedCompanyId ?? null,
        identifierReference: identifierRef,
        ipReference: ipRef,
        failureCategory: 'invalid_credentials',
        requestId: meta.requestId,
        maxAttempts: this.config.LOGIN_MAX_FAILED_ATTEMPTS,
        lockDurationMinutes: this.config.LOGIN_LOCK_DURATION_MINUTES,
      });
      await this.emitAuditAndSecurityEvent({
        userId: resolved?.userId ?? null,
        companyId: resolved?.resolvedCompanyId ?? null,
        action: 'AUTH_LOGIN_FAILURE',
        severity: 'warning',
        outcome: 'failure',
        requestId: meta.requestId,
        safeMetadata: { reason: 'invalid_credentials', ipRef },
      });
      throw new AuthenticationRequiredError('Invalid credentials');
    }

    const now = new Date();
    if (resolved.lockedUntil && resolved.lockedUntil > now) {
      await this.emitAuditAndSecurityEvent({
        userId: resolved.userId,
        companyId: resolved.resolvedCompanyId,
        action: 'AUTH_LOGIN_RESTRICTED',
        severity: 'warning',
        outcome: 'denied',
        requestId: meta.requestId,
        safeMetadata: { reason: 'temporary_lockout', ipRef },
      });
      throw new AuthenticationRequiredError(
        'Too many failed login attempts. Please try again later.',
      );
    }

    const passwordValid = await verifyPassword(resolved.passwordHash, input.password);
    if (!passwordValid) {
      const { lockedNow } = await this.authRepo.recordFailedLoginAttempt({
        userId: resolved.userId,
        companyId: resolved.resolvedCompanyId,
        identifierReference: identifierRef,
        ipReference: ipRef,
        failureCategory: 'wrong_password',
        requestId: meta.requestId,
        maxAttempts: this.config.LOGIN_MAX_FAILED_ATTEMPTS,
        lockDurationMinutes: this.config.LOGIN_LOCK_DURATION_MINUTES,
      });
      await this.emitAuditAndSecurityEvent({
        userId: resolved.userId,
        companyId: resolved.resolvedCompanyId,
        action: lockedNow ? 'AUTH_LOGIN_RESTRICTED' : 'AUTH_LOGIN_FAILURE',
        severity: lockedNow ? 'high' : 'warning',
        outcome: 'failure',
        requestId: meta.requestId,
        safeMetadata: { reason: 'wrong_password', lockedNow, ipRef },
      });
      throw new AuthenticationRequiredError('Invalid credentials');
    }

    if (resolved.userStatus !== 'active') {
      await this.emitAuditAndSecurityEvent({
        userId: resolved.userId,
        companyId: resolved.resolvedCompanyId,
        action: 'AUTH_LOGIN_FAILURE',
        severity: 'warning',
        outcome: 'denied',
        requestId: meta.requestId,
        safeMetadata: { reason: `account_status_${resolved.userStatus}`, ipRef },
      });
      throw new AuthenticationRequiredError('Account is not active. Contact your administrator.');
    }

    const memberships = await this.authRepo.getUserActiveMemberships(resolved.userId);
    if (memberships.length === 0) {
      throw new PermissionDeniedError('No active company membership found for this account.');
    }

    const activeMfa = await this.authRepo.getActiveMfaFactor(resolved.userId);
    const requiresMfa =
      Boolean(activeMfa) ||
      resolved.mfaRequired ||
      (this.config.MFA_REQUIRED_FOR_PRIVILEGED_USERS && hasPrivilegedRole(memberships));

    if (activeMfa) {
      const rawChallenge = generateOpaqueToken(32);
      await this.authRepo.createChallenge({
        userId: resolved.userId,
        challengeType: 'mfa_login',
        tokenHash: digestToken(rawChallenge),
        ttlMinutes: this.config.AUTH_CHALLENGE_TTL_MINUTES,
      });
      return {
        data: {
          nextStep: 'mfa_required',
          challengeToken: rawChallenge,
        },
      };
    }

    return this.completeAuthenticatedSignIn({
      userId: resolved.userId,
      credentialVersion: resolved.credentialVersion,
      preferredCompanyId: resolved.resolvedCompanyId,
      memberships,
      authenticationLevel: 'password',
      requiresMfaSetup: requiresMfa && !activeMfa,
      identifierRef,
      ipRef,
      meta,
    });
  }

  private async completeAuthenticatedSignIn(opts: {
    userId: string;
    credentialVersion: number;
    preferredCompanyId: string | null;
    memberships: UserMembershipRow[];
    authenticationLevel: 'password' | 'mfa';
    requiresMfaSetup: boolean;
    identifierRef: string;
    ipRef: string;
    meta: ClientMetadata;
  }): Promise<{ data: LoginResponseData; issuedSession: IssuedSessionTokens }> {
    const ua = parseUserAgent(opts.meta.userAgent);
    const targetMembership = opts.preferredCompanyId
      ? opts.memberships.find((m) => m.companyId === opts.preferredCompanyId)
      : opts.memberships.length === 1
        ? opts.memberships[0]
        : undefined;

    const needsCompanySelection = !targetMembership && opts.memberships.length > 1;
    const issuedSession = await this.sessionRepo.createSession({
      userId: opts.userId,
      activeCompanyId: targetMembership ? targetMembership.companyId : null,
      authenticationLevel: needsCompanySelection
        ? 'partial_company_select'
        : opts.authenticationLevel,
      credentialVersion: opts.credentialVersion,
      deviceLabel: ua.deviceLabel,
      browserFamily: ua.browserFamily,
      operatingSystem: ua.operatingSystem,
      ipAddress: opts.ipRef,
      idleTimeoutMinutes: this.config.SESSION_IDLE_TIMEOUT_MINUTES,
      absoluteTimeoutHours: this.config.SESSION_ABSOLUTE_TIMEOUT_HOURS,
    });

    await this.authRepo.recordSuccessfulLogin({
      userId: opts.userId,
      companyId: targetMembership ? targetMembership.companyId : null,
      identifierReference: opts.identifierRef,
      ipReference: opts.ipRef,
      requestId: opts.meta.requestId,
    });

    await this.emitAuditAndSecurityEvent({
      userId: opts.userId,
      companyId: targetMembership ? targetMembership.companyId : null,
      action: 'AUTH_LOGIN_SUCCESS',
      severity: 'info',
      outcome: 'success',
      requestId: opts.meta.requestId,
      safeMetadata: {
        authenticationLevel: opts.authenticationLevel,
        deviceLabel: ua.deviceLabel,
        ipRef: opts.ipRef,
      },
    });

    const userSummary = await this.buildUserSummary(opts.userId);

    if (this.emailQueue && !needsCompanySelection) {
      await this.emailQueue
        .enqueueEmail({
          idempotencyKey: `signin-${issuedSession.sessionId}`,
          template: 'new_device_signin',
          toEmail: userSummary.normalizedEmail,
          recipientName: userSummary.displayName,
          ...(targetMembership ? { companyName: targetMembership.companyName } : {}),
          deviceLabel: ua.deviceLabel,
          ipReference: opts.ipRef,
          requestedAt: new Date().toISOString(),
        })
        .catch(() => undefined);
    }

    const nextStep = needsCompanySelection
      ? 'company_selection_required'
      : opts.requiresMfaSetup
        ? 'mfa_setup_required'
        : userSummary.mustChangePassword
          ? 'password_change_required'
          : 'authenticated';

    return {
      issuedSession,
      data: {
        nextStep,
        user: userSummary,
        activeCompany: targetMembership ? toCompanySummary(targetMembership) : null,
        memberships: opts.memberships.map(toCompanySummary),
      },
    };
  }

  async verifyMfaChallenge(
    input: { challengeToken: string; code: string },
    meta: ClientMetadata,
  ): Promise<{ data: LoginResponseData; issuedSession: IssuedSessionTokens }> {
    const challenge = await this.authRepo.findValidChallenge(
      digestToken(input.challengeToken),
      'mfa_login',
    );
    if (!challenge) {
      throw new AuthenticationRequiredError('MFA challenge is invalid or expired');
    }

    if (challenge.attemptCount >= 5) {
      await this.authRepo.consumeChallengeAtomic(challenge.id);
      throw new AuthenticationRequiredError('Too many failed MFA attempts');
    }

    const factor = await this.authRepo.getActiveMfaFactor(challenge.userId);
    const user = await this.authRepo.getUserById(challenge.userId);
    if (!factor || !user) {
      throw new AuthenticationRequiredError('MFA factor is not active');
    }

    const secretBase32 = decryptSecret(factor.encryptedSecret, this.config.MFA_ENCRYPTION_KEY);
    const result = verifyTotpCode({
      secretBase32,
      code: input.code,
      issuer: this.config.MFA_ISSUER,
      accountName: user.normalizedEmail,
      lastAcceptedTimeStep: factor.lastAcceptedTimeStep,
    });

    if (!result.valid || result.matchedTimeStep === null) {
      await this.authRepo.incrementChallengeAttempt(challenge.id);
      await this.emitAuditAndSecurityEvent({
        userId: user.id,
        companyId: null,
        action: 'AUTH_MFA_FAILED',
        severity: 'warning',
        outcome: 'failure',
        requestId: meta.requestId,
        safeMetadata: { ipRef: maskIpAddress(meta.ipAddress) },
      });
      throw new AuthenticationRequiredError('Invalid authenticator verification code');
    }

    const consumed = await this.authRepo.consumeChallengeAtomic(challenge.id);
    if (!consumed) {
      throw new AuthenticationRequiredError('MFA challenge has already been used');
    }

    await this.authRepo.updateMfaAcceptedStep(factor.id, result.matchedTimeStep);
    await this.emitAuditAndSecurityEvent({
      userId: user.id,
      companyId: null,
      action: 'AUTH_MFA_VERIFIED',
      severity: 'info',
      outcome: 'success',
      requestId: meta.requestId,
    });

    const memberships = await this.authRepo.getUserActiveMemberships(user.id);
    const cred = await this.authRepo.getCredentialByUserId(user.id);

    return this.completeAuthenticatedSignIn({
      userId: user.id,
      credentialVersion: cred?.credentialVersion ?? 1,
      preferredCompanyId: null,
      memberships,
      authenticationLevel: 'mfa',
      requiresMfaSetup: false,
      identifierRef: digestToken(user.normalizedEmail).slice(0, 16),
      ipRef: maskIpAddress(meta.ipAddress),
      meta,
    });
  }

  async verifyRecoveryCode(
    input: { challengeToken: string; recoveryCode: string },
    meta: ClientMetadata,
  ): Promise<{ data: LoginResponseData; issuedSession: IssuedSessionTokens }> {
    const challenge = await this.authRepo.findValidChallenge(
      digestToken(input.challengeToken),
      'mfa_login',
    );
    if (!challenge) {
      throw new AuthenticationRequiredError('MFA challenge is invalid or expired');
    }

    const user = await this.authRepo.getUserById(challenge.userId);
    if (!user) {
      throw new AuthenticationRequiredError('User account not found');
    }

    const codeHash = normalizeRecoveryCodeDigest(input.recoveryCode);
    const consumedCode = await this.authRepo.consumeRecoveryCodeAtomic(user.id, codeHash);
    if (!consumedCode) {
      await this.authRepo.incrementChallengeAttempt(challenge.id);
      await this.emitAuditAndSecurityEvent({
        userId: user.id,
        companyId: null,
        action: 'AUTH_MFA_FAILED',
        severity: 'warning',
        outcome: 'failure',
        requestId: meta.requestId,
        safeMetadata: { method: 'recovery_code' },
      });
      throw new AuthenticationRequiredError('Invalid or already used recovery code');
    }

    await this.authRepo.consumeChallengeAtomic(challenge.id);
    await this.emitAuditAndSecurityEvent({
      userId: user.id,
      companyId: null,
      action: 'AUTH_RECOVERY_CODE_USED',
      severity: 'high',
      outcome: 'success',
      requestId: meta.requestId,
    });

    if (this.emailQueue) {
      await this.emailQueue
        .enqueueEmail({
          idempotencyKey: `recovery-${challenge.id}`,
          template: 'recovery_code_used',
          toEmail: user.normalizedEmail,
          recipientName: user.displayName,
          ipReference: maskIpAddress(meta.ipAddress),
          requestedAt: new Date().toISOString(),
        })
        .catch(() => undefined);
    }

    const memberships = await this.authRepo.getUserActiveMemberships(user.id);
    const cred = await this.authRepo.getCredentialByUserId(user.id);

    return this.completeAuthenticatedSignIn({
      userId: user.id,
      credentialVersion: cred?.credentialVersion ?? 1,
      preferredCompanyId: null,
      memberships,
      authenticationLevel: 'mfa',
      requiresMfaSetup: false,
      identifierRef: digestToken(user.normalizedEmail).slice(0, 16),
      ipRef: maskIpAddress(meta.ipAddress),
      meta,
    });
  }

  async selectOrSwitchCompany(
    session: ActiveSessionRecord,
    companyId: string,
    meta: ClientMetadata,
  ): Promise<{ data: AuthMeData; rotatedSession: IssuedSessionTokens }> {
    const memberships = await this.authRepo.getUserActiveMemberships(session.userId);
    const target = memberships.find((m) => m.companyId === companyId);
    if (!target) {
      throw new PermissionDeniedError('User does not have active membership in the target company');
    }

    const activeMfa = await this.authRepo.getActiveMfaFactor(session.userId);
    const nextAuthLevel = activeMfa ? 'mfa' : 'password';

    const rotatedSession = await this.sessionRepo.rotateSession(session.id, {
      activeCompanyId: target.companyId,
      authenticationLevel: nextAuthLevel,
      idleTimeoutMinutes: this.config.SESSION_IDLE_TIMEOUT_MINUTES,
    });

    await this.emitAuditAndSecurityEvent({
      userId: session.userId,
      companyId: target.companyId,
      action: 'AUTH_COMPANY_SWITCHED',
      severity: 'info',
      outcome: 'success',
      requestId: meta.requestId,
      safeMetadata: { targetCompanyCode: target.companyCode },
    });

    const meData = await this.getMe({
      ...session,
      activeCompanyId: target.companyId,
      authenticationLevel: nextAuthLevel,
      csrfTokenHash: rotatedSession.csrfTokenHash,
    });

    return { data: meData, rotatedSession };
  }

  async getMe(session: ActiveSessionRecord): Promise<AuthMeData> {
    const userSummary = await this.buildUserSummary(session.userId);
    const memberships = await this.authRepo.getUserActiveMemberships(session.userId);
    const activeMembership = session.activeCompanyId
      ? memberships.find((m) => m.companyId === session.activeCompanyId)
      : undefined;

    const permissions = new Set<PermissionCode>();
    if (activeMembership) {
      for (const role of activeMembership.roles) {
        for (const perm of role.permissions) {
          permissions.add(perm);
        }
      }
    }

    const activeSessions = await this.sessionRepo.listActiveForUser(session.userId);
    const reauthCutoff = Date.now() - this.config.SESSION_REAUTH_WINDOW_MINUTES * 60_000;

    return {
      authenticated: session.authenticationLevel !== 'partial_company_select',
      authenticationLevel: session.authenticationLevel,
      user: userSummary,
      activeCompany: activeMembership ? toCompanySummary(activeMembership) : null,
      memberships: memberships.map(toCompanySummary),
      permissions: [...permissions],
      activeSessionsCount: activeSessions.length,
      recentlyReauthenticated: session.authenticatedAt.getTime() >= reauthCutoff,
    };
  }

  async reauthenticate(
    session: ActiveSessionRecord,
    password: string,
    meta: ClientMetadata,
  ): Promise<{ rotatedSession: IssuedSessionTokens }> {
    const cred = await this.authRepo.getCredentialByUserId(session.userId);
    if (!cred) throw new AuthenticationRequiredError('Credentials not found');

    const ok = await verifyPassword(cred.passwordHash, password);
    if (!ok) {
      await this.emitAuditAndSecurityEvent({
        userId: session.userId,
        companyId: session.activeCompanyId,
        action: 'AUTH_LOGIN_FAILURE',
        severity: 'warning',
        outcome: 'failure',
        requestId: meta.requestId,
        safeMetadata: { context: 'reauthenticate' },
      });
      throw new AuthenticationRequiredError('Invalid password');
    }

    const rotatedSession = await this.sessionRepo.rotateSession(session.id, {
      authenticatedAt: new Date(),
      idleTimeoutMinutes: this.config.SESSION_IDLE_TIMEOUT_MINUTES,
    });
    return { rotatedSession };
  }

  private assertRecentReauth(session: ActiveSessionRecord): void {
    const cutoff = Date.now() - this.config.SESSION_REAUTH_WINDOW_MINUTES * 60_000;
    if (session.authenticatedAt.getTime() < cutoff) {
      throw new PermissionDeniedError(
        'Recent reauthentication is required before performing this security action',
      );
    }
  }

  async logout(session: ActiveSessionRecord, meta: ClientMetadata): Promise<void> {
    await this.sessionRepo.revokeSession(session.id, session.userId, 'user_logout');
    await this.emitAuditAndSecurityEvent({
      userId: session.userId,
      companyId: session.activeCompanyId,
      action: 'AUTH_LOGOUT',
      severity: 'info',
      outcome: 'success',
      requestId: meta.requestId,
    });
  }

  async logoutAll(session: ActiveSessionRecord, meta: ClientMetadata): Promise<number> {
    const count = await this.sessionRepo.revokeAllForUser(session.userId, 'user_logout_all');
    await this.emitAuditAndSecurityEvent({
      userId: session.userId,
      companyId: session.activeCompanyId,
      action: 'AUTH_LOGOUT_ALL',
      severity: 'info',
      outcome: 'success',
      requestId: meta.requestId,
      safeMetadata: { revokedCount: count },
    });
    return count;
  }

  async changePassword(
    session: ActiveSessionRecord,
    input: { currentPassword: string; newPassword: string },
    meta: ClientMetadata,
  ): Promise<{ rotatedSession: IssuedSessionTokens }> {
    const cred = await this.authRepo.getCredentialByUserId(session.userId);
    if (!cred) throw new AuthenticationRequiredError('Credentials not found');

    const matches = await verifyPassword(cred.passwordHash, input.currentPassword);
    if (!matches) {
      throw new AuthenticationRequiredError('Current password is incorrect');
    }

    const newHash = await hashPassword(input.newPassword, {
      memoryCostKiB: this.config.PASSWORD_HASH_MEMORY_KIB,
      iterations: this.config.PASSWORD_HASH_ITERATIONS,
      parallelism: this.config.PASSWORD_HASH_PARALLELISM,
    });

    await this.authRepo.upsertUserPassword(session.userId, newHash, {
      mustChangePassword: false,
    });
    await this.sessionRepo.revokeOthersForUser(session.userId, session.id, 'password_changed');
    const rotatedSession = await this.sessionRepo.rotateSession(session.id, {
      authenticatedAt: new Date(),
      idleTimeoutMinutes: this.config.SESSION_IDLE_TIMEOUT_MINUTES,
    });

    await this.emitAuditAndSecurityEvent({
      userId: session.userId,
      companyId: session.activeCompanyId,
      action: 'AUTH_PASSWORD_CHANGED',
      severity: 'high',
      outcome: 'success',
      requestId: meta.requestId,
    });

    const user = await this.authRepo.getUserById(session.userId);
    if (user && this.emailQueue) {
      await this.emailQueue
        .enqueueEmail({
          idempotencyKey: `pwd-changed-${session.userId}-${Date.now()}`,
          template: 'password_changed',
          toEmail: user.normalizedEmail,
          recipientName: user.displayName,
          requestedAt: new Date().toISOString(),
        })
        .catch(() => undefined);
    }

    return { rotatedSession };
  }

  async forgotPassword(identifier: string, meta: ClientMetadata): Promise<void> {
    const resolved = await this.authRepo.resolveLoginIdentity(undefined, identifier);

    await this.emitAuditAndSecurityEvent({
      userId: resolved?.userId ?? null,
      companyId: null,
      action: 'AUTH_PASSWORD_RESET_REQUESTED',
      severity: 'info',
      outcome: 'success',
      requestId: meta.requestId,
      safeMetadata: { ipRef: maskIpAddress(meta.ipAddress) },
    });

    if (resolved?.userStatus !== 'active') {
      return;
    }

    const rawToken = generateOpaqueToken(32);
    await this.authRepo.createPasswordResetToken({
      userId: resolved.userId,
      tokenHash: digestToken(rawToken),
      ttlMinutes: this.config.PASSWORD_RESET_TTL_MINUTES,
    });

    if (this.emailQueue) {
      const actionUrl = `${this.config.APP_BASE_URL.replace(/\/+$/, '')}/reset-password?token=${encodeURIComponent(rawToken)}`;
      await this.emailQueue
        .enqueueEmail({
          idempotencyKey: `pwd-reset-${resolved.userId}-${digestToken(rawToken).slice(0, 12)}`,
          template: 'password_reset_request',
          toEmail: resolved.normalizedEmail,
          recipientName: resolved.displayName,
          actionUrl,
          expiresMinutes: this.config.PASSWORD_RESET_TTL_MINUTES,
          requestedAt: new Date().toISOString(),
        })
        .catch(() => undefined);
    }
  }

  async resetPassword(
    input: { token: string; newPassword: string },
    meta: ClientMetadata,
  ): Promise<void> {
    const userId = await this.authRepo.consumePasswordResetTokenAtomic(digestToken(input.token));
    if (!userId) {
      throw new InvalidRequestError('Password reset link is invalid, expired, or already used');
    }

    const newHash = await hashPassword(input.newPassword, {
      memoryCostKiB: this.config.PASSWORD_HASH_MEMORY_KIB,
      iterations: this.config.PASSWORD_HASH_ITERATIONS,
      parallelism: this.config.PASSWORD_HASH_PARALLELISM,
    });

    await this.authRepo.upsertUserPassword(userId, newHash, { mustChangePassword: false });
    await this.sessionRepo.revokeAllForUser(userId, 'password_reset');
    await this.authRepo.invalidateChallengesForUser(userId);

    await this.emitAuditAndSecurityEvent({
      userId,
      companyId: null,
      action: 'AUTH_PASSWORD_RESET_COMPLETED',
      severity: 'high',
      outcome: 'success',
      requestId: meta.requestId,
    });

    const user = await this.authRepo.getUserById(userId);
    if (user && this.emailQueue) {
      await this.emailQueue
        .enqueueEmail({
          idempotencyKey: `pwd-reset-done-${userId}-${Date.now()}`,
          template: 'password_changed',
          toEmail: user.normalizedEmail,
          recipientName: user.displayName,
          requestedAt: new Date().toISOString(),
        })
        .catch(() => undefined);
    }
  }

  async verifyInvitation(token: string): Promise<InvitationVerifyData> {
    const inv = await this.authRepo.verifyInvitationToken(digestToken(token));
    if (!inv || inv.acceptedAt || inv.revokedAt || inv.expiresAt <= new Date()) {
      throw new InvalidRequestError('Invitation link is invalid, expired, or already used');
    }

    const cred = await this.authRepo.getCredentialByUserId(inv.userId);
    return {
      valid: true,
      companyCode: inv.companyCode,
      companyName: inv.companyName,
      normalizedEmail: inv.normalizedEmail,
      displayName: inv.displayName,
      userStatus: inv.userStatus,
      requiresPasswordCreation: !cred,
      mfaRequired: inv.mfaRequired,
    };
  }

  async acceptInvitation(
    input: { token: string; newPassword?: string | undefined },
    currentSession: ActiveSessionRecord | undefined,
    meta: ClientMetadata,
  ): Promise<{ activated: boolean; companyCode: string }> {
    const tokenHash = digestToken(input.token);
    const inv = await this.authRepo.verifyInvitationToken(tokenHash);
    if (!inv || inv.acceptedAt || inv.revokedAt || inv.expiresAt <= new Date()) {
      throw new InvalidRequestError('Invitation link is invalid, expired, or already used');
    }

    const existingCred = await this.authRepo.getCredentialByUserId(inv.userId);
    if (existingCred) {
      if (currentSession?.userId !== inv.userId) {
        throw new AuthenticationRequiredError(
          'Existing users must sign in before accepting an additional company invitation',
        );
      }
    } else {
      if (!input.newPassword) {
        throw new ValidationError('Password is required to activate a new account', [
          { field: 'newPassword', message: 'Password is required' },
        ]);
      }
      const passwordHash = await hashPassword(input.newPassword, {
        memoryCostKiB: this.config.PASSWORD_HASH_MEMORY_KIB,
        iterations: this.config.PASSWORD_HASH_ITERATIONS,
        parallelism: this.config.PASSWORD_HASH_PARALLELISM,
      });
      await this.authRepo.upsertUserPassword(inv.userId, passwordHash, {
        mustChangePassword: false,
      });
    }

    const accepted = await this.authRepo.acceptInvitationAtomic(tokenHash, inv.userId);
    if (!accepted) {
      throw new InvalidRequestError('Invitation could not be accepted');
    }

    await this.emitAuditAndSecurityEvent({
      userId: inv.userId,
      companyId: inv.companyId,
      action: 'AUTH_ACCOUNT_ACTIVATED',
      severity: 'info',
      outcome: 'success',
      requestId: meta.requestId,
      safeMetadata: { companyCode: inv.companyCode },
    });

    if (this.emailQueue) {
      await this.emailQueue
        .enqueueEmail({
          idempotencyKey: `acct-activated-${inv.invitationId}`,
          template: 'account_activated',
          toEmail: inv.normalizedEmail,
          recipientName: inv.displayName,
          companyName: inv.companyName,
          actionUrl: `${this.config.APP_BASE_URL.replace(/\/+$/, '')}/login`,
          requestedAt: new Date().toISOString(),
        })
        .catch(() => undefined);
    }

    return { activated: true, companyCode: inv.companyCode };
  }

  async setupMfa(session: ActiveSessionRecord): Promise<MfaSetupData> {
    this.assertRecentReauth(session);
    const user = await this.authRepo.getUserById(session.userId);
    if (!user) throw new AuthenticationRequiredError('User not found');

    const enrollment = await createTotpEnrollment({
      issuer: this.config.MFA_ISSUER,
      accountName: user.normalizedEmail,
    });

    const encryptedSecret = encryptSecret(
      enrollment.secretBase32,
      this.config.MFA_ENCRYPTION_KEY,
      this.config.MFA_ENCRYPTION_KEY_VERSION,
    );

    await this.authRepo.createPendingMfaFactor({
      userId: user.id,
      encryptedSecret,
      keyVersion: this.config.MFA_ENCRYPTION_KEY_VERSION,
    });

    return {
      otpauthUri: enrollment.otpauthUri,
      qrCodeDataUrl: enrollment.qrCodeDataUrl,
      manualEntryKey: enrollment.secretBase32,
      issuer: this.config.MFA_ISSUER,
      accountName: user.normalizedEmail,
    };
  }

  async confirmMfa(
    session: ActiveSessionRecord,
    code: string,
    meta: ClientMetadata,
  ): Promise<{ data: MfaRecoveryCodesData; rotatedSession: IssuedSessionTokens }> {
    const pending = await this.authRepo.getPendingMfaFactor(session.userId);
    const user = await this.authRepo.getUserById(session.userId);
    if (!pending?.encryptedSecret || !user) {
      throw new InvalidRequestError('No pending MFA enrollment found');
    }

    const secretBase32 = decryptSecret(pending.encryptedSecret, this.config.MFA_ENCRYPTION_KEY);
    const result = verifyTotpCode({
      secretBase32,
      code,
      issuer: this.config.MFA_ISSUER,
      accountName: user.normalizedEmail,
      lastAcceptedTimeStep: null,
    });

    if (!result.valid || result.matchedTimeStep === null) {
      throw new ValidationError('Invalid authenticator verification code', [
        { field: 'code', message: 'Code did not match' },
      ]);
    }

    const { plaintextCodes, codeHashes } = generateRecoveryCodes(10);
    await this.authRepo.activateMfaFactor({
      factorId: pending.id,
      userId: user.id,
      acceptedTimeStep: result.matchedTimeStep,
      recoveryCodeHashes: codeHashes,
    });

    const rotatedSession = await this.sessionRepo.rotateSession(session.id, {
      authenticationLevel: 'mfa',
      idleTimeoutMinutes: this.config.SESSION_IDLE_TIMEOUT_MINUTES,
    });

    await this.emitAuditAndSecurityEvent({
      userId: user.id,
      companyId: session.activeCompanyId,
      action: 'AUTH_MFA_ENROLLED',
      severity: 'high',
      outcome: 'success',
      requestId: meta.requestId,
    });

    if (this.emailQueue) {
      await this.emailQueue
        .enqueueEmail({
          idempotencyKey: `mfa-enabled-${pending.id}`,
          template: 'mfa_enabled',
          toEmail: user.normalizedEmail,
          recipientName: user.displayName,
          requestedAt: new Date().toISOString(),
        })
        .catch(() => undefined);
    }

    return {
      rotatedSession,
      data: {
        recoveryCodes: plaintextCodes,
        remainingCount: plaintextCodes.length,
      },
    };
  }

  async regenerateRecoveryCodes(
    session: ActiveSessionRecord,
    meta: ClientMetadata,
  ): Promise<MfaRecoveryCodesData> {
    this.assertRecentReauth(session);
    const activeFactor = await this.authRepo.getActiveMfaFactor(session.userId);
    if (!activeFactor) {
      throw new InvalidRequestError('MFA is not currently enabled');
    }

    const { plaintextCodes, codeHashes } = generateRecoveryCodes(10);
    await this.authRepo.replaceRecoveryCodes(session.userId, codeHashes);

    await this.emitAuditAndSecurityEvent({
      userId: session.userId,
      companyId: session.activeCompanyId,
      action: 'AUTH_MFA_ENROLLED',
      severity: 'high',
      outcome: 'success',
      requestId: meta.requestId,
      safeMetadata: { action: 'recovery_codes_regenerated' },
    });

    return {
      recoveryCodes: plaintextCodes,
      remainingCount: plaintextCodes.length,
    };
  }

  async disableMfa(session: ActiveSessionRecord, meta: ClientMetadata): Promise<void> {
    this.assertRecentReauth(session);
    const user = await this.authRepo.getUserById(session.userId);
    const memberships = await this.authRepo.getUserActiveMemberships(session.userId);
    if (
      user?.mfaRequired ||
      (this.config.MFA_REQUIRED_FOR_PRIVILEGED_USERS && hasPrivilegedRole(memberships))
    ) {
      throw new PermissionDeniedError(
        'MFA cannot be disabled for privileged or policy-required accounts',
      );
    }

    await this.authRepo.disableMfaForUser(session.userId);
    await this.emitAuditAndSecurityEvent({
      userId: session.userId,
      companyId: session.activeCompanyId,
      action: 'AUTH_MFA_DISABLED',
      severity: 'high',
      outcome: 'success',
      requestId: meta.requestId,
    });

    if (user && this.emailQueue) {
      await this.emailQueue
        .enqueueEmail({
          idempotencyKey: `mfa-disabled-${user.id}-${Date.now()}`,
          template: 'mfa_disabled',
          toEmail: user.normalizedEmail,
          recipientName: user.displayName,
          requestedAt: new Date().toISOString(),
        })
        .catch(() => undefined);
    }
  }

  async listSessions(session: ActiveSessionRecord): Promise<AuthSessionItem[]> {
    const rows = await this.sessionRepo.listActiveForUser(session.userId);
    return rows.map((r) => ({
      id: r.id,
      deviceLabel: r.deviceLabel,
      browserFamily: r.browserFamily,
      operatingSystem: r.operatingSystem,
      ipAddress: r.ipAddress,
      authenticationLevel: r.authenticationLevel as AuthSessionItem['authenticationLevel'],
      activeCompanyId: r.activeCompanyId,
      createdAt: r.createdAt.toISOString(),
      authenticatedAt: r.authenticatedAt.toISOString(),
      lastActivityAt: r.lastActivityAt.toISOString(),
      isCurrent: r.id === session.id,
    }));
  }

  async revokeSession(
    session: ActiveSessionRecord,
    targetSessionId: string,
    meta: ClientMetadata,
  ): Promise<void> {
    const revoked = await this.sessionRepo.revokeSession(
      targetSessionId,
      session.userId,
      'revoked_by_user',
    );
    if (!revoked) {
      throw new ResourceNotFoundError('Active session not found');
    }
    await this.emitAuditAndSecurityEvent({
      userId: session.userId,
      companyId: session.activeCompanyId,
      action: 'AUTH_SESSION_REVOKED',
      severity: 'info',
      outcome: 'success',
      requestId: meta.requestId,
      safeMetadata: { targetSessionId },
    });
  }

  async revokeOtherSessions(session: ActiveSessionRecord, meta: ClientMetadata): Promise<number> {
    this.assertRecentReauth(session);
    const count = await this.sessionRepo.revokeOthersForUser(
      session.userId,
      session.id,
      'revoked_other_devices',
    );
    await this.emitAuditAndSecurityEvent({
      userId: session.userId,
      companyId: session.activeCompanyId,
      action: 'AUTH_SESSION_REVOKED',
      severity: 'info',
      outcome: 'success',
      requestId: meta.requestId,
      safeMetadata: { revokedOthersCount: count },
    });
    return count;
  }

  async listLoginHistory(userId: string): Promise<LoginHistoryItem[]> {
    const rows = await this.authRepo.listLoginHistory(userId);
    return rows.map((r) => ({
      id: r.id,
      companyId: r.companyId,
      identifierReference: r.identifierReference,
      ipReference: r.ipReference,
      outcome: r.outcome as LoginHistoryItem['outcome'],
      failureCategory: r.failureCategory,
      attemptedAt: r.attemptedAt.toISOString(),
    }));
  }

  async listSecurityEvents(userId: string): Promise<SecurityEventItem[]> {
    const rows = await this.authRepo.listSecurityEvents(userId);
    return rows.map((r) => ({
      id: r.id,
      companyId: r.companyId,
      eventType: r.eventType,
      severity: r.severity as SecurityEventItem['severity'],
      requestId: r.requestId,
      safeMetadata: (r.safeMetadata ?? {}) as Record<string, unknown>,
      createdAt: r.createdAt.toISOString(),
    }));
  }
}

export { crypto };
