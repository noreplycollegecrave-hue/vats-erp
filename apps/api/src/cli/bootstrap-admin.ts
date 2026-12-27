import { loadRootEnv } from '@vats/config';
import { and, createDatabasePool, eq, schema, withTransaction } from '@vats/database';

import { recordAuditEvent } from '../infrastructure/audit/audit.service.js';
import { digestToken, generateOpaqueToken } from '../modules/auth/crypto/token-crypto.js';

loadRootEnv();

function readArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

async function main(): Promise<void> {
  const companyCode = readArg('--company');
  const displayName = readArg('--name');
  const email = readArg('--email');
  const employeeCode = readArg('--employee-id');
  const roleCode = readArg('--role') ?? 'SUPER_ADMIN';

  if (!companyCode || !displayName || !email || !employeeCode) {
    console.error(
      'Usage: pnpm auth:bootstrap-admin --company <CODE> --name "<Name>" --email <email> --employee-id <EMP_ID> [--role SUPER_ADMIN]',
    );
    process.exit(1);
  }

  const connectionString = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('MIGRATION_DATABASE_URL or DATABASE_URL must be set');
  }

  const pool = createDatabasePool({
    connectionString,
    max: 1,
    applicationName: 'vats-erp-bootstrap-admin',
  });

  const normalizedEmail = email.trim().toLowerCase();
  const normalizedEmpCode = employeeCode.trim().toUpperCase();
  const rawToken = generateOpaqueToken(32);
  const tokenHash = digestToken(rawToken);
  const ttlHours = Number(process.env.ACCOUNT_INVITATION_TTL_HOURS ?? 24);
  const expiresAt = new Date(Date.now() + ttlHours * 3_600_000);

  try {
    const result = await withTransaction(pool, {}, async (tx, client) => {
      const [company] = await tx
        .select()
        .from(schema.companies)
        .where(eq(schema.companies.companyCode, companyCode.trim()))
        .limit(1);

      if (!company) {
        throw new Error(`Company with code "${companyCode}" not found`);
      }

      await client.query(`SELECT set_config('app.current_company_id', $1, true)`, [company.id]);

      // Prevent duplicate initial SUPER_ADMIN
      const existingAdminRole = await tx
        .select()
        .from(schema.roles)
        .where(and(eq(schema.roles.companyId, company.id), eq(schema.roles.roleCode, roleCode)))
        .limit(1);

      const [firstRole] = existingAdminRole;
      let roleId = firstRole?.id;
      if (roleId) {
        const existingAssignments = await tx
          .select()
          .from(schema.userRoleAssignments)
          .where(
            and(
              eq(schema.userRoleAssignments.companyId, company.id),
              eq(schema.userRoleAssignments.roleId, roleId),
            ),
          )
          .limit(1);
        if (existingAssignments.length > 0 && roleCode === 'SUPER_ADMIN') {
          throw new Error(
            `Company "${companyCode}" already has an initial ${roleCode} provisioned.`,
          );
        }
      } else {
        const [newRole] = await tx
          .insert(schema.roles)
          .values({
            companyId: company.id,
            roleCode,
            name: roleCode === 'SUPER_ADMIN' ? 'Super Administrator' : roleCode,
            description: 'Initial bootstrapped administrator role',
            status: 'active',
          })
          .returning({ id: schema.roles.id });
        if (!newRole) throw new Error('Failed to create role');
        roleId = newRole.id;

        const allPerms = await tx.select().from(schema.permissions);
        for (const perm of allPerms) {
          await tx
            .insert(schema.rolePermissions)
            .values({ roleId, permissionId: perm.id })
            .onConflictDoNothing();
        }
      }

      const [existingUser] = await tx
        .select()
        .from(schema.users)
        .where(eq(schema.users.normalizedEmail, normalizedEmail))
        .limit(1);

      let userId = existingUser?.id;
      if (!userId) {
        const [createdUser] = await tx
          .insert(schema.users)
          .values({
            normalizedEmail,
            displayName: displayName.trim(),
            status: 'invited',
            mfaRequired: true,
          })
          .returning({ id: schema.users.id });
        if (!createdUser) throw new Error('Failed to create user');
        userId = createdUser.id;
      }

      const [membership] = await tx
        .insert(schema.companyMemberships)
        .values({
          companyId: company.id,
          userId,
          status: 'inactive',
        })
        .returning({ id: schema.companyMemberships.id });

      if (!membership) throw new Error('Failed to create membership');

      await tx.insert(schema.employeeIdentifiers).values({
        companyId: company.id,
        membershipId: membership.id,
        employeeCode: employeeCode.trim(),
        normalizedEmployeeCode: normalizedEmpCode,
        status: 'active',
      });

      await tx.insert(schema.userRoleAssignments).values({
        companyId: company.id,
        membershipId: membership.id,
        roleId,
        plantId: null,
      });

      await tx.insert(schema.accountInvitations).values({
        userId,
        companyId: company.id,
        membershipId: membership.id,
        invitationTokenHash: tokenHash,
        expiresAt,
      });

      return { companyId: company.id, userId };
    });

    await recordAuditEvent(pool, {
      companyId: result.companyId,
      actorUserId: null,
      actorType: 'system',
      action: 'AUTH_ADMIN_BOOTSTRAPPED',
      entityType: 'user',
      entityId: result.userId,
      requestId: 'cli-bootstrap-admin',
      outcome: 'success',
      safeMetadata: { companyCode, roleCode, employeeCode: normalizedEmpCode },
    });

    const baseUrl = (process.env.APP_BASE_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
    console.warn(`Initial administrator provisioned for ${companyCode}.`);
    console.warn(`Activation URL (single-use, expires in ${ttlHours}h):`);
    console.warn(`${baseUrl}/activate-account?token=${rawToken}`);
  } finally {
    await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error('Bootstrap failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
