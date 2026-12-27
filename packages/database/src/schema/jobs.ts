import { sql } from 'drizzle-orm';
import { check, pgSchema, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

export const jobsSchema = pgSchema('jobs');

export const workerHeartbeats = jobsSchema.table(
  'worker_heartbeats',
  {
    workerId: text('worker_id').primaryKey(),
    workerType: text('worker_type').notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    status: text('status').notNull().default('running'),
  },
  (table) => [
    check(
      'chk_jobs_worker_heartbeats_status',
      sql`${table.status} IN ('running', 'stopping', 'stopped', 'error')`,
    ),
  ],
);

export const verificationExecutions = jobsSchema.table(
  'verification_executions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    idempotencyKey: text('idempotency_key').notNull(),
    jobId: text('job_id').notNull(),
    note: text('note'),
    status: text('status').notNull().default('completed'),
    executedAt: timestamp('executed_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_jobs_verification_idempotency_key').on(table.idempotencyKey),
    check('chk_jobs_verification_status', sql`${table.status} IN ('completed', 'failed')`),
  ],
);
