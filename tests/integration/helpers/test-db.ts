import { loadRootEnv } from '@vats/config';
import { createDatabasePool } from '@vats/database';

import type { Pool } from 'pg';

loadRootEnv();

export function getTestDatabaseUrls(): { migratorUrl: string; apiUrl: string; workerUrl: string } {
  const migratorUrl =
    process.env.TEST_DATABASE_URL ??
    'postgresql://vats_migrator:vats_migrator_dev_password@localhost:5432/vats_erp_test';
  const apiUrl =
    process.env.TEST_API_DATABASE_URL ??
    'postgresql://vats_api:vats_api_dev_password@localhost:5432/vats_erp_test';
  const workerUrl =
    process.env.WORKER_DATABASE_URL?.replace(/\/vats_erp(\?|$)/, '/vats_erp_test$1') ??
    'postgresql://vats_worker:vats_worker_dev_password@localhost:5432/vats_erp_test';

  assertTestDatabaseUrl(migratorUrl);
  assertTestDatabaseUrl(apiUrl);
  assertTestDatabaseUrl(workerUrl);

  return { migratorUrl, apiUrl, workerUrl };
}

export function assertTestDatabaseUrl(connectionString: string): void {
  const parsed = new URL(connectionString);
  const dbName = parsed.pathname.replace(/^\//, '');
  if (!dbName.endsWith('_test')) {
    throw new Error(
      `Refusing to run integration tests against non-test database "${dbName}". Database name must end with "_test".`,
    );
  }
}

export function createTestPool(connectionString: string, max = 5): Pool {
  assertTestDatabaseUrl(connectionString);
  return createDatabasePool({
    connectionString,
    max,
    applicationName: 'vats-erp-integration-test',
  });
}
