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

ALTER TABLE identity.employee_identifiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.employee_identifiers NO FORCE ROW LEVEL SECURITY;

ALTER TABLE identity.account_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.account_invitations NO FORCE ROW LEVEL SECURITY;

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

-- Policies: identity.employee_identifiers
DROP POLICY IF EXISTS p_tenant_isolation_emp_id ON identity.employee_identifiers;
CREATE POLICY p_tenant_isolation_emp_id ON identity.employee_identifiers
  USING (company_id = core.current_company_id())
  WITH CHECK (company_id = core.current_company_id());

-- Policies: identity.account_invitations
DROP POLICY IF EXISTS p_tenant_isolation_invitations ON identity.account_invitations;
CREATE POLICY p_tenant_isolation_invitations ON identity.account_invitations
  USING (company_id = core.current_company_id())
  WITH CHECK (company_id = core.current_company_id());

-- Narrow SECURITY DEFINER functions for pre-company-context authentication
CREATE OR REPLACE FUNCTION identity.resolve_login_identity(
  p_company_code text,
  p_identifier text
)
RETURNS TABLE (
  user_id uuid,
  normalized_email text,
  display_name text,
  user_status text,
  locked_until timestamptz,
  failed_login_attempts integer,
  mfa_required boolean,
  password_hash text,
  must_change_password boolean,
  credential_version integer,
  resolved_company_id uuid
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = identity, core, pg_catalog
AS $$
  SELECT
    u.id AS user_id,
    u.normalized_email,
    u.display_name,
    u.status AS user_status,
    u.locked_until,
    u.failed_login_attempts,
    u.mfa_required,
    uc.password_hash,
    COALESCE(uc.must_change_password, false) AS must_change_password,
    COALESCE(uc.credential_version, 1) AS credential_version,
    c.id AS resolved_company_id
  FROM identity.users u
  LEFT JOIN identity.user_credentials uc ON uc.user_id = u.id
  LEFT JOIN core.companies c
    ON p_company_code IS NOT NULL
   AND LENGTH(TRIM(p_company_code)) > 0
   AND UPPER(c.company_code) = UPPER(TRIM(p_company_code))
   AND c.status = 'active'
  LEFT JOIN identity.company_memberships cm
    ON cm.user_id = u.id
   AND cm.company_id = c.id
  LEFT JOIN identity.employee_identifiers ei
    ON ei.membership_id = cm.id
   AND ei.company_id = c.id
   AND ei.status = 'active'
  WHERE (
    (
      p_company_code IS NOT NULL
      AND LENGTH(TRIM(p_company_code)) > 0
      AND c.id IS NOT NULL
      AND cm.id IS NOT NULL
      AND (
        ei.normalized_employee_code = UPPER(TRIM(p_identifier))
        OR u.normalized_email = LOWER(TRIM(p_identifier))
      )
    )
    OR (
      (p_company_code IS NULL OR LENGTH(TRIM(p_company_code)) = 0)
      AND u.normalized_email = LOWER(TRIM(p_identifier))
    )
  )
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION identity.get_user_active_memberships(p_user_id uuid)
RETURNS TABLE (
  membership_id uuid,
  company_id uuid,
  company_code text,
  company_name text,
  membership_status text,
  employee_code text,
  roles jsonb
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = identity, core, pg_catalog
AS $$
  SELECT
    cm.id AS membership_id,
    c.id AS company_id,
    c.company_code,
    c.display_name AS company_name,
    cm.status AS membership_status,
    ei.employee_code,
    COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'roleId', r.id,
            'roleCode', r.role_code,
            'roleName', r.name,
            'plantId', ura.plant_id,
            'validFrom', ura.valid_from,
            'validUntil', ura.valid_until,
            'permissions', COALESCE(
              (
                SELECT jsonb_agg(p.permission_code)
                FROM identity.role_permissions rp
                JOIN identity.permissions p ON p.id = rp.permission_id
                WHERE rp.role_id = r.id
              ),
              '[]'::jsonb
            )
          )
        )
        FROM identity.user_role_assignments ura
        JOIN identity.roles r ON r.id = ura.role_id AND r.status = 'active'
        WHERE ura.membership_id = cm.id
          AND ura.company_id = c.id
          AND ura.valid_from <= NOW()
          AND (ura.valid_until IS NULL OR ura.valid_until > NOW())
      ),
      '[]'::jsonb
    ) AS roles
  FROM identity.company_memberships cm
  JOIN core.companies c ON c.id = cm.company_id AND c.status = 'active'
  LEFT JOIN identity.employee_identifiers ei
    ON ei.membership_id = cm.id
   AND ei.company_id = c.id
   AND ei.status = 'active'
  WHERE cm.user_id = p_user_id
    AND cm.status = 'active'
  ORDER BY c.display_name ASC;
