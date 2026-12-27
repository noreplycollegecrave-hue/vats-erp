import {
  and,
  createDatabaseClient,
  desc,
  eq,
  gt,
  isNull,
  schema,
  sql,
  withTransaction,
} from '@vats/database';

import type { PermissionCode } from '@vats/contracts';
import type { Pool } from 'pg';

export interface ResolvedLoginIdentity {
  userId: string;
  normalizedEmail: string;
  displayName: string;
  userStatus: string;
  lockedUntil: Date | null;
  failedLoginAttempts: number;
  mfaRequired: boolean;
  passwordHash: string | null;
  mustChangePassword: boolean;
  credentialVersion: number;
  resolvedCompanyId: string | null;
}

export interface UserMembershipRow {
  membershipId: string;
  companyId: string;
  companyCode: string;
  companyName: string;
  membershipStatus: string;
  employeeCode: string | null;
  roles: {
    roleId: string;
    roleCode: string;
    roleName: string;
    plantId: string | null;
    validFrom: string;
    validUntil: string | null;
    permissions: PermissionCode[];
  }[];
}

export interface VerifiedInvitationRow {
  invitationId: string;
  userId: string;
  companyId: string;
  membershipId: string;
  companyCode: string;
  companyName: string;
  normalizedEmail: string;
  displayName: string;
  userStatus: string;
  mfaRequired: boolean;
  expiresAt: Date;
  acceptedAt: Date | null;
  revokedAt: Date | null;
}

export class AuthRepository {
  constructor(private readonly pool: Pool) {}

  async resolveLoginIdentity(
    companyCode: string | undefined,
    identifier: string,
  ): Promise<ResolvedLoginIdentity | null> {
    const res = await this.pool.query<{
      user_id: string;
      normalized_email: string;
      display_name: string;
      user_status: string;
      locked_until: Date | null;
      failed_login_attempts: number;
      mfa_required: boolean;
      password_hash: string | null;
      must_change_password: boolean;
      credential_version: number;
      resolved_company_id: string | null;
    }>('SELECT * FROM identity.resolve_login_identity($1, $2)', [companyCode ?? null, identifier]);

    const row = res.rows[0];
    if (!row) return null;

    return {
      userId: row.user_id,
      normalizedEmail: row.normalized_email,
      displayName: row.display_name,
      userStatus: row.user_status,
      lockedUntil: row.locked_until,
      failedLoginAttempts: row.failed_login_attempts,
      mfaRequired: row.mfa_required,
      passwordHash: row.password_hash,
      mustChangePassword: row.must_change_password,
      credentialVersion: row.credential_version,
      resolvedCompanyId: row.resolved_company_id,
    };
  }

  async getUserActiveMemberships(userId: string): Promise<UserMembershipRow[]> {
    const res = await this.pool.query<{
      membership_id: string;
      company_id: string;
      company_code: string;
      company_name: string;
      membership_status: string;
      employee_code: string | null;
      roles: UserMembershipRow['roles'];
    }>('SELECT * FROM identity.get_user_active_memberships($1)', [userId]);

    return res.rows.map((r) => ({
      membershipId: r.membership_id,
      companyId: r.company_id,
      companyCode: r.company_code,
      companyName: r.company_name,
      membershipStatus: r.membership_status,
      employeeCode: r.employee_code,
      roles: r.roles,
    }));
  }

  async getUserById(userId: string) {
    const db = createDatabaseClient(this.pool);
    const [row] = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
    return row ?? null;
  }

  async getCredentialByUserId(userId: string) {
    const db = createDatabaseClient(this.pool);
    const [row] = await db
      .select()
      .from(schema.userCredentials)
      .where(eq(schema.userCredentials.userId, userId))
      .limit(1);
    return row ?? null;
  }

  async upsertUserPassword(
    userId: string,
    passwordHash: string,
    options?: { mustChangePassword?: boolean },
  ): Promise<number> {
    const now = new Date();
    return withTransaction(this.pool, {}, async (tx) => {
      const [existing] = await tx
        .select()
        .from(schema.userCredentials)
        .where(eq(schema.userCredentials.userId, userId))
        .limit(1);

      let nextVersion = 1;
      if (existing) {
        nextVersion = existing.credentialVersion + 1;
        await tx
          .update(schema.userCredentials)
          .set({
            passwordHash,
            passwordChangedAt: now,
            mustChangePassword: options?.mustChangePassword ?? false,
            credentialVersion: nextVersion,
            updatedAt: now,
          })
          .where(eq(schema.userCredentials.userId, userId));
      } else {
        await tx.insert(schema.userCredentials).values({
          userId,
          passwordHash,
          passwordChangedAt: now,
          mustChangePassword: options?.mustChangePassword ?? false,
          credentialVersion: 1,
        });
      }

      await tx
        .update(schema.users)
        .set({ credentialsUpdatedAt: now, updatedAt: now })
        .where(eq(schema.users.id, userId));

      return nextVersion;
    });
  }

