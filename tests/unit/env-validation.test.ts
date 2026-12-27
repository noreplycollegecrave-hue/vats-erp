import { loadApiConfig, loadWorkerConfig } from '@vats/config';
import { describe, expect, it } from 'vitest';

const BASE_API_ENV: NodeJS.ProcessEnv = {
  NODE_ENV: 'development',
  APP_ENV: 'local',
  DATABASE_URL: 'postgresql://vats_api:pass@localhost:5432/vats_erp',
  SESSION_SECRET: 'a-very-secure-local-session-secret-32chars',
};

describe('Environment Configuration Validation', () => {
  it('loads valid API configuration with defaults', () => {
    const config = loadApiConfig(BASE_API_ENV);
    expect(config.APP_NAME).toBe('VATS ERP');
    expect(config.APP_TIMEZONE).toBe('Asia/Kolkata');
    expect(config.API_PORT).toBe(4000);
    expect(config.STORAGE_DRIVER).toBe('local');
  });

  it('rejects wildcard CORS in production', () => {
    expect(() =>
      loadApiConfig({
        ...BASE_API_ENV,
        NODE_ENV: 'production',
        APP_ENV: 'production',
        CORS_ALLOWED_ORIGINS: '*',
      }),
    ).toThrow(/Wildcard CORS origins/);
  });

  it('rejects placeholder SESSION_SECRET in production', () => {
    expect(() =>
      loadApiConfig({
        ...BASE_API_ENV,
        NODE_ENV: 'production',
        APP_ENV: 'production',
        SESSION_SECRET: 'replace-with-local-dev-secret-at-least-32-chars',
      }),
    ).toThrow(/SESSION_SECRET/);
  });

  it('requires AWS_REGION and AWS_S3_BUCKET when STORAGE_DRIVER=s3', () => {
    expect(() =>
      loadApiConfig({
        ...BASE_API_ENV,
        STORAGE_DRIVER: 's3',
      }),
    ).toThrow(/AWS_REGION and AWS_S3_BUCKET/);
  });

  it('loads valid worker configuration', () => {
    const config = loadWorkerConfig({
      NODE_ENV: 'test',
      APP_ENV: 'test',
      WORKER_DATABASE_URL: 'postgresql://vats_worker:pass@localhost:5432/vats_erp',
    });
    expect(config.WORKER_HEARTBEAT_INTERVAL_MS).toBe(10000);
    expect(config.WORKER_CONCURRENCY).toBe(2);
  });
});
