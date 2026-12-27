import { Pool, type PoolConfig } from 'pg';

export interface DatabasePoolOptions {
  connectionString: string;
  max?: number;
  connectionTimeoutMillis?: number;
  idleTimeoutMillis?: number;
  statementTimeoutMs?: number;
  lockTimeoutMs?: number;
  ssl?: boolean;
  applicationName?: string;
}

export function createDatabasePool(options: DatabasePoolOptions): Pool {
  const poolConfig: PoolConfig = {
    connectionString: options.connectionString,
    max: options.max ?? 10,
    connectionTimeoutMillis: options.connectionTimeoutMillis ?? 5000,
    idleTimeoutMillis: options.idleTimeoutMillis ?? 30000,
    application_name: options.applicationName ?? 'vats-erp',
    statement_timeout: options.statementTimeoutMs ?? 10000,
    lock_timeout: options.lockTimeoutMs ?? 5000,
    ssl: options.ssl ? { rejectUnauthorized: true } : false,
  };

  return new Pool(poolConfig);
}
