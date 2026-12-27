import { loadRootEnv } from '@vats/config';
import { sql } from 'drizzle-orm';

import { createDatabasePool } from '../pool.js';
import {
  branches,
  companies,
  companyMemberships,
  permissions,
  plants,
  rolePermissions,
  roles,
  systemSettings,
  userRoleAssignments,
  users,
} from '../schema/index.js';
import { withTransaction } from '../transaction.js';

loadRootEnv();

const SEED_IDS = {
  companyA: '11111111-1111-4111-8111-111111111101',
  companyB: '11111111-1111-4111-8111-111111111102',
  branchA: '22222222-2222-4222-8222-222222222201',
  branchB: '22222222-2222-4222-8222-222222222202',
  plantA: '33333333-3333-4333-8333-333333333301',
  plantB: '33333333-3333-4333-8333-333333333302',
  userA: '44444444-4444-4444-8444-444444444401',
  userB: '44444444-4444-4444-8444-444444444402',
  membershipA: '55555555-5555-4555-8555-555555555501',
  membershipB: '55555555-5555-4555-8555-555555555502',
  roleA: '66666666-6666-4666-8666-666666666601',
  roleB: '66666666-6666-4666-8666-666666666602',
} as const;

const SEED_PERMISSIONS = [
  { code: 'users.read', module: 'identity', action: 'read', description: 'Read user directory' },
  { code: 'users.create', module: 'identity', action: 'create', description: 'Create users' },
  { code: 'users.update', module: 'identity', action: 'update', description: 'Update users' },
  { code: 'roles.manage', module: 'identity', action: 'manage', description: 'Manage roles' },
  { code: 'inventory.read', module: 'inventory', action: 'read', description: 'Read inventory' },
  { code: 'inventory.issue', module: 'inventory', action: 'issue', description: 'Issue inventory' },
  {
    code: 'purchase.create',
    module: 'procurement',
    action: 'create',
    description: 'Create purchase orders',
  },
  {
    code: 'purchase.approve',
    module: 'procurement',
    action: 'approve',
    description: 'Approve purchase orders',
  },
  { code: 'finance.read', module: 'finance', action: 'read', description: 'Read finance records' },
  {
    code: 'finance.approve',
    module: 'finance',
    action: 'approve',
    description: 'Approve finance transactions',
  },
  { code: 'reports.export', module: 'reporting', action: 'export', description: 'Export reports' },
  { code: 'audit.read', module: 'audit', action: 'read', description: 'Read audit logs' },
  {
    code: 'system.diagnostics.read',
    module: 'system',
    action: 'read',
    description: 'Read system diagnostics',
  },
] as const;

async function runSeed(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Development seed script must never run in production.');
  }

  const connectionString = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('MIGRATION_DATABASE_URL or DATABASE_URL must be set');
  }

  const pool = createDatabasePool({
    connectionString,
    max: 1,
    applicationName: 'vats-erp-seeder',
  });

  try {
    const insertedPermissions = await withTransaction(pool, {}, async (tx) => {
      await tx
        .insert(users)
        .values([
          {
            id: SEED_IDS.userA,
            normalizedEmail: 'dev.operator.a@example.test',
            displayName: 'Synthetic Operator A',
            status: 'active',
          },
          {
            id: SEED_IDS.userB,
            normalizedEmail: 'dev.operator.b@example.test',
            displayName: 'Synthetic Operator B',
            status: 'active',
          },
        ])
        .onConflictDoNothing();

      await tx
        .insert(permissions)
        .values(
          SEED_PERMISSIONS.map((p) => ({
            permissionCode: p.code,
            module: p.module,
            action: p.action,
            description: p.description,
          })),
        )
        .onConflictDoNothing();

      return tx
        .select()
        .from(permissions)
        .where(sql`${permissions.permissionCode} IN ('inventory.read', 'audit.read')`);
    });

    const seedCompanyScope = async (opts: {
      companyId: string;
      companyCode: string;
      legalName: string;
      displayName: string;
      branchId: string;
      branchCode: string;
      branchName: string;
      plantId: string;
      plantCode: string;
      plantName: string;
      userId: string;
      membershipId: string;
      roleId: string;
    }) => {
      await withTransaction(
        pool,
        { tenantContext: { companyId: opts.companyId, actorUserId: opts.userId } },
        async (tx) => {
          await tx
            .insert(companies)
            .values({
              id: opts.companyId,
              companyCode: opts.companyCode,
              legalName: opts.legalName,
              displayName: opts.displayName,
              status: 'active',
            })
            .onConflictDoNothing();

          await tx
            .insert(branches)
            .values({
              id: opts.branchId,
              companyId: opts.companyId,
              branchCode: opts.branchCode,
              name: opts.branchName,
              status: 'active',
            })
            .onConflictDoNothing();

          await tx
            .insert(plants)
            .values({
              id: opts.plantId,
              companyId: opts.companyId,
              branchId: opts.branchId,
              plantCode: opts.plantCode,
              name: opts.plantName,
              status: 'active',
            })
            .onConflictDoNothing();

          await tx
            .insert(companyMemberships)
            .values({
              id: opts.membershipId,
              companyId: opts.companyId,
              userId: opts.userId,
              status: 'active',
            })
            .onConflictDoNothing();

          await tx
            .insert(roles)
            .values({
              id: opts.roleId,
              companyId: opts.companyId,
              roleCode: 'DEV_PLANT_AUDITOR',
              name: 'Development Plant Auditor',
              description: `Synthetic Phase 1 test role for ${opts.displayName}`,
              status: 'active',
            })
            .onConflictDoNothing();

          for (const perm of insertedPermissions) {
            await tx
              .insert(rolePermissions)
              .values({ roleId: opts.roleId, permissionId: perm.id })
              .onConflictDoNothing();
          }

          await tx
            .insert(userRoleAssignments)
            .values({
              companyId: opts.companyId,
              membershipId: opts.membershipId,
              roleId: opts.roleId,
              plantId: opts.plantId,
            })
            .onConflictDoNothing();

          await tx
            .insert(systemSettings)
            .values({
              companyId: opts.companyId,
              settingKey: 'timezone',
              settingValue: { displayTimezone: 'Asia/Kolkata' },
            })
            .onConflictDoNothing();
        },
      );
    };

    await seedCompanyScope({
      companyId: SEED_IDS.companyA,
      companyCode: 'DEV-CO-A',
      legalName: 'Development Company A Private Limited',
      displayName: 'Development Company A',
      branchId: SEED_IDS.branchA,
      branchCode: 'BR-A-01',
      branchName: 'Dev Branch A',
      plantId: SEED_IDS.plantA,
      plantCode: 'PLT-A-01',
      plantName: 'Test Plant A',
      userId: SEED_IDS.userA,
      membershipId: SEED_IDS.membershipA,
      roleId: SEED_IDS.roleA,
    });

    await seedCompanyScope({
      companyId: SEED_IDS.companyB,
      companyCode: 'DEV-CO-B',
      legalName: 'Development Company B Private Limited',
      displayName: 'Development Company B',
      branchId: SEED_IDS.branchB,
      branchCode: 'BR-B-01',
      branchName: 'Dev Branch B',
      plantId: SEED_IDS.plantB,
      plantCode: 'PLT-B-01',
      plantName: 'Test Plant B',
      userId: SEED_IDS.userB,
      membershipId: SEED_IDS.membershipB,
      roleId: SEED_IDS.roleB,
    });

    console.warn('Idempotent development seed completed successfully.');
  } finally {
    await pool.end();
  }
}

runSeed().catch((error: unknown) => {
  console.error('Seed failed:', error);
  process.exit(1);
});
