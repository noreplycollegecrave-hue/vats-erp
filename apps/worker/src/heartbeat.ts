import { createDatabaseClient, schema } from '@vats/database';
import { sql } from 'drizzle-orm';

import type { Pool } from 'pg';

export async function upsertWorkerHeartbeat(
  pool: Pool,
  options: {
    workerId: string;
    workerType: string;
    status: 'running' | 'stopping' | 'stopped' | 'error';
  },
): Promise<void> {
  const db = createDatabaseClient(pool);
  await db
    .insert(schema.workerHeartbeats)
    .values({
      workerId: options.workerId,
      workerType: options.workerType,
      status: options.status,
      lastSeenAt: new Date(),
    })
    .onConflictDoUpdate({
      target: schema.workerHeartbeats.workerId,
      set: {
        status: options.status,
        lastSeenAt: new Date(),
      },
    });
}

export async function countFreshWorkers(pool: Pool, staleAfterMs: number): Promise<number> {
  const result = await pool.query<{ count: number }>(
    `SELECT COUNT(*)::int AS count
     FROM jobs.worker_heartbeats
     WHERE status = 'running'
       AND last_seen_at >= NOW() - ($1::bigint * INTERVAL '1 millisecond')`,
    [staleAfterMs],
  );
  return result.rows[0]?.count ?? 0;
}

export function isHeartbeatStale(
  lastSeenAt: Date,
  staleAfterMs: number,
  now = new Date(),
): boolean {
  return now.getTime() - lastSeenAt.getTime() > staleAfterMs;
}

export { sql };
