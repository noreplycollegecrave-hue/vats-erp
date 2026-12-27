import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from './schema/index.js';

import type { Pool, PoolClient } from 'pg';

export type VatsDatabase = NodePgDatabase<typeof schema>;

export function createDatabaseClient(poolOrClient: Pool | PoolClient): VatsDatabase {
  return drizzle(poolOrClient, { schema });
}
