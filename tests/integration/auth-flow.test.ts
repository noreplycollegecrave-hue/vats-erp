import crypto from 'node:crypto';

import { loadApiConfig } from '@vats/config';
import { eq, schema, withTransaction } from '@vats/database';
import { createLogger } from '@vats/logger';
import * as OTPAuth from 'otpauth';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../../apps/api/src/app.js';
import {
  digestToken,
  generateOpaqueToken,
} from '../../apps/api/src/modules/auth/crypto/token-crypto.js';
import { hashPassword } from '../../apps/api/src/modules/auth/password/password.service.js';
import { createTestPool, getTestDatabaseUrls } from './helpers/test-db.js';

import type { Pool } from 'pg';

function extractCookieValue(
  setCookieHeaders: string[] | string | undefined,
  name: string,
): string | null {
  if (!setCookieHeaders) return null;
  const list = Array.isArray(setCookieHeaders) ? setCookieHeaders : [setCookieHeaders];
  for (const header of list) {
    if (header.startsWith(`${name}=`)) {
      const valuePart = header.slice(name.length + 1).split(';')[0];
      return valuePart ? decodeURIComponent(valuePart) : null;
    }
  }
  return null;
}

describe('Phase 2 Authentication & Identity Integration Tests', () => {
  let migratorPool: Pool;
  let apiPool: Pool;

  const companyA = crypto.randomUUID();
  const companyB = crypto.randomUUID();
  const userSingle = crypto.randomUUID();
  const userMulti = crypto.randomUUID();
  const userInvited = crypto.randomUUID();
  const userSuspended = crypto.randomUUID();
  const memSingleA = crypto.randomUUID();
  const memMultiA = crypto.randomUUID();
  const memMultiB = crypto.randomUUID();
  const memInvitedA = crypto.randomUUID();
  const memSuspendedA = crypto.randomUUID();
  const roleAdminA = crypto.randomUUID();
  const roleUserB = crypto.randomUUID();

  const codeA = `T-COA-${companyA.slice(0, 6).toUpperCase()}`;
  const codeB = `T-COB-${companyB.slice(0, 6).toUpperCase()}`;
  const empSingle = 'EMP-T-001';
  const empMultiA = 'EMP-M-001';
  const empMultiB = 'EMP-M-002';
  const passSingle = 'VATS-Single-Employee-Pass-2026!';
  const passMulti = 'VATS-Multi-Company-Pass-2026!';
  const inviteRawToken = generateOpaqueToken(32);

  beforeAll(async () => {
    const urls = getTestDatabaseUrls();
    migratorPool = createTestPool(urls.migratorUrl, 3);
    apiPool = createTestPool(urls.apiUrl, 5);

    const hashSingle = await hashPassword(passSingle, {
      memoryCostKiB: 19456,
      iterations: 2,
      parallelism: 1,
    });
    const hashMulti = await hashPassword(passMulti, {
      memoryCostKiB: 19456,
      iterations: 2,
      parallelism: 1,
    });

    await withTransaction(migratorPool, {}, async (tx) => {
      await tx.insert(schema.users).values([
        {
          id: userSingle,
          normalizedEmail: `single.${companyA.slice(0, 6)}@example.test`,
          displayName: 'Single Company Employee',
          status: 'active',
          emailVerifiedAt: new Date(),
        },
        {
          id: userMulti,
          normalizedEmail: `multi.${companyA.slice(0, 6)}@example.test`,
          displayName: 'Multi Company Executive',
          status: 'active',
          emailVerifiedAt: new Date(),
        },
        {
          id: userInvited,
          normalizedEmail: `invited.${companyA.slice(0, 6)}@example.test`,
          displayName: 'Invited Employee',
          status: 'invited',
        },
        {
          id: userSuspended,
          normalizedEmail: `suspended.${companyA.slice(0, 6)}@example.test`,
          displayName: 'Suspended Employee',
          status: 'suspended',
        },
      ]);

      await tx.insert(schema.userCredentials).values([
        { userId: userSingle, passwordHash: hashSingle, credentialVersion: 1 },
        { userId: userMulti, passwordHash: hashMulti, credentialVersion: 1 },
        { userId: userSuspended, passwordHash: hashSingle, credentialVersion: 1 },
      ]);
    });

    await withTransaction(migratorPool, { tenantContext: { companyId: companyA } }, async (tx) => {
      await tx.insert(schema.companies).values({
        id: companyA,
        companyCode: codeA,
        legalName: 'Test Auth Company A',
        displayName: 'Test Auth Company A',
        status: 'active',
      });
      await tx.insert(schema.companyMemberships).values([
        { id: memSingleA, companyId: companyA, userId: userSingle, status: 'active' },
        { id: memMultiA, companyId: companyA, userId: userMulti, status: 'active' },
        { id: memInvitedA, companyId: companyA, userId: userInvited, status: 'inactive' },
        { id: memSuspendedA, companyId: companyA, userId: userSuspended, status: 'active' },
      ]);
      await tx.insert(schema.employeeIdentifiers).values([
        {
          companyId: companyA,
          membershipId: memSingleA,
          employeeCode: empSingle,
          normalizedEmployeeCode: empSingle,
          status: 'active',
        },
        {
          companyId: companyA,
          membershipId: memMultiA,
          employeeCode: empMultiA,
          normalizedEmployeeCode: empMultiA,
          status: 'active',
        },
      ]);
      await tx.insert(schema.roles).values({
        id: roleAdminA,
        companyId: companyA,
        roleCode: 'PLANT_USER',
        name: 'Plant User',
        status: 'active',
      });
      await tx.insert(schema.userRoleAssignments).values({
        companyId: companyA,
        membershipId: memSingleA,
        roleId: roleAdminA,
      });
      await tx.insert(schema.accountInvitations).values({
        userId: userInvited,
        companyId: companyA,
        membershipId: memInvitedA,
        invitationTokenHash: digestToken(inviteRawToken),
        expiresAt: new Date(Date.now() + 3_600_000),
      });
    });

    await withTransaction(migratorPool, { tenantContext: { companyId: companyB } }, async (tx) => {
      await tx.insert(schema.companies).values({
        id: companyB,
        companyCode: codeB,
        legalName: 'Test Auth Company B',
        displayName: 'Test Auth Company B',
        status: 'active',
      });
      await tx.insert(schema.companyMemberships).values({
        id: memMultiB,
        companyId: companyB,
        userId: userMulti,
        status: 'active',
      });
      await tx.insert(schema.employeeIdentifiers).values({
        companyId: companyB,
        membershipId: memMultiB,
        employeeCode: empMultiB,
        normalizedEmployeeCode: empMultiB,
        status: 'active',
      });
      await tx.insert(schema.roles).values({
        id: roleUserB,
        companyId: companyB,
        roleCode: 'PLANT_USER',
        name: 'Plant User B',
        status: 'active',
      });
      await tx.insert(schema.userRoleAssignments).values({
        companyId: companyB,
        membershipId: memMultiB,
        roleId: roleUserB,
      });
    });
  });

  afterAll(async () => {
    await apiPool.end();
    await migratorPool.end();
  });

  function buildApp() {
    const { apiUrl } = getTestDatabaseUrls();
    const config = loadApiConfig({
      NODE_ENV: 'test',
      APP_ENV: 'test',
      DATABASE_URL: apiUrl,
      SESSION_SECRET: 'integration-test-session-secret-32chars',
      MFA_ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      CORS_ALLOWED_ORIGINS: 'http://localhost:3000',
      LOG_LEVEL: 'silent',
    });
    const logger = createLogger({
      service: 'vats-api-auth-test',
      environment: 'test',
      level: 'silent',
    });
    return createApp({ config, logger, pool: apiPool });
  }

  async function getPreAuthCsrf(app: ReturnType<typeof buildApp>) {
    const res = await request(app).get('/api/v1/auth/csrf');
    const csrfCookie = extractCookieValue(res.headers['set-cookie'], 'vats_csrf');
    return {
      csrfToken: res.body.data.csrfToken as string,
      csrfCookie: `vats_csrf=${csrfCookie}`,
    };
  }

  it('rejects state-changing auth requests without valid CSRF token or untrusted Origin', async () => {
    const app = buildApp();

    const noCsrf = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: empSingle, password: passSingle });
    expect(noCsrf.status).toBe(403);

    const { csrfToken, csrfCookie } = await getPreAuthCsrf(app);
    const badOrigin = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', 'https://attacker.example.com')
      .set('Cookie', csrfCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ companyCode: codeA, identifier: empSingle, password: passSingle });
    expect(badOrigin.status).toBe(403);
  });

  it('authenticates via Employee ID + Company Code, exposes /me, rotates on reauth, and logs out', async () => {
    const app = buildApp();
    const { csrfToken, csrfCookie } = await getPreAuthCsrf(app);

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .set('Cookie', csrfCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ companyCode: codeA, identifier: empSingle, password: passSingle });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.nextStep).toBe('authenticated');
    expect(loginRes.body.data.activeCompany.companyCode).toBe(codeA);
    expect(JSON.stringify(loginRes.body)).not.toContain(passSingle);
    expect(JSON.stringify(loginRes.body)).not.toContain('$argon2id$');

    const sid = extractCookieValue(loginRes.headers['set-cookie'], 'vats_sid');
    const sessionCsrf = extractCookieValue(loginRes.headers['set-cookie'], 'vats_csrf');
    expect(sid).toBeTruthy();
    expect(sessionCsrf).toBeTruthy();

    const cookieHeader = `vats_sid=${sid}; vats_csrf=${sessionCsrf}`;

    const meRes = await request(app).get('/api/v1/auth/me').set('Cookie', cookieHeader);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.displayName).toBe('Single Company Employee');

    // Reauthentication rotates session token
    const reauthRes = await request(app)
      .post('/api/v1/auth/reauthenticate')
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', sessionCsrf!)
      .send({ password: passSingle });
    expect(reauthRes.status).toBe(200);
    const rotatedSid = extractCookieValue(reauthRes.headers['set-cookie'], 'vats_sid');
    const rotatedCsrf = extractCookieValue(reauthRes.headers['set-cookie'], 'vats_csrf');
    expect(rotatedSid).not.toBe(sid);

    // Old session token is invalidated after rotation
    const oldMe = await request(app).get('/api/v1/auth/me').set('Cookie', cookieHeader);
    expect(oldMe.status).toBe(401);

    // Logout revokes rotated session
    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', `vats_sid=${rotatedSid}; vats_csrf=${rotatedCsrf}`)
      .set('X-CSRF-Token', rotatedCsrf!);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', `vats_sid=${rotatedSid}`);
    expect(afterLogout.status).toBe(401);
  });

  it('enforces suspended status and temporary lockout on repeated failed logins', async () => {
    const app = buildApp();
    const { csrfToken, csrfCookie } = await getPreAuthCsrf(app);

    const suspendedRes = await request(app)
      .post('/api/v1/auth/login')
      .set('Cookie', csrfCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({
        identifier: `suspended.${companyA.slice(0, 6)}@example.test`,
        password: passSingle,
      });
    expect(suspendedRes.status).toBe(401);

    // 5 failed password attempts lock the user temporarily
    for (let i = 0; i < 5; i++) {
      const failRes = await request(app)
        .post('/api/v1/auth/login')
        .set('Cookie', csrfCookie)
        .set('X-CSRF-Token', csrfToken)
        .send({ companyCode: codeA, identifier: empSingle, password: 'wrong-password-123' });
      expect(failRes.status).toBe(401);
    }

    const lockedRes = await request(app)
      .post('/api/v1/auth/login')
      .set('Cookie', csrfCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ companyCode: codeA, identifier: empSingle, password: passSingle });
    expect(lockedRes.status).toBe(401);
    expect(lockedRes.body.error.message).toMatch(/too many failed/i);

    // Clear lock for subsequent tests
    await withTransaction(migratorPool, {}, async (tx) => {
      await tx
        .update(schema.users)
        .set({ failedLoginAttempts: 0, lockedUntil: null })
        .where(eq(schema.users.id, userSingle));
    });
  });

  it('handles multi-company selection, company switching, and unauthorized company rejection', async () => {
    const app = buildApp();
    const { csrfToken, csrfCookie } = await getPreAuthCsrf(app);

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .set('Cookie', csrfCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({
        identifier: `multi.${companyA.slice(0, 6)}@example.test`,
        password: passMulti,
      });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.nextStep).toBe('company_selection_required');

    const sid = extractCookieValue(loginRes.headers['set-cookie'], 'vats_sid');
    const csrf = extractCookieValue(loginRes.headers['set-cookie'], 'vats_csrf');

    // Select Company A
    const selectRes = await request(app)
      .post('/api/v1/auth/select-company')
      .set('Cookie', `vats_sid=${sid}; vats_csrf=${csrf}`)
      .set('X-CSRF-Token', csrf!)
      .send({ companyId: companyA });
    expect(selectRes.status).toBe(200);
    expect(selectRes.body.data.activeCompany.companyId).toBe(companyA);

    const sidA = extractCookieValue(selectRes.headers['set-cookie'], 'vats_sid');
    const csrfA = extractCookieValue(selectRes.headers['set-cookie'], 'vats_csrf');

    // Switch to Company B
    const switchRes = await request(app)
      .post('/api/v1/auth/switch-company')
      .set('Cookie', `vats_sid=${sidA}; vats_csrf=${csrfA}`)
      .set('X-CSRF-Token', csrfA!)
      .send({ companyId: companyB });
    expect(switchRes.status).toBe(200);
    expect(switchRes.body.data.activeCompany.companyId).toBe(companyB);

    const sidB = extractCookieValue(switchRes.headers['set-cookie'], 'vats_sid');
    const csrfB = extractCookieValue(switchRes.headers['set-cookie'], 'vats_csrf');

    // Switching to an unauthorized random company must be denied
    const badSwitch = await request(app)
      .post('/api/v1/auth/switch-company')
      .set('Cookie', `vats_sid=${sidB}; vats_csrf=${csrfB}`)
      .set('X-CSRF-Token', csrfB!)
      .send({ companyId: crypto.randomUUID() });
    expect(badSwitch.status).toBe(403);
  });

  it('completes invitation verification, activation, password reset, and session invalidation', async () => {
    const app = buildApp();
    const { csrfToken, csrfCookie } = await getPreAuthCsrf(app);

    const verifyRes = await request(app)
      .post('/api/v1/auth/invitations/verify')
      .set('Cookie', csrfCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ token: inviteRawToken });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.requiresPasswordCreation).toBe(true);

    const initialPassword = 'VATS-Activated-Passphrase-2026!';
    const acceptRes = await request(app)
      .post('/api/v1/auth/invitations/accept')
      .set('Cookie', csrfCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({
        token: inviteRawToken,
        newPassword: initialPassword,
        confirmPassword: initialPassword,
      });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.activated).toBe(true);

    // Reusing consumed invitation must fail
    const reuseRes = await request(app)
      .post('/api/v1/auth/invitations/accept')
      .set('Cookie', csrfCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({
        token: inviteRawToken,
        newPassword: initialPassword,
        confirmPassword: initialPassword,
      });
    expect(reuseRes.status).toBe(400);

    // Login with activated account
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .set('Cookie', csrfCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({
        identifier: `invited.${companyA.slice(0, 6)}@example.test`,
        password: initialPassword,
      });
    expect(loginRes.status).toBe(200);
    const sid = extractCookieValue(loginRes.headers['set-cookie'], 'vats_sid');

    // Create a password reset token directly and reset password
    const resetToken = generateOpaqueToken(32);
    await withTransaction(migratorPool, {}, async (tx) => {
      await tx.insert(schema.passwordResetTokens).values({
        userId: userInvited,
        tokenHash: digestToken(resetToken),
        expiresAt: new Date(Date.now() + 900_000),
      });
    });

    const newResetPass = 'VATS-Reset-Passphrase-New-2026!';
    const resetRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .set('Cookie', csrfCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({
        token: resetToken,
        newPassword: newResetPass,
        confirmPassword: newResetPass,
      });
    expect(resetRes.status).toBe(200);

    // Previous session must be revoked after password reset
    const meAfterReset = await request(app).get('/api/v1/auth/me').set('Cookie', `vats_sid=${sid}`);
    expect(meAfterReset.status).toBe(401);
  });

  it('enrolls TOTP MFA, enforces MFA challenge on login, and consumes recovery codes atomically', async () => {
    const app = buildApp();
    const { csrfToken, csrfCookie } = await getPreAuthCsrf(app);

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .set('Cookie', csrfCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ companyCode: codeA, identifier: empSingle, password: passSingle });
    expect(loginRes.status).toBe(200);

    const sid = extractCookieValue(loginRes.headers['set-cookie'], 'vats_sid');
    const csrf = extractCookieValue(loginRes.headers['set-cookie'], 'vats_csrf');

    // Setup MFA
    const setupRes = await request(app)
      .post('/api/v1/auth/mfa/setup')
      .set('Cookie', `vats_sid=${sid}; vats_csrf=${csrf}`)
      .set('X-CSRF-Token', csrf!)
      .send({});
    expect(setupRes.status).toBe(200);
    const manualKey = setupRes.body.data.manualEntryKey as string;

    const totp = new OTPAuth.TOTP({
      issuer: 'VATS ERP',
      label: `single.${companyA.slice(0, 6)}@example.test`,
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(manualKey),
    });

    const confirmRes = await request(app)
      .post('/api/v1/auth/mfa/confirm')
      .set('Cookie', `vats_sid=${sid}; vats_csrf=${csrf}`)
      .set('X-CSRF-Token', csrf!)
      .send({ code: totp.generate() });
    expect(confirmRes.status).toBe(200);
    const recoveryCodes = confirmRes.body.data.recoveryCodes as string[];
    expect(recoveryCodes).toHaveLength(10);

    // Subsequent login must require MFA challenge
    const mfaLoginRes = await request(app)
      .post('/api/v1/auth/login')
      .set('Cookie', csrfCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ companyCode: codeA, identifier: empSingle, password: passSingle });
    expect(mfaLoginRes.status).toBe(200);
    expect(mfaLoginRes.body.data.nextStep).toBe('mfa_required');
    const challengeToken = mfaLoginRes.body.data.challengeToken as string;

    // Verify with recovery code
    const recRes = await request(app)
      .post('/api/v1/auth/mfa/recovery/verify')
      .set('Cookie', csrfCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ challengeToken, recoveryCode: recoveryCodes[0]! });
    expect(recRes.status).toBe(200);
    expect(recRes.body.data.nextStep).toBe('authenticated');

    // Reusing the same recovery code on a new challenge must fail
    const mfaLoginRes2 = await request(app)
      .post('/api/v1/auth/login')
      .set('Cookie', csrfCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ companyCode: codeA, identifier: empSingle, password: passSingle });
    const challengeToken2 = mfaLoginRes2.body.data.challengeToken as string;

    const reuseRecRes = await request(app)
      .post('/api/v1/auth/mfa/recovery/verify')
      .set('Cookie', csrfCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ challengeToken: challengeToken2, recoveryCode: recoveryCodes[0]! });
    expect(reuseRecRes.status).toBe(401);
  });
});
