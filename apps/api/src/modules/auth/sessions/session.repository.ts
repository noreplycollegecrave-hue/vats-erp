import {
  and,
  createDatabaseClient,
  desc,
  eq,
  isNull,
  lt,
  ne,
  schema,
  withTransaction,
} from '@vats/database';

import { digestToken, generateOpaqueToken } from '../crypto/token-crypto.js';

import type { AuthenticationLevel } from '@vats/contracts';
import type { Pool } from 'pg';

export interface CreateSessionInput {
  userId: string;
  activeCompanyId: string | null;
  authenticationLevel: AuthenticationLevel;
  credentialVersion: number;
  deviceLabel: string;
  browserFamily: string;
  operatingSystem: string;
  ipAddress: string;
  idleTimeoutMinutes: number;
  absoluteTimeoutHours: number;
}

export interface IssuedSessionTokens {
  sessionId: string;
  rawSessionToken: string;
  rawCsrfToken: string;
  csrfTokenHash: string;
  idleExpiresAt: Date;
  absoluteExpiresAt: Date;
}

export function getSessionCookieName(baseName: string, isProduction: boolean): string {
  return isProduction && !baseName.startsWith('__Host-') ? `__Host-${baseName}` : baseName;
}

export function createSessionCookieOptions(isProduction: boolean, expiresAt: Date) {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax' as const,
    path: '/',
    expires: expiresAt,
  };
}

export class SessionRepository {
  constructor(private readonly pool: Pool) {}

  async createSession(input: CreateSessionInput): Promise<IssuedSessionTokens> {
    const rawSessionToken = generateOpaqueToken(32);
    const rawCsrfToken = generateOpaqueToken(24);
    const sessionTokenHash = digestToken(rawSessionToken);
    const csrfTokenHash = digestToken(rawCsrfToken);

    const now = new Date();
    const idleExpiresAt = new Date(now.getTime() + input.idleTimeoutMinutes * 60_000);
    const absoluteExpiresAt = new Date(now.getTime() + input.absoluteTimeoutHours * 3_600_000);

    const row = await withTransaction(this.pool, {}, async (tx) => {
      const [inserted] = await tx
        .insert(schema.sessions)
        .values({
          userId: input.userId,
          activeCompanyId: input.activeCompanyId,
          sessionTokenHash,
          csrfTokenHash,
          authenticationLevel: input.authenticationLevel,
          credentialVersion: input.credentialVersion,
          deviceLabel: input.deviceLabel,
          browserFamily: input.browserFamily,
          operatingSystem: input.operatingSystem,
          ipAddress: input.ipAddress,
          authenticatedAt: now,
          lastActivityAt: now,
          idleExpiresAt,
          absoluteExpiresAt,
        })
        .returning({ id: schema.sessions.id });

      if (!inserted) {
        throw new Error('Failed to create session');
      }
      return inserted;
    });

    return {
      sessionId: row.id,
      rawSessionToken,
      rawCsrfToken,
      csrfTokenHash,
      idleExpiresAt,
      absoluteExpiresAt,
    };
  }

  async findByRawToken(rawToken: string) {
    const tokenHash = digestToken(rawToken);
    const db = createDatabaseClient(this.pool);
    const [row] = await db
      .select()
      .from(schema.sessions)
      .where(eq(schema.sessions.sessionTokenHash, tokenHash))
      .limit(1);
    return row ?? null;
  }

  async touchActivity(sessionId: string, idleTimeoutMinutes: number): Promise<void> {
    const now = new Date();
    const nextIdle = new Date(now.getTime() + idleTimeoutMinutes * 60_000);
    const db = createDatabaseClient(this.pool);
    await db
      .update(schema.sessions)
      .set({
        lastActivityAt: now,
        idleExpiresAt: nextIdle,
        updatedAt: now,
      })
      .where(and(eq(schema.sessions.id, sessionId), isNull(schema.sessions.revokedAt)));
  }

