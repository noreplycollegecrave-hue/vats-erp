import { loadApiConfig } from '@vats/config';
import { createLogger } from '@vats/logger';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../../apps/api/src/app.js';
import {
  recordAuditEvent,
  sanitizeAuditMetadata,
} from '../../apps/api/src/infrastructure/audit/audit.service.js';
import { createTestPool, getTestDatabaseUrls } from './helpers/test-db.js';

import type { Pool } from 'pg';

describe('Express API Integration Tests', () => {
  let pool: Pool;
  let brokenPool: Pool;

  beforeAll(() => {
    const { apiUrl } = getTestDatabaseUrls();
    pool = createTestPool(apiUrl, 3);
    brokenPool = createTestPool('postgresql://vats_api:wrong@127.0.0.1:59999/vats_erp_test', 1);
  });

  afterAll(async () => {
    await pool.end();
    await brokenPool.end();
  });

  function buildTestApp(overrides?: { nodeEnv?: 'test' | 'production'; useBrokenPool?: boolean }) {
    const { apiUrl } = getTestDatabaseUrls();
    const config = loadApiConfig({
      NODE_ENV: overrides?.nodeEnv ?? 'test',
      APP_ENV: overrides?.nodeEnv === 'production' ? 'production' : 'test',
      DATABASE_URL: apiUrl,
      SESSION_SECRET: 'integration-test-session-secret-32chars',
      MFA_ENCRYPTION_KEY: 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210',
      CORS_ALLOWED_ORIGINS: 'http://localhost:3000',
      LOG_LEVEL: 'silent',
    });
    const logger = createLogger({
      service: 'vats-api-test',
      environment: config.APP_ENV,
      level: 'silent',
    });

    return createApp({
      config,
      logger,
      pool: overrides?.useBrokenPool ? brokenPool : pool,
    });
  }

  it('returns 200 on /api/v1/health/live with request ID and security headers', async () => {
    const app = buildTestApp();
    const res = await request(app).get('/api/v1/health/live');

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
  });

  it('returns 200 on /api/v1/health/ready when PostgreSQL and migrations are ready', async () => {
    const app = buildTestApp();
    const res = await request(app).get('/api/v1/health/ready');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ready');
    expect(res.body.data.checks.database.status).toBe('healthy');
    expect(res.body.data.checks.migrations.status).toBe('healthy');
  });

  it('returns 503 on /api/v1/health/ready when PostgreSQL is unavailable', async () => {
    const app = buildTestApp({ useBrokenPool: true });
    const res = await request(app).get('/api/v1/health/ready');

    expect(res.status).toBe(503);
    expect(res.body.data.status).toBe('unavailable');
    expect(res.body.data.checks.database.status).toBe('unavailable');
  });

  it('returns 200 on /api/v1/version and /api/v1/openapi.json', async () => {
    const app = buildTestApp();

    const verRes = await request(app).get('/api/v1/version');
    expect(verRes.status).toBe(200);
    expect(verRes.body.data.apiVersion).toBe('v1');

    const docRes = await request(app).get('/api/v1/openapi.json');
    expect(docRes.status).toBe(200);
    expect(docRes.body.openapi).toBe('3.1.0');
  });

  it('enforces production restrictions on diagnostics, verification-job, and OpenAPI docs', async () => {
    const prodApp = buildTestApp({ nodeEnv: 'production' });

    const statusRes = await request(prodApp).get('/api/v1/system/status');
    expect(statusRes.status).toBe(401);
    expect(statusRes.body.success).toBe(false);
    expect(statusRes.body.error.code).toBe('AUTHENTICATION_REQUIRED');

    const csrfRes = await request(prodApp).get('/api/v1/auth/csrf');
    const csrfToken = csrfRes.body.data.csrfToken as string;
    const setCookie = csrfRes.headers['set-cookie'];
    const csrfCookie = Array.isArray(setCookie)
      ? (setCookie[0]?.split(';')[0] ?? '')
      : (setCookie?.split(';')[0] ?? '');

    const jobRes = await request(prodApp)
      .post('/api/v1/system/verification-job')
      .set('Cookie', csrfCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({});
    expect(jobRes.status).toBe(404);
    expect(jobRes.body.error.code).toBe('RESOURCE_NOT_FOUND');

    const openApiRes = await request(prodApp).get('/api/v1/openapi.json');
    expect(openApiRes.status).toBe(404);

    const docsRes = await request(prodApp).get('/api/v1/docs');
    expect(docsRes.status).toBe(404);
  });

  it('records audit events with actorType distinction and redacts sensitive metadata', async () => {
    const sanitized = sanitizeAuditMetadata({
      password: 'secret',
      nested: { token: 'abc', safeField: 'ok' },
    });
    expect(sanitized.password).toBe('[REDACTED]');
    expect((sanitized.nested as Record<string, unknown>).token).toBe('[REDACTED]');
    expect((sanitized.nested as Record<string, unknown>).safeField).toBe('ok');

    const auditId = await recordAuditEvent(pool, {
      companyId: null,
      actorUserId: null,
      actorType: 'worker',
      action: 'worker.verification.checked',
      entityType: 'worker',
      entityId: 'worker-test',
      requestId: 'req-worker-audit-1',
      outcome: 'success',
      safeMetadata: { apiKey: 'should-redact', phase: '1.1' },
    });
    expect(auditId).toBeTruthy();
  });

  it('returns 422 VALIDATION_ERROR for invalid verification job payload', async () => {
    const app = buildTestApp();
    const csrfRes = await request(app).get('/api/v1/auth/csrf');
    const csrfToken = csrfRes.body.data.csrfToken as string;
    const setCookie = csrfRes.headers['set-cookie'];
    const csrfCookie = Array.isArray(setCookie)
      ? (setCookie[0]?.split(';')[0] ?? '')
      : (setCookie?.split(';')[0] ?? '');

    const res = await request(app)
      .post('/api/v1/system/verification-job')
      .set('Cookie', csrfCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({ idempotencyKey: 'invalid key with spaces!' });

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 404 RESOURCE_NOT_FOUND for unknown routes and 400 for malformed JSON', async () => {
    const app = buildTestApp();

    const notFoundRes = await request(app).get('/api/v1/does-not-exist');
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.body.error.code).toBe('RESOURCE_NOT_FOUND');

    const badJsonRes = await request(app)
      .post('/api/v1/system/verification-job')
      .set('Content-Type', 'application/json')
      .send('{bad-json');
    expect(badJsonRes.status).toBe(400);
    expect(badJsonRes.body.error.code).toBe('INVALID_REQUEST');
  });

  it('enforces CORS allowlist', async () => {
    const app = buildTestApp();

    const allowedRes = await request(app)
      .get('/api/v1/version')
      .set('Origin', 'http://localhost:3000');
    expect(allowedRes.headers['access-control-allow-origin']).toBe('http://localhost:3000');

    const blockedRes = await request(app)
      .get('/api/v1/version')
      .set('Origin', 'https://untrusted.example.com');
    expect(blockedRes.headers['access-control-allow-origin']).toBeUndefined();
  });
});
