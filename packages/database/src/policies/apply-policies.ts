import type { PoolClient } from 'pg';

export const RLS_AND_GRANTS_SQL = `
-- Ensure reserved future schemas exist
CREATE SCHEMA IF NOT EXISTS sales;
CREATE SCHEMA IF NOT EXISTS engineering;
CREATE SCHEMA IF NOT EXISTS procurement;
CREATE SCHEMA IF NOT EXISTS inventory;
CREATE SCHEMA IF NOT EXISTS manufacturing;
CREATE SCHEMA IF NOT EXISTS quality;
CREATE SCHEMA IF NOT EXISTS logistics;
CREATE SCHEMA IF NOT EXISTS finance;
CREATE SCHEMA IF NOT EXISTS hrms;
CREATE SCHEMA IF NOT EXISTS pgboss;

-- Helper function for fail-closed tenant UUID resolution
CREATE OR REPLACE FUNCTION core.current_company_id() RETURNS uuid
LANGUAGE sql STABLE
AS $$
  SELECT NULLIF(current_setting('app.current_company_id', true), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION core.current_actor_user_id() RETURNS uuid
LANGUAGE sql STABLE
AS $$
  SELECT NULLIF(current_setting('app.current_actor_user_id', true), '')::uuid;
$$;

-- Enable RLS on tenant-scoped tables (enforced for all non-owner runtime roles; NO FORCE allows vats_owner pg_dump backups)
ALTER TABLE core.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.companies NO FORCE ROW LEVEL SECURITY;

ALTER TABLE core.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.branches NO FORCE ROW LEVEL SECURITY;

ALTER TABLE core.plants ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.plants NO FORCE ROW LEVEL SECURITY;

ALTER TABLE core.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.system_settings NO FORCE ROW LEVEL SECURITY;

ALTER TABLE identity.company_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.company_memberships NO FORCE ROW LEVEL SECURITY;

ALTER TABLE identity.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.roles NO FORCE ROW LEVEL SECURITY;

ALTER TABLE identity.user_role_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.user_role_assignments NO FORCE ROW LEVEL SECURITY;

ALTER TABLE audit.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit.audit_logs NO FORCE ROW LEVEL SECURITY;

-- Policies: core.companies
DROP POLICY IF EXISTS p_tenant_isolation_companies ON core.companies;
CREATE POLICY p_tenant_isolation_companies ON core.companies
  USING (id = core.current_company_id())
  WITH CHECK (id = core.current_company_id());

-- Policies: core.branches
DROP POLICY IF EXISTS p_tenant_isolation_branches ON core.branches;
CREATE POLICY p_tenant_isolation_branches ON core.branches
  USING (company_id = core.current_company_id())
  WITH CHECK (company_id = core.current_company_id());

-- Policies: core.plants
DROP POLICY IF EXISTS p_tenant_isolation_plants ON core.plants;
CREATE POLICY p_tenant_isolation_plants ON core.plants
  USING (company_id = core.current_company_id())
  WITH CHECK (company_id = core.current_company_id());

-- Policies: core.system_settings
DROP POLICY IF EXISTS p_tenant_isolation_system_settings ON core.system_settings;
CREATE POLICY p_tenant_isolation_system_settings ON core.system_settings
  USING (company_id = core.current_company_id())
  WITH CHECK (company_id = core.current_company_id());

-- Policies: identity.company_memberships
DROP POLICY IF EXISTS p_tenant_isolation_memberships ON identity.company_memberships;
CREATE POLICY p_tenant_isolation_memberships ON identity.company_memberships
  USING (company_id = core.current_company_id())
  WITH CHECK (company_id = core.current_company_id());

-- Policies: identity.roles
DROP POLICY IF EXISTS p_tenant_isolation_roles ON identity.roles;
CREATE POLICY p_tenant_isolation_roles ON identity.roles
  USING (company_id = core.current_company_id())
  WITH CHECK (company_id = core.current_company_id());

-- Policies: identity.user_role_assignments
DROP POLICY IF EXISTS p_tenant_isolation_ura ON identity.user_role_assignments;
CREATE POLICY p_tenant_isolation_ura ON identity.user_role_assignments
  USING (company_id = core.current_company_id())
  WITH CHECK (company_id = core.current_company_id());

-- Policies: audit.audit_logs (append-only for runtime roles; tenant-scoped read)
DROP POLICY IF EXISTS p_audit_logs_select ON audit.audit_logs;
CREATE POLICY p_audit_logs_select ON audit.audit_logs
  FOR SELECT
  USING (company_id = core.current_company_id());

DROP POLICY IF EXISTS p_audit_logs_insert ON audit.audit_logs;
CREATE POLICY p_audit_logs_insert ON audit.audit_logs
  FOR INSERT
  WITH CHECK (
    company_id IS NULL OR company_id = core.current_company_id()
  );

-- Ensure vats_owner owns schemas and objects when role exists
DO $$
DECLARE
  r RECORD;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vats_owner') THEN
    ALTER SCHEMA core OWNER TO vats_owner;
    ALTER SCHEMA identity OWNER TO vats_owner;
    ALTER SCHEMA audit OWNER TO vats_owner;
    ALTER SCHEMA jobs OWNER TO vats_owner;
    ALTER SCHEMA pgboss OWNER TO vats_owner;
    ALTER SCHEMA drizzle OWNER TO vats_owner;

    FOR r IN
      SELECT schemaname, tablename
      FROM pg_tables
      WHERE schemaname IN ('core', 'identity', 'audit', 'jobs', 'pgboss', 'drizzle')
    LOOP
      EXECUTE format('ALTER TABLE %I.%I OWNER TO vats_owner', r.schemaname, r.tablename);
    END LOOP;
  END IF;
END
$$;

-- Least-privilege grants for vats_api and vats_worker (when roles exist)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vats_api') THEN
    GRANT USAGE ON SCHEMA core, identity, audit, jobs, pgboss, drizzle TO vats_api;
    GRANT SELECT, INSERT, UPDATE, DELETE ON
      core.companies,
      core.branches,
      core.plants,
      core.system_settings,
      identity.users,
      identity.company_memberships,
      identity.roles,
      identity.permissions,
      identity.role_permissions,
      identity.user_role_assignments
    TO vats_api;

    -- Audit logs: append-only (SELECT + INSERT only, never UPDATE/DELETE)
    REVOKE ALL ON audit.audit_logs FROM vats_api;
    GRANT SELECT, INSERT ON audit.audit_logs TO vats_api;

    -- Jobs & health checks
    GRANT SELECT ON jobs.worker_heartbeats TO vats_api;
    GRANT SELECT, INSERT ON jobs.verification_executions TO vats_api;
    GRANT SELECT ON drizzle.__drizzle_migrations TO vats_api;

    -- pg-boss queue access for enqueuing jobs
    GRANT ALL PRIVILEGES ON SCHEMA pgboss TO vats_api;
    GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA pgboss TO vats_api;
    GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA pgboss TO vats_api;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vats_worker') THEN
    GRANT USAGE ON SCHEMA core, identity, audit, jobs, pgboss TO vats_worker;
    GRANT SELECT, INSERT, UPDATE, DELETE ON
      jobs.worker_heartbeats,
      jobs.verification_executions
    TO vats_worker;
    GRANT SELECT, INSERT ON audit.audit_logs TO vats_worker;
    GRANT ALL PRIVILEGES ON SCHEMA pgboss TO vats_worker;
    GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA pgboss TO vats_worker;
    GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA pgboss TO vats_worker;
  END IF;
END
$$;
`;

export async function applyRlsAndGrants(client: PoolClient): Promise<void> {
  await client.query(RLS_AND_GRANTS_SQL);
}