  async rotateSession(
    sessionId: string,
    options: {
      activeCompanyId?: string | null;
      authenticationLevel?: AuthenticationLevel;
      authenticatedAt?: Date;
      idleTimeoutMinutes: number;
    },
  ): Promise<IssuedSessionTokens> {
    const rawSessionToken = generateOpaqueToken(32);
    const rawCsrfToken = generateOpaqueToken(24);
    const sessionTokenHash = digestToken(rawSessionToken);
    const csrfTokenHash = digestToken(rawCsrfToken);
    const now = new Date();
    const idleExpiresAt = new Date(now.getTime() + options.idleTimeoutMinutes * 60_000);

    const db = createDatabaseClient(this.pool);
    const [updated] = await db
      .update(schema.sessions)
      .set({
        sessionTokenHash,
        csrfTokenHash,
        ...(options.activeCompanyId !== undefined
          ? { activeCompanyId: options.activeCompanyId }
          : {}),
        ...(options.authenticationLevel !== undefined
          ? { authenticationLevel: options.authenticationLevel }
          : {}),
        ...(options.authenticatedAt !== undefined
          ? { authenticatedAt: options.authenticatedAt }
          : {}),
        lastActivityAt: now,
        idleExpiresAt,
        updatedAt: now,
      })
      .where(and(eq(schema.sessions.id, sessionId), isNull(schema.sessions.revokedAt)))
      .returning({
        id: schema.sessions.id,
        absoluteExpiresAt: schema.sessions.absoluteExpiresAt,
      });

    if (!updated) {
      throw new Error('Cannot rotate revoked or missing session');
    }

    return {
      sessionId: updated.id,
      rawSessionToken,
      rawCsrfToken,
      csrfTokenHash,
      idleExpiresAt,
      absoluteExpiresAt: updated.absoluteExpiresAt,
    };
  }

  async revokeSession(sessionId: string, userId: string, reason: string): Promise<boolean> {
    const now = new Date();
    const db = createDatabaseClient(this.pool);
    const rows = await db
      .update(schema.sessions)
      .set({
        revokedAt: now,
        revocationReason: reason,
        updatedAt: now,
      })
      .where(
        and(
          eq(schema.sessions.id, sessionId),
          eq(schema.sessions.userId, userId),
          isNull(schema.sessions.revokedAt),
        ),
      )
      .returning({ id: schema.sessions.id });

    return rows.length > 0;
  }

  async revokeAllForUser(userId: string, reason: string): Promise<number> {
    const now = new Date();
    const db = createDatabaseClient(this.pool);
    const rows = await db
      .update(schema.sessions)
      .set({
        revokedAt: now,
        revocationReason: reason,
        updatedAt: now,
      })
      .where(and(eq(schema.sessions.userId, userId), isNull(schema.sessions.revokedAt)))
      .returning({ id: schema.sessions.id });

    return rows.length;
  }

  async revokeOthersForUser(
    userId: string,
    currentSessionId: string,
    reason: string,
  ): Promise<number> {
    const now = new Date();
    const db = createDatabaseClient(this.pool);
    const rows = await db
      .update(schema.sessions)
      .set({
        revokedAt: now,
        revocationReason: reason,
        updatedAt: now,
      })
      .where(
        and(
          eq(schema.sessions.userId, userId),
          ne(schema.sessions.id, currentSessionId),
          isNull(schema.sessions.revokedAt),
        ),
      )
      .returning({ id: schema.sessions.id });

    return rows.length;
  }

  async listActiveForUser(userId: string) {
    const db = createDatabaseClient(this.pool);
    return db
      .select()
      .from(schema.sessions)
      .where(and(eq(schema.sessions.userId, userId), isNull(schema.sessions.revokedAt)))
      .orderBy(desc(schema.sessions.lastActivityAt));
  }

  async cleanupExpiredSessions(): Promise<number> {
    const now = new Date();
    const db = createDatabaseClient(this.pool);
    const rows = await db
      .delete(schema.sessions)
      .where(lt(schema.sessions.absoluteExpiresAt, now))
      .returning({ id: schema.sessions.id });
    return rows.length;
  }
}