$$;

CREATE OR REPLACE FUNCTION identity.verify_invitation_token(p_token_hash text)
RETURNS TABLE (
  invitation_id uuid,
  user_id uuid,
  company_id uuid,
  membership_id uuid,
  company_code text,
  company_name text,
  normalized_email text,
  display_name text,
  user_status text,
  mfa_required boolean,
  expires_at timestamptz,
  accepted_at timestamptz,
  revoked_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = identity, core, pg_catalog
AS $$
  SELECT
    ai.id AS invitation_id,
    ai.user_id,
    ai.company_id,
    ai.membership_id,
    c.company_code,
    c.display_name AS company_name,
    u.normalized_email,
    u.display_name,
    u.status AS user_status,
    u.mfa_required,
    ai.expires_at,
    ai.accepted_at,
    ai.revoked_at
  FROM identity.account_invitations ai
  JOIN identity.users u ON u.id = ai.user_id
  JOIN core.companies c ON c.id = ai.company_id
  WHERE ai.invitation_token_hash = p_token_hash
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION identity.accept_invitation_atomic(p_token_hash text, p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = identity, core, pg_catalog
AS $$
DECLARE
  v_invitation_id uuid;
  v_membership_id uuid;
BEGIN
  UPDATE identity.account_invitations
  SET accepted_at = NOW()
  WHERE invitation_token_hash = p_token_hash
    AND user_id = p_user_id
    AND accepted_at IS NULL
    AND revoked_at IS NULL
    AND expires_at > NOW()
  RETURNING id, membership_id INTO v_invitation_id, v_membership_id;

  IF v_invitation_id IS NULL THEN
    RETURN false;
  END IF;

  UPDATE identity.company_memberships
  SET status = 'active', updated_at = NOW()
  WHERE id = v_membership_id;

  UPDATE identity.users
  SET status = 'active',
      email_verified_at = COALESCE(email_verified_at, NOW()),
      updated_at = NOW()
  WHERE id = p_user_id
    AND status = 'invited';

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION identity.resolve_login_identity(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION identity.get_user_active_memberships(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION identity.verify_invitation_token(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION identity.accept_invitation_atomic(text, uuid) FROM PUBLIC;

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

    ALTER FUNCTION identity.resolve_login_identity(text, text) OWNER TO vats_owner;
    ALTER FUNCTION identity.get_user_active_memberships(uuid) OWNER TO vats_owner;
    ALTER FUNCTION identity.verify_invitation_token(text) OWNER TO vats_owner;
    ALTER FUNCTION identity.accept_invitation_atomic(text, uuid) OWNER TO vats_owner;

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
      identity.user_role_assignments,
      identity.employee_identifiers,
      identity.user_credentials,
      identity.sessions,
      identity.login_attempts,
      identity.password_reset_tokens,
      identity.account_invitations,
      identity.mfa_factors,
      identity.mfa_recovery_codes,
      identity.authentication_challenges,
      identity.security_events
    TO vats_api;

    GRANT EXECUTE ON FUNCTION
      identity.resolve_login_identity(text, text),
      identity.get_user_active_memberships(uuid),
      identity.verify_invitation_token(text),
      identity.accept_invitation_atomic(text, uuid)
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
