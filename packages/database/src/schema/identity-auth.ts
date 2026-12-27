import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { companies } from './core.js';
import { companyMemberships, identitySchema, users } from './identity.js';

export const employeeIdentifiers = identitySchema.table(
  'employee_identifiers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'restrict' }),
    membershipId: uuid('membership_id').notNull(),
    employeeCode: text('employee_code').notNull(),
    normalizedEmployeeCode: text('normalized_employee_code').notNull(),
    status: text('status').notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      columns: [table.companyId, table.membershipId],
      foreignColumns: [companyMemberships.companyId, companyMemberships.id],
      name: 'fk_identity_emp_id_company_membership',
    }).onDelete('restrict'),
    uniqueIndex('uq_identity_emp_id_company_code').on(
      table.companyId,
      table.normalizedEmployeeCode,
    ),
    uniqueIndex('uq_identity_emp_id_membership').on(table.membershipId),
    check('chk_identity_emp_id_status', sql`${table.status} IN ('active', 'inactive')`),
  ],
);

export const userCredentials = identitySchema.table(
  'user_credentials',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    passwordHash: text('password_hash').notNull(),
    passwordChangedAt: timestamp('password_changed_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    mustChangePassword: boolean('must_change_password').notNull().default(false),
    credentialVersion: integer('credential_version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_identity_user_credentials_user_id').on(table.userId),
    check('chk_identity_user_credentials_version', sql`${table.credentialVersion} >= 1`),
  ],
);

export const sessions = identitySchema.table(
  'sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    activeCompanyId: uuid('active_company_id').references(() => companies.id, {
      onDelete: 'restrict',
    }),
    sessionTokenHash: text('session_token_hash').notNull(),
    csrfTokenHash: text('csrf_token_hash').notNull(),
    authenticationLevel: text('authentication_level').notNull().default('password'),
    credentialVersion: integer('credential_version').notNull().default(1),
    deviceLabel: text('device_label').notNull().default('Unknown Device'),
    browserFamily: text('browser_family').notNull().default('Unknown Browser'),
    operatingSystem: text('operating_system').notNull().default('Unknown OS'),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    authenticatedAt: timestamp('authenticated_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    lastActivityAt: timestamp('last_activity_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    idleExpiresAt: timestamp('idle_expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    absoluteExpiresAt: timestamp('absolute_expires_at', {
      withTimezone: true,
      mode: 'date',
    }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'date' }),
    revocationReason: text('revocation_reason'),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_identity_sessions_token_hash').on(table.sessionTokenHash),
    index('idx_identity_sessions_user_active').on(table.userId, table.revokedAt),
    index('idx_identity_sessions_expires').on(table.absoluteExpiresAt),
    check(
      'chk_identity_sessions_auth_level',
      sql`${table.authenticationLevel} IN ('partial_company_select', 'password', 'mfa')`,
    ),
  ],
);

export const loginAttempts = identitySchema.table(
  'login_attempts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    companyId: uuid('company_id').references(() => companies.id, { onDelete: 'set null' }),
    identifierReference: text('identifier_reference').notNull(),
    ipReference: text('ip_reference').notNull(),
    outcome: text('outcome').notNull(),
    failureCategory: text('failure_category'),
    requestId: text('request_id').notNull(),
    attemptedAt: timestamp('attempted_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('idx_identity_login_attempts_user_time').on(table.userId, table.attemptedAt),
    index('idx_identity_login_attempts_ip_time').on(table.ipReference, table.attemptedAt),
    check(
      'chk_identity_login_attempts_outcome',
      sql`${table.outcome} IN ('success', 'failure', 'restricted')`,
    ),
  ],
);

export const passwordResetTokens = identitySchema.table(
  'password_reset_tokens',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true, mode: 'date' }),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_identity_pwd_reset_token_hash').on(table.tokenHash),
    index('idx_identity_pwd_reset_user_id').on(table.userId),
  ],
);

export const accountInvitations = identitySchema.table(
  'account_invitations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    companyId: uuid('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'restrict' }),
    membershipId: uuid('membership_id').notNull(),
    invitationTokenHash: text('invitation_token_hash').notNull(),
    invitedBy: uuid('invited_by').references(() => users.id, { onDelete: 'set null' }),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true, mode: 'date' }),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      columns: [table.companyId, table.membershipId],
      foreignColumns: [companyMemberships.companyId, companyMemberships.id],
      name: 'fk_identity_invitations_company_membership',
    }).onDelete('restrict'),
    uniqueIndex('uq_identity_invitations_token_hash').on(table.invitationTokenHash),
    index('idx_identity_invitations_user_company').on(table.userId, table.companyId),
  ],
);

export const mfaFactors = identitySchema.table(
  'mfa_factors',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    factorType: text('factor_type').notNull().default('totp'),
    encryptedSecret: text('encrypted_secret').notNull(),
    encryptionKeyVersion: integer('encryption_key_version').notNull().default(1),
    status: text('status').notNull().default('pending'),
    verifiedAt: timestamp('verified_at', { withTimezone: true, mode: 'date' }),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true, mode: 'date' }),
    lastAcceptedTimeStep: integer('last_accepted_time_step'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_identity_mfa_factors_user_status').on(table.userId, table.status),
    check('chk_identity_mfa_factors_type', sql`${table.factorType} IN ('totp')`),
    check(
      'chk_identity_mfa_factors_status',
      sql`${table.status} IN ('pending', 'active', 'disabled')`,
    ),
  ],
);

export const mfaRecoveryCodes = identitySchema.table(
  'mfa_recovery_codes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    codeHash: text('code_hash').notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [index('idx_identity_mfa_recovery_user_id').on(table.userId)],
);

export const authenticationChallenges = identitySchema.table(
  'authentication_challenges',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    challengeType: text('challenge_type').notNull(),
    challengeTokenHash: text('challenge_token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true, mode: 'date' }),
    attemptCount: integer('attempt_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_identity_auth_challenges_token_hash').on(table.challengeTokenHash),
    index('idx_identity_auth_challenges_user_type').on(table.userId, table.challengeType),
    check(
      'chk_identity_auth_challenges_type',
      sql`${table.challengeType} IN ('mfa_login', 'mfa_setup', 'reauth', 'company_select')`,
    ),
  ],
);

export const securityEvents = identitySchema.table(
  'security_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    companyId: uuid('company_id').references(() => companies.id, { onDelete: 'set null' }),
    eventType: text('event_type').notNull(),
    severity: text('severity').notNull().default('info'),
    requestId: text('request_id').notNull(),
    safeMetadata: jsonb('safe_metadata').notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_identity_security_events_user_time').on(table.userId, table.createdAt),
    index('idx_identity_security_events_company_time').on(table.companyId, table.createdAt),
    check(
      'chk_identity_security_events_severity',
      sql`${table.severity} IN ('info', 'warning', 'high')`,
    ),
  ],
);
