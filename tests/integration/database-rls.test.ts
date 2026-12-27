import crypto from 'node:crypto';

import { eq, schema, withTransaction } from '@vats/database';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestPool, getTestDatabaseUrls } from './helpers/test-db.js';

import type { Pool } from 'pg';

async function expectPgErrorCode(promise: Promise<unknown>, expectedCode: string): Promise<void> {
  try {
    await promise;
    throw new Error(`Expected PostgreSQL error ${expectedCode}, but query succeeded`);
  } catch (error) {
    const pgErr =
      typeof error === 'object' && error !== null && 'cause' in error && error.cause
        ? (error.cause as { code?: string })
        : (error as { code?: string });
    expect(pgErr.code).toBe(expectedCode);
  }
}

describe('PostgreSQL Foundation, Constraints, RLS Tenant Isolation, and Audit Logs', () => {
  let migratorPool: Pool;
  let apiPool: Pool;

  const companyA = crypto.randomUUID();
  const companyB = crypto.randomUUID();
  const branchA = crypto.randomUUID();
  const branchB = crypto.randomUUID();
  const plantA = crypto.randomUUID();
  const plantB = crypto.randomUUID();
  const userA = crypto.randomUUID();
  const userB = crypto.randomUUID();
  const membershipA = crypto.randomUUID();
  const membershipB = crypto.randomUUID();
  const roleA = crypto.randomUUID();
  const roleB = crypto.randomUUID();

  beforeAll(async () => {
    const urls = getTestDatabaseUrls();
    migratorPool = createTestPool(urls.migratorUrl, 3);
    apiPool = createTestPool(urls.apiUrl, 3);

    // Seed two isolated synthetic companies using migratorPool with explicit tenantContext
    await withTransaction(migratorPool, {}, async (tx) => {
      await tx.insert(schema.users).values([
        {
          id: userA,
          normalizedEmail: `user.a.${companyA.slice(0, 8)}@example.test`,
          displayName: 'Test User A',
          status: 'active',
        },
        {
          id: userB,
          normalizedEmail: `user.b.${companyB.slice(0, 8)}@example.test`,
          displayName: 'Test User B',
          status: 'active',
        },
      ]);
    });

    const setupTenant = async (opts: {
      companyId: string;
      code: string;
      branchId: string;
      plantId: string;
      userId: string;
      membershipId: string;
      roleId: string;
    }) => {
      await withTransaction(
        migratorPool,
        { tenantContext: { companyId: opts.companyId, actorUserId: opts.userId } },
        async (tx) => {
          await tx.insert(schema.companies).values({
            id: opts.companyId,
            companyCode: opts.code,
            legalName: `Legal ${opts.code}`,
            displayName: `Display ${opts.code}`,
            status: 'active',
          });
          await tx.insert(schema.branches).values({
            id: opts.branchId,
            companyId: opts.companyId,
            branchCode: `BR-${opts.code}`,
            name: `Branch ${opts.code}`,
            status: 'active',
          });
          await tx.insert(schema.plants).values({
            id: opts.plantId,
            companyId: opts.companyId,
            branchId: opts.branchId,
            plantCode: `PLT-${opts.code}`,
            name: `Plant ${opts.code}`,
            status: 'active',
          });
          await tx.insert(schema.companyMemberships).values({
            id: opts.membershipId,
            companyId: opts.companyId,
            userId: opts.userId,
            status: 'active',
          });
          await tx.insert(schema.roles).values({
            id: opts.roleId,
            companyId: opts.companyId,
            roleCode: `ROLE_${opts.code}`,
            name: `Role ${opts.code}`,
            status: 'active',
          });
        },
      );
    };

    await setupTenant({
      companyId: companyA,
      code: `CA-${companyA.slice(0, 6)}`,
      branchId: branchA,
      plantId: plantA,
      userId: userA,
      membershipId: membershipA,
      roleId: roleA,
    });
    await setupTenant({
      companyId: companyB,
      code: `CB-${companyB.slice(0, 6)}`,
      branchId: branchB,
      plantId: plantB,
      userId: userB,
      membershipId: membershipB,
      roleId: roleB,
    });
  });

  afterAll(async () => {
    await apiPool.end();
    await migratorPool.end();
  });

  it('verifies restricted api role has no superuser or bypassrls privileges', async () => {
    const res = await apiPool.query<{ rolsuper: boolean; rolbypassrls: boolean }>(
      `SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`,
    );
    expect(res.rows[0]?.rolsuper).toBe(false);
    expect(res.rows[0]?.rolbypassrls).toBe(false);
  });

  it('fails closed when tenant context is missing', async () => {
    const rows = await withTransaction(apiPool, {}, (tx) => tx.select().from(schema.plants));
    expect(rows).toHaveLength(0);

    await expectPgErrorCode(
      withTransaction(apiPool, {}, async (tx) => {
        await tx.insert(schema.branches).values({
          companyId: companyA,
          branchCode: 'FAIL-CLOSED',
          name: 'Should Fail',
          status: 'active',
        });
      }),
      '42501',
    );
  });

  it('isolates SELECT, INSERT, UPDATE, and DELETE between Company A and Company B', async () => {
    // Company A can see only Plant A
    const plantsForA = await withTransaction(
      apiPool,
      { tenantContext: { companyId: companyA, actorUserId: userA } },
      (tx) => tx.select().from(schema.plants),
    );
    expect(plantsForA).toHaveLength(1);
    expect(plantsForA[0]?.id).toBe(plantA);

    // Company A cannot INSERT a record for Company B
    await expectPgErrorCode(
      withTransaction(
        apiPool,
        { tenantContext: { companyId: companyA, actorUserId: userA } },
        async (tx) => {
          await tx.insert(schema.systemSettings).values({
            companyId: companyB,
            settingKey: 'cross_tenant_attempt',
            settingValue: { blocked: true },
          });
        },
      ),
      '42501',
    );

    // Company A cannot UPDATE or DELETE Company B's plant
    const updatedB = await withTransaction(
      apiPool,
      { tenantContext: { companyId: companyA, actorUserId: userA } },
      (tx) =>
        tx
          .update(schema.plants)
          .set({ name: 'Tampered' })
          .where(eq(schema.plants.id, plantB))
          .returning({ id: schema.plants.id }),
    );
    expect(updatedB).toHaveLength(0);

    const deletedB = await withTransaction(
      apiPool,
      { tenantContext: { companyId: companyA, actorUserId: userA } },
      (tx) =>
        tx
          .delete(schema.plants)
          .where(eq(schema.plants.id, plantB))
          .returning({ id: schema.plants.id }),
    );
    expect(deletedB).toHaveLength(0);
  });

  it('does not leak tenant context between pooled connections', async () => {
    const singleConnPool = createTestPool(getTestDatabaseUrls().apiUrl, 1);
    try {
      await withTransaction(
        singleConnPool,
        { tenantContext: { companyId: companyA, actorUserId: userA } },
        async (tx) => {
          const rows = await tx.select().from(schema.companies);
          expect(rows.map((r) => r.id)).toEqual([companyA]);
        },
      );

      // Next transaction on the SAME physical connection without tenantContext must see 0 rows
      const rowsAfter = await withTransaction(singleConnPool, {}, (tx) =>
        tx.select().from(schema.companies),
      );
      expect(rowsAfter).toHaveLength(0);

      // Failed transaction must also never leave tenantContext attached to the reused connection
      await expect(
        withTransaction(
          singleConnPool,
          { tenantContext: { companyId: companyA, actorUserId: userA } },
          () => {
            throw new Error('Simulated failure after setting tenant context');
          },
        ),
      ).rejects.toThrow(/Simulated failure/);

      const rowsAfterFailure = await withTransaction(singleConnPool, {}, (tx) =>
        tx.select().from(schema.companies),
      );
      expect(rowsAfterFailure).toHaveLength(0);
    } finally {
      await singleConnPool.end();
    }
  });

  it('isolates concurrent transactions from Company A and Company B', async () => {
    const [resA, resB] = await Promise.all([
      withTransaction(
        apiPool,
        { tenantContext: { companyId: companyA, actorUserId: userA } },
        (tx) => tx.select().from(schema.plants),
      ),
      withTransaction(
        apiPool,
        { tenantContext: { companyId: companyB, actorUserId: userB } },
        (tx) => tx.select().from(schema.plants),
      ),
    ]);

    expect(resA).toHaveLength(1);
    expect(resA[0]?.id).toBe(plantA);
    expect(resB).toHaveLength(1);
    expect(resB[0]?.id).toBe(plantB);
  });

  it('restricts vats_worker from accessing core and identity ERP tables', async () => {
    const workerPool = createTestPool(getTestDatabaseUrls().workerUrl, 1);
    try {
      await expect(workerPool.query('SELECT id FROM core.companies')).rejects.toThrow(
        /permission denied/i,
      );
      await expect(workerPool.query('SELECT id FROM identity.users')).rejects.toThrow(
        /permission denied/i,
      );
    } finally {
      await workerPool.end();
    }
  });

  it('prevents cross-company plant or role assignment via composite foreign keys', async () => {
    await expect(
      withTransaction(
        apiPool,
        { tenantContext: { companyId: companyA, actorUserId: userA } },
        async (tx) => {
          await tx.insert(schema.userRoleAssignments).values({
            companyId: companyA,
            membershipId: membershipA,
            roleId: roleA,
            plantId: plantB, // Plant belongs to Company B!
          });
        },
      ),
    ).rejects.toThrow();
  });

  it('rolls back transaction atomically on error', async () => {
    const testKey = `rollback-key-${crypto.randomUUID()}`;
    await expect(
      withTransaction(
        apiPool,
        { tenantContext: { companyId: companyA, actorUserId: userA } },
        async (tx) => {
          await tx.insert(schema.systemSettings).values({
            companyId: companyA,
            settingKey: testKey,
            settingValue: { test: true },
          });
          throw new Error('Intentional rollback trigger');
        },
      ),
    ).rejects.toThrow(/Intentional rollback trigger/);

    const found = await withTransaction(
      apiPool,
      { tenantContext: { companyId: companyA, actorUserId: userA } },
      (tx) =>
        tx
          .select()
          .from(schema.systemSettings)
          .where(eq(schema.systemSettings.settingKey, testKey)),
    );
    expect(found).toHaveLength(0);
  });

  it('enforces append-only audit logs for runtime roles (INSERT/SELECT allowed, UPDATE/DELETE denied)', async () => {
    const insertedId = await withTransaction(
      apiPool,
      { tenantContext: { companyId: companyA, actorUserId: userA } },
      async (tx) => {
        const [row] = await tx
          .insert(schema.auditLogs)
          .values({
            companyId: companyA,
            actorUserId: userA,
            action: 'test.audit.write',
            entityType: 'plant',
            entityId: plantA,
            requestId: 'req-audit-1',
            outcome: 'success',
            safeMetadata: { test: true },
          })
          .returning({ id: schema.auditLogs.id });
        return row!.id;
      },
    );

    expect(insertedId).toBeTruthy();

    await expectPgErrorCode(
      withTransaction(
        apiPool,
        { tenantContext: { companyId: companyA, actorUserId: userA } },
        async (tx) => {
          await tx
            .update(schema.auditLogs)
            .set({ outcome: 'denied' })
            .where(eq(schema.auditLogs.id, insertedId));
        },
      ),
      '42501',
    );

    await expectPgErrorCode(
      withTransaction(
        apiPool,
        { tenantContext: { companyId: companyA, actorUserId: userA } },
        async (tx) => {
          await tx.delete(schema.auditLogs).where(eq(schema.auditLogs.id, insertedId));
        },
      ),
      '42501',
    );
  });
});
