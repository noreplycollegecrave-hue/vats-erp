import { loadRootEnv } from '@vats/config';
import { and, createDatabasePool, eq, schema, withTransaction } from '@vats/database';

import { hashPassword } from '../modules/auth/password/password.service.js';

loadRootEnv();

const DEV_CO_A = '11111111-1111-4111-8111-111111111101';
const DEV_CO_B = '11111111-1111-4111-8111-111111111102';
const USER_A = '44444444-4444-4444-8444-444444444401';
const USER_B = '44444444-4444-4444-8444-444444444402';
const MEM_A = '55555555-5555-4555-8555-555555555501';
const MEM_B = '55555555-5555-4555-8555-555555555502';

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('auth:seed:dev is forbidden in production.');
  }

  const connectionString = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('MIGRATION_DATABASE_URL or DATABASE_URL must be set');
  }

  const pool = createDatabasePool({
    connectionString,
    max: 1,
    applicationName: 'vats-erp-auth-seed-dev',
  });

  const devPassphrase = 'vats-dev-operator-passphrase-2026';
  const passwordHash = await hashPassword(devPassphrase, {
    memoryCostKiB: 19456,
    iterations: 2,
    parallelism: 1,
  });

  try {
    await withTransaction(pool, {}, async (tx, client) => {
      for (const userId of [USER_A, USER_B]) {
        await tx
          .update(schema.users)
          .set({ status: 'active', emailVerifiedAt: new Date(), updatedAt: new Date() })
          .where(eq(schema.users.id, userId));

        await tx
          .insert(schema.userCredentials)
          .values({
            userId,
            passwordHash,
            mustChangePassword: false,
            credentialVersion: 1,
          })
          .onConflictDoNothing();
      }

      // Employee identifier for Operator A in DEV-CO-A
      await client.query(`SELECT set_config('app.current_company_id', $1, true)`, [DEV_CO_A]);
      await tx
        .insert(schema.employeeIdentifiers)
        .values({
          companyId: DEV_CO_A,
          membershipId: MEM_A,
          employeeCode: 'EMP-A-001',
          normalizedEmployeeCode: 'EMP-A-001',
          status: 'active',
        })
        .onConflictDoNothing();

      // Grant Operator A a second membership in DEV-CO-B for multi-company dev testing
      await client.query(`SELECT set_config('app.current_company_id', $1, true)`, [DEV_CO_B]);
      const [existingMulti] = await tx
        .select()
        .from(schema.companyMemberships)
        .where(
          and(
            eq(schema.companyMemberships.companyId, DEV_CO_B),
            eq(schema.companyMemberships.userId, USER_A),
          ),
        )
        .limit(1);

      if (!existingMulti) {
        const [mem] = await tx
          .insert(schema.companyMemberships)
          .values({
            companyId: DEV_CO_B,
            userId: USER_A,
            status: 'active',
          })
          .returning({ id: schema.companyMemberships.id });

        if (!mem) throw new Error('Failed to create multi-company membership');
        await tx
          .insert(schema.employeeIdentifiers)
          .values({
            companyId: DEV_CO_B,
            membershipId: mem.id,
            employeeCode: 'EMP-B-MULTI',
            normalizedEmployeeCode: 'EMP-B-MULTI',
            status: 'active',
          })
          .onConflictDoNothing();
      }

      await tx
        .insert(schema.employeeIdentifiers)
        .values({
          companyId: DEV_CO_B,
          membershipId: MEM_B,
          employeeCode: 'EMP-B-001',
          normalizedEmployeeCode: 'EMP-B-001',
          status: 'active',
        })
        .onConflictDoNothing();
    });

    console.warn('Development auth fixtures seeded successfully.');
  } finally {
    await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error('auth:seed:dev failed:', err);
  process.exit(1);
});
