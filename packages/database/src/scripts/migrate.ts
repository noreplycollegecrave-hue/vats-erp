import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadRootEnv } from '@vats/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import PgBoss from 'pg-boss';

import { applyRlsAndGrants } from '../policies/apply-policies.js';
import { createDatabasePool } from '../pool.js';

loadRootEnv();

const MIGRATION_LOCK_KEY = 74829103;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const migrationsFolder = path.resolve(__dirname, '../../migrations');

export async function runMigrations(connectionString: string): Promise<void> {
  const pool = createDatabasePool({
    connectionString,
    max: 1,
    applicationName: 'vats-erp-migrator',
  });

  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);
    await client
      .query(
        `
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vats_owner') THEN
          SET LOCAL ROLE vats_owner;
        END IF;
      END
      $$;
    `,
      )
      .catch(() => undefined);
    const db = drizzle(client);
    await migrate(db, { migrationsFolder });

    // Initialize pg-boss schema under migrator role so runtime roles need no DDL privileges
    const boss = new PgBoss({
      connectionString,
      schema: 'pgboss',
    });
    await boss.start();
    await boss.createQueue('system.verification.ping');
    await boss.createQueue('auth.email.send');
    await boss.stop({ graceful: true, timeout: 2000 });

    await applyRlsAndGrants(client);
  } finally {
    await client
      .query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY])
      .catch(() => undefined);
    client.release();
    await pool.end();
  }
}

const isDirectExecution = process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isDirectExecution) {
  const connectionString = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!connectionString) {
    console.error('MIGRATION_DATABASE_URL or DATABASE_URL must be set');
    process.exit(1);
  }
  runMigrations(connectionString)
    .then(() => {
      console.warn('Database migrations and RLS policies applied successfully.');
    })
    .catch((error: unknown) => {
      console.error('Migration failed:', error);
      process.exit(1);
    });
}
