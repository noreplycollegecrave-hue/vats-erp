import type { Pool } from 'pg';

export interface DatabaseCheckResult {
  connected: boolean;
  latencyMs: number;
}

export interface MigrationCheckResult {
  available: boolean;
  appliedCount: number | null;
}

export interface WorkerHeartbeatSummary {
  available: boolean;
  activeWorkers: number;
  lastHeartbeatAt: string | null;
}

export class HealthRepository {
  constructor(private readonly pool: Pool) {}

  async checkDatabaseConnectivity(): Promise<DatabaseCheckResult> {
    const start = performance.now();
    try {
      await this.pool.query('SELECT 1 AS ok');
      return {
        connected: true,
        latencyMs: Number((performance.now() - start).toFixed(2)),
      };
    } catch {
      return {
        connected: false,
        latencyMs: Number((performance.now() - start).toFixed(2)),
      };
    }
  }

  async checkMigrations(): Promise<MigrationCheckResult> {
    try {
      const result = await this.pool.query<{ count: number }>(
        'SELECT COUNT(*)::int AS count FROM drizzle.__drizzle_migrations',
      );
      const count = result.rows[0]?.count ?? 0;
      return {
        available: count > 0,
        appliedCount: count,
      };
    } catch {
      return {
        available: false,
        appliedCount: null,
      };
    }
  }

  async getWorkerHeartbeatSummary(staleAfterMs: number): Promise<WorkerHeartbeatSummary> {
    try {
      const result = await this.pool.query<{
        active_workers: number;
        last_seen_at: Date | null;
      }>(
        `SELECT
           COUNT(*) FILTER (
             WHERE status = 'running'
               AND last_seen_at >= NOW() - ($1::bigint * INTERVAL '1 millisecond')
           )::int AS active_workers,
           MAX(last_seen_at) AS last_seen_at
         FROM jobs.worker_heartbeats`,
        [staleAfterMs],
      );
      const row = result.rows[0];
      return {
        available: true,
        activeWorkers: row?.active_workers ?? 0,
        lastHeartbeatAt: row?.last_seen_at ? row.last_seen_at.toISOString() : null,
      };
    } catch {
      return {
        available: false,
        activeWorkers: 0,
        lastHeartbeatAt: null,
      };
    }
  }
}
