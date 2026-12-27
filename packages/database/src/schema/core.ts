import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  jsonb,
  pgSchema,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const coreSchema = pgSchema('core');

export const companies = coreSchema.table(
  'companies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyCode: text('company_code').notNull(),
    legalName: text('legal_name').notNull(),
    displayName: text('display_name').notNull(),
    status: text('status').notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_core_companies_company_code').on(table.companyCode),
    check('chk_core_companies_status', sql`${table.status} IN ('active', 'inactive')`),
  ],
);

export const branches = coreSchema.table(
  'branches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'restrict' }),
    branchCode: text('branch_code').notNull(),
    name: text('name').notNull(),
    status: text('status').notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    unique('uq_core_branches_company_id_id').on(table.companyId, table.id),
    uniqueIndex('uq_core_branches_company_branch_code').on(table.companyId, table.branchCode),
    index('idx_core_branches_company_id').on(table.companyId),
    check('chk_core_branches_status', sql`${table.status} IN ('active', 'inactive')`),
  ],
);

export const plants = coreSchema.table(
  'plants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'restrict' }),
    branchId: uuid('branch_id'),
    plantCode: text('plant_code').notNull(),
    name: text('name').notNull(),
    status: text('status').notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    unique('uq_core_plants_company_id_id').on(table.companyId, table.id),
    uniqueIndex('uq_core_plants_company_plant_code').on(table.companyId, table.plantCode),
    index('idx_core_plants_company_id').on(table.companyId),
    foreignKey({
      columns: [table.companyId, table.branchId],
      foreignColumns: [branches.companyId, branches.id],
      name: 'fk_core_plants_company_branch',
    }).onDelete('restrict'),
    check('chk_core_plants_status', sql`${table.status} IN ('active', 'inactive')`),
  ],
);

export const systemSettings = coreSchema.table(
  'system_settings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'restrict' }),
    settingKey: text('setting_key').notNull(),
    settingValue: jsonb('setting_value').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_core_system_settings_company_key').on(table.companyId, table.settingKey),
    index('idx_core_system_settings_company_id').on(table.companyId),
  ],
);
