import { sql } from 'drizzle-orm';
import { check, index, jsonb, pgSchema, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { companies } from './core.js';
import { users } from './identity.js';

export const auditSchema = pgSchema('audit');

export const auditLogs = auditSchema.table(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id').references(() => companies.id, { onDelete: 'restrict' }),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'restrict' }),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    requestId: text('request_id').notNull(),
    outcome: text('outcome').notNull(),
    safeMetadata: jsonb('safe_metadata').notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_audit_logs_company_created_at').on(table.companyId, table.createdAt),
    index('idx_audit_logs_request_id').on(table.requestId),
    index('idx_audit_logs_entity').on(table.entityType, table.entityId),
    check('chk_audit_logs_outcome', sql`${table.outcome} IN ('success', 'denied', 'failure')`),
  ],
);
