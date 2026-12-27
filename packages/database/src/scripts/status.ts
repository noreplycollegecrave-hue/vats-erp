import { loadRootEnv } from '@vats/config';

import { createDatabasePool } from '../pool.js';

loadRootEnv();

async function checkStatus(): Promise<void> {
  const connectionString = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!connectionString) {
    console.error('MIGRATION_DATABASE_URL or DATABASE_URL must be set');
    process.exit(1);
  }

  const pool = createDatabasePool({
    connectionString,
    max: 1,
    applicationName: 'vats-erp-db-status',
  });

  try {
    const result = await pool.query<{ id: number; hash: string; created_at: string }>(
      `SELECT id, hash, created_at FROM drizzle.__drizzle_migrations ORDER BY id ASC`,
    );
    console.warn(`Applied migrations count: ${result.rows.length}`);
    for (const row of result.rows) {
      console.warn(`- #${row.id} hash=${row.hash.slice(0, 12)} created_at=${row.created_at}`);
    }
  } finally {
    await pool.end();
  }
}

checkStatus().catch((error: unknown) => {
  console.error('Failed to check migration status:', error);
  process.exit(1);
});