  async recordFailedLoginAttempt(options: {
    userId: string | null;
    companyId: string | null;
    identifierReference: string;
    ipReference: string;
    failureCategory: string;
    requestId: string;
    maxAttempts: number;
    lockDurationMinutes: number;
  }): Promise<{ lockedNow: boolean; lockedUntil: Date | null }> {
    const now = new Date();
    let lockedNow = false;
    let lockedUntil: Date | null = null;

    await withTransaction(this.pool, {}, async (tx) => {
      let outcome: 'failure' | 'restricted' = 'failure';

      if (options.userId) {
        const [updated] = await tx
          .update(schema.users)
          .set({
            failedLoginAttempts: sql`${schema.users.failedLoginAttempts} + 1`,
            updatedAt: now,
          })
          .where(eq(schema.users.id, options.userId))
          .returning({ failedLoginAttempts: schema.users.failedLoginAttempts });

        if (updated && updated.failedLoginAttempts >= options.maxAttempts) {
          lockedUntil = new Date(now.getTime() + options.lockDurationMinutes * 60_000);
          await tx
            .update(schema.users)
            .set({ lockedUntil, updatedAt: now })
            .where(eq(schema.users.id, options.userId));
          lockedNow = true;
          outcome = 'restricted';
        }
      }

      await tx.insert(schema.loginAttempts).values({
        userId: options.userId,
        companyId: options.companyId,
        identifierReference: options.identifierReference,
        ipReference: options.ipReference,
        outcome,
        failureCategory: options.failureCategory,
        requestId: options.requestId,
      });
    });

    return { lockedNow, lockedUntil };
  }

  async recordSuccessfulLogin(options: {
    userId: string;
    companyId: string | null;
    identifierReference: string;
    ipReference: string;
    requestId: string;
  }): Promise<void> {
    const now = new Date();
    await withTransaction(this.pool, {}, async (tx) => {
      await tx
        .update(schema.users)
        .set({
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: now,
          updatedAt: now,
        })
        .where(eq(schema.users.id, options.userId));

      await tx.insert(schema.loginAttempts).values({
        userId: options.userId,
        companyId: options.companyId,
        identifierReference: options.identifierReference,
        ipReference: options.ipReference,
        outcome: 'success',
        failureCategory: null,
        requestId: options.requestId,
      });
    });
  }

  async recordSecurityEvent(options: {
    userId: string | null;
    companyId: string | null;
    eventType: string;
    severity: 'info' | 'warning' | 'high';
    requestId: string;
    safeMetadata?: Record<string, unknown>;
  }): Promise<void> {
    const db = createDatabaseClient(this.pool);
    await db.insert(schema.securityEvents).values({
      userId: options.userId,
      companyId: options.companyId,
      eventType: options.eventType,
      severity: options.severity,
      requestId: options.requestId,
      safeMetadata: options.safeMetadata ?? {},
    });
  }

  async createChallenge(options: {
    userId: string;
    challengeType: 'mfa_login' | 'mfa_setup' | 'reauth' | 'company_select';
    tokenHash: string;
    ttlMinutes: number;
  }): Promise<string> {
    const expiresAt = new Date(Date.now() + options.ttlMinutes * 60_000);
    const db = createDatabaseClient(this.pool);
    const [row] = await db
      .insert(schema.authenticationChallenges)
      .values({
        userId: options.userId,
        challengeType: options.challengeType,
        challengeTokenHash: options.tokenHash,
        expiresAt,
      })
      .returning({ id: schema.authenticationChallenges.id });
    if (!row) throw new Error('Failed to create authentication challenge');
    return row.id;
  }

