import { drizzle } from 'drizzle-orm/node-postgres';

import * as schema from './schema/index.js';

import type { VatsDatabase } from './client.js';
import type { Pool, PoolClient } from 'pg';

export type IsolationLevel = 'READ COMMITTED' | 'REPEATABLE READ' | 'SERIALIZABLE';

const ISOLATION_LEVEL_SQL: Record<IsolationLevel, string> = {
  'READ COMMITTED': 'BEGIN ISOLATION LEVEL READ COMMITTED',
  'REPEATABLE READ': 'BEGIN ISOLATION LEVEL REPEATABLE READ',
  SERIALIZABLE: 'BEGIN ISOLATION LEVEL SERIALIZABLE',
};

export interface TenantTransactionContext {
  companyId?: string;
  actorUserId?: string;
}

export interface TransactionOptions {
  isolationLevel?: IsolationLevel;
  tenantContext?: TenantTransactionContext;
  retryable?: boolean;
  maxRetries?: number;
}

const RETRYABLE_PG_CODES = new Set(['40001', '40P01']);

function isRetryablePgError(error: unknown): boolean {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === 'string' && RETRYABLE_PG_CODES.has(code);
  }
  return false;
}

async function applyTenantContext(
  client: PoolClient,
  context?: TenantTransactionContext,
): Promise<void> {
  if (!context) {
    return;
  }
  if (context.companyId !== undefined) {
    await client.query(`SELECT set_config('app.current_company_id', $1, true)`, [
      context.companyId,
    ]);
  }
  if (context.actorUserId !== undefined) {
    await client.query(`SELECT set_config('app.current_actor_user_id', $1, true)`, [
      context.actorUserId,
    ]);
  }
}

export async function withTransaction<T>(
  pool: Pool,
  options: TransactionOptions,
  fn: (tx: VatsDatabase, client: PoolClient) => Promise<T>,
): Promise<T> {
  const maxAttempts = options.retryable ? (options.maxRetries ?? 3) : 1;
  const beginSql = ISOLATION_LEVEL_SQL[options.isolationLevel ?? 'READ COMMITTED'];

  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const client = await pool.connect();
    try {
      await client.query(beginSql);
      await applyTenantContext(client, options.tenantContext);

      const tx = drizzle(client, { schema });
      const result = await fn(tx, client);

      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      lastError = error;

      if (options.retryable && attempt < maxAttempts && isRetryablePgError(error)) {
        continue;
      }
      throw error;
    } finally {
      client.release();
    }
  }

  throw lastError;
}
