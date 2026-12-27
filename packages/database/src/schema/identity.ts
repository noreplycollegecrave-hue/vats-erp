import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgSchema,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { companies, plants } from './core.js';

export const identitySchema = pgSchema('identity');

export const users = identitySchema.table(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    normalizedEmail: text('normalized_email').notNull(),
    displayName: text('display_name').notNull(),
    status: text('status').notNull().default('active'),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true, mode: 'date' }),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true, mode: 'date' }),
    lockedUntil: timestamp('locked_until', { withTimezone: true, mode: 'date' }),
    failedLoginAttempts: integer('failed_login_attempts').notNull().default(0),
    credentialsUpdatedAt: timestamp('credentials_updated_at', { withTimezone: true, mode: 'date' }),
    mfaRequired: boolean('mfa_required').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_identity_users_normalized_email').on(table.normalizedEmail),
    check(
      'chk_identity_users_status',
      sql`${table.status} IN ('invited', 'active', 'inactive', 'suspended', 'disabled')`,
    ),
  ],
);

export const companyMemberships = identitySchema.table(
  'company_memberships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'restrict' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    status: text('status').notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    unique('uq_identity_memberships_company_id_id').on(table.companyId, table.id),
    uniqueIndex('uq_identity_memberships_company_user').on(table.companyId, table.userId),
    index('idx_identity_memberships_user_id').on(table.userId),
    check(
      'chk_identity_memberships_status',
      sql`${table.status} IN ('active', 'inactive', 'suspended')`,
    ),
  ],
);

export const roles = identitySchema.table(
  'roles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'restrict' }),
    roleCode: text('role_code').notNull(),
    name: text('name').notNull(),
    description: text('description'),
    status: text('status').notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    unique('uq_identity_roles_company_id_id').on(table.companyId, table.id),
    uniqueIndex('uq_identity_roles_company_role_code').on(table.companyId, table.roleCode),
    index('idx_identity_roles_company_id').on(table.companyId),
    check('chk_identity_roles_status', sql`${table.status} IN ('active', 'inactive')`),
  ],
);

export const permissions = identitySchema.table(
  'permissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    permissionCode: text('permission_code').notNull(),
    module: text('module').notNull(),
    action: text('action').notNull(),
    description: text('description'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_identity_permissions_code').on(table.permissionCode),
    index('idx_identity_permissions_module').on(table.module),
  ],
);

export const rolePermissions = identitySchema.table(
  'role_permissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    permissionId: uuid('permission_id')
      .notNull()
      .references(() => permissions.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_identity_role_permissions_role_perm').on(table.roleId, table.permissionId),
    index('idx_identity_role_permissions_permission_id').on(table.permissionId),
  ],
);

export const userRoleAssignments = identitySchema.table(
  'user_role_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'restrict' }),
    membershipId: uuid('membership_id').notNull(),
    roleId: uuid('role_id').notNull(),
    plantId: uuid('plant_id'),
    validFrom: timestamp('valid_from', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    validUntil: timestamp('valid_until', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      columns: [table.companyId, table.membershipId],
      foreignColumns: [companyMemberships.companyId, companyMemberships.id],
      name: 'fk_identity_ura_company_membership',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.companyId, table.roleId],
      foreignColumns: [roles.companyId, roles.id],
      name: 'fk_identity_ura_company_role',
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.companyId, table.plantId],
      foreignColumns: [plants.companyId, plants.id],
      name: 'fk_identity_ura_company_plant',
    }).onDelete('restrict'),
    uniqueIndex('uq_identity_ura_company_scope_null_plant')
      .on(table.companyId, table.membershipId, table.roleId)
      .where(sql`${table.plantId} IS NULL`),
    uniqueIndex('uq_identity_ura_company_scope_plant')
      .on(table.companyId, table.membershipId, table.roleId, table.plantId)
      .where(sql`${table.plantId} IS NOT NULL`),
    index('idx_identity_ura_membership_id').on(table.membershipId),
    check(
      'chk_identity_ura_validity_period',
      sql`${table.validUntil} IS NULL OR ${table.validUntil} > ${table.validFrom}`,
    ),
  ],
);