  async findValidChallenge(
    tokenHash: string,
    challengeType: 'mfa_login' | 'mfa_setup' | 'reauth' | 'company_select',
  ) {
    const db = createDatabaseClient(this.pool);
    const [row] = await db
      .select()
      .from(schema.authenticationChallenges)
      .where(
        and(
          eq(schema.authenticationChallenges.challengeTokenHash, tokenHash),
          eq(schema.authenticationChallenges.challengeType, challengeType),
          isNull(schema.authenticationChallenges.consumedAt),
          gt(schema.authenticationChallenges.expiresAt, new Date()),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async incrementChallengeAttempt(challengeId: string): Promise<number> {
    const db = createDatabaseClient(this.pool);
    const [updated] = await db
      .update(schema.authenticationChallenges)
      .set({ attemptCount: sql`${schema.authenticationChallenges.attemptCount} + 1` })
      .where(eq(schema.authenticationChallenges.id, challengeId))
      .returning({ attemptCount: schema.authenticationChallenges.attemptCount });
    return updated?.attemptCount ?? 1;
  }

  async consumeChallengeAtomic(challengeId: string): Promise<boolean> {
    const db = createDatabaseClient(this.pool);
    const rows = await db
      .update(schema.authenticationChallenges)
      .set({ consumedAt: new Date() })
      .where(
        and(
          eq(schema.authenticationChallenges.id, challengeId),
          isNull(schema.authenticationChallenges.consumedAt),
          gt(schema.authenticationChallenges.expiresAt, new Date()),
        ),
      )
      .returning({ id: schema.authenticationChallenges.id });
    return rows.length > 0;
  }

  async invalidateChallengesForUser(userId: string): Promise<void> {
    const db = createDatabaseClient(this.pool);
    await db
      .update(schema.authenticationChallenges)
      .set({ consumedAt: new Date() })
      .where(
        and(
          eq(schema.authenticationChallenges.userId, userId),
          isNull(schema.authenticationChallenges.consumedAt),
        ),
      );
  }

  async getActiveMfaFactor(userId: string) {
    const db = createDatabaseClient(this.pool);
    const [row] = await db
      .select()
      .from(schema.mfaFactors)
      .where(and(eq(schema.mfaFactors.userId, userId), eq(schema.mfaFactors.status, 'active')))
      .limit(1);
    return row ?? null;
  }

  async getPendingMfaFactor(userId: string) {
    const db = createDatabaseClient(this.pool);
    const [row] = await db
      .select()
      .from(schema.mfaFactors)
      .where(and(eq(schema.mfaFactors.userId, userId), eq(schema.mfaFactors.status, 'pending')))
      .orderBy(desc(schema.mfaFactors.createdAt))
      .limit(1);
    return row ?? null;
  }

  async createPendingMfaFactor(options: {
    userId: string;
    encryptedSecret: string;
    keyVersion: number;
  }): Promise<string> {
    return withTransaction(this.pool, {}, async (tx) => {
      await tx
        .update(schema.mfaFactors)
        .set({ status: 'disabled', updatedAt: new Date() })
        .where(
          and(
            eq(schema.mfaFactors.userId, options.userId),
            eq(schema.mfaFactors.status, 'pending'),
          ),
        );

      const [row] = await tx
        .insert(schema.mfaFactors)
        .values({
          userId: options.userId,
          factorType: 'totp',
          encryptedSecret: options.encryptedSecret,
          encryptionKeyVersion: options.keyVersion,
          status: 'pending',
        })
        .returning({ id: schema.mfaFactors.id });

      if (!row) throw new Error('Failed to create pending MFA factor');
      return row.id;
    });
  }

  async activateMfaFactor(options: {
    factorId: string;
    userId: string;
    acceptedTimeStep: number;
    recoveryCodeHashes: string[];
  }): Promise<void> {
    const now = new Date();
    await withTransaction(this.pool, {}, async (tx) => {
      await tx
        .update(schema.mfaFactors)
        .set({ status: 'disabled', updatedAt: now })
        .where(
          and(eq(schema.mfaFactors.userId, options.userId), eq(schema.mfaFactors.status, 'active')),
        );

      await tx
        .update(schema.mfaFactors)
        .set({
          status: 'active',
          verifiedAt: now,
          lastUsedAt: now,
          lastAcceptedTimeStep: options.acceptedTimeStep,
          updatedAt: now,
        })
        .where(eq(schema.mfaFactors.id, options.factorId));

      await tx
        .delete(schema.mfaRecoveryCodes)
        .where(eq(schema.mfaRecoveryCodes.userId, options.userId));

      if (options.recoveryCodeHashes.length > 0) {
        await tx.insert(schema.mfaRecoveryCodes).values(
          options.recoveryCodeHashes.map((codeHash) => ({
            userId: options.userId,
            codeHash,
          })),
        );
      }
    });
  }

  async updateMfaAcceptedStep(factorId: string, timeStep: number): Promise<void> {
    const now = new Date();
    const db = createDatabaseClient(this.pool);
    await db
      .update(schema.mfaFactors)
      .set({
        lastAcceptedTimeStep: timeStep,
        lastUsedAt: now,
        updatedAt: now,
      })
      .where(eq(schema.mfaFactors.id, factorId));
  }

  async disableMfaForUser(userId: string): Promise<void> {
    const now = new Date();
    await withTransaction(this.pool, {}, async (tx) => {
      await tx
        .update(schema.mfaFactors)
        .set({ status: 'disabled', updatedAt: now })
        .where(eq(schema.mfaFactors.userId, userId));

      await tx.delete(schema.mfaRecoveryCodes).where(eq(schema.mfaRecoveryCodes.userId, userId));
    });
  }

  async countRemainingRecoveryCodes(userId: string): Promise<number> {
    const db = createDatabaseClient(this.pool);
    const rows = await db
      .select({ id: schema.mfaRecoveryCodes.id })
      .from(schema.mfaRecoveryCodes)
      .where(
        and(eq(schema.mfaRecoveryCodes.userId, userId), isNull(schema.mfaRecoveryCodes.consumedAt)),
      );
    return rows.length;
  }

  async consumeRecoveryCodeAtomic(userId: string, codeHash: string): Promise<boolean> {
    const db = createDatabaseClient(this.pool);
    const rows = await db
      .update(schema.mfaRecoveryCodes)
      .set({ consumedAt: new Date() })
      .where(
        and(
          eq(schema.mfaRecoveryCodes.userId, userId),
          eq(schema.mfaRecoveryCodes.codeHash, codeHash),
          isNull(schema.mfaRecoveryCodes.consumedAt),
        ),
      )
      .returning({ id: schema.mfaRecoveryCodes.id });
    return rows.length > 0;
  }

  async replaceRecoveryCodes(userId: string, codeHashes: string[]): Promise<void> {
    await withTransaction(this.pool, {}, async (tx) => {
      await tx.delete(schema.mfaRecoveryCodes).where(eq(schema.mfaRecoveryCodes.userId, userId));
      await tx.insert(schema.mfaRecoveryCodes).values(
        codeHashes.map((codeHash) => ({
          userId,
          codeHash,
        })),
      );
    });
  }

  async createPasswordResetToken(options: {
    userId: string;
    tokenHash: string;
    ttlMinutes: number;
  }): Promise<void> {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + options.ttlMinutes * 60_000);
    await withTransaction(this.pool, {}, async (tx) => {
      await tx
        .update(schema.passwordResetTokens)
        .set({ revokedAt: now })
        .where(
          and(
            eq(schema.passwordResetTokens.userId, options.userId),
            isNull(schema.passwordResetTokens.consumedAt),
            isNull(schema.passwordResetTokens.revokedAt),
          ),
        );

      await tx.insert(schema.passwordResetTokens).values({
        userId: options.userId,
        tokenHash: options.tokenHash,
        expiresAt,
      });
    });
  }

  async consumePasswordResetTokenAtomic(tokenHash: string): Promise<string | null> {
    const now = new Date();
    const db = createDatabaseClient(this.pool);
    const [row] = await db
      .update(schema.passwordResetTokens)
      .set({ consumedAt: now })
      .where(
        and(
          eq(schema.passwordResetTokens.tokenHash, tokenHash),
          isNull(schema.passwordResetTokens.consumedAt),
          isNull(schema.passwordResetTokens.revokedAt),
          gt(schema.passwordResetTokens.expiresAt, now),
        ),
      )
      .returning({ userId: schema.passwordResetTokens.userId });
    return row?.userId ?? null;
  }

  async verifyInvitationToken(tokenHash: string): Promise<VerifiedInvitationRow | null> {
    const res = await this.pool.query<{
      invitation_id: string;
      user_id: string;
      company_id: string;
      membership_id: string;
      company_code: string;
      company_name: string;
      normalized_email: string;
      display_name: string;
      user_status: string;
      mfa_required: boolean;
      expires_at: Date;
      accepted_at: Date | null;
      revoked_at: Date | null;
    }>('SELECT * FROM identity.verify_invitation_token($1)', [tokenHash]);

    const row = res.rows[0];
    if (!row) return null;

    return {
      invitationId: row.invitation_id,
      userId: row.user_id,
      companyId: row.company_id,
      membershipId: row.membership_id,
      companyCode: row.company_code,
      companyName: row.company_name,
      normalizedEmail: row.normalized_email,
      displayName: row.display_name,
      userStatus: row.user_status,
      mfaRequired: row.mfa_required,
      expiresAt: row.expires_at,
      acceptedAt: row.accepted_at,
      revokedAt: row.revoked_at,
    };
  }

  async acceptInvitationAtomic(tokenHash: string, userId: string): Promise<boolean> {
    const res = await this.pool.query<{ accept_invitation_atomic: boolean }>(
      'SELECT identity.accept_invitation_atomic($1, $2)',
      [tokenHash, userId],
    );
    return res.rows[0]?.accept_invitation_atomic ?? false;
  }

  async listLoginHistory(userId: string, limit = 25) {
    const db = createDatabaseClient(this.pool);
    return db
      .select()
      .from(schema.loginAttempts)
      .where(eq(schema.loginAttempts.userId, userId))
      .orderBy(desc(schema.loginAttempts.attemptedAt))
      .limit(limit);
  }

  async listSecurityEvents(userId: string, limit = 30) {
    const db = createDatabaseClient(this.pool);
    return db
      .select()
      .from(schema.securityEvents)
      .where(eq(schema.securityEvents.userId, userId))
      .orderBy(desc(schema.securityEvents.createdAt))
      .limit(limit);
  }
}
