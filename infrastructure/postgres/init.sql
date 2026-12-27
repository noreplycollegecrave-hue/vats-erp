-- =============================================================================
-- VATS ERP — PostgreSQL Role & Database Initialization
-- Executed on fresh PostgreSQL container startup or local DB initialization.
-- =============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vats_owner') THEN
    CREATE ROLE vats_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vats_migrator') THEN
    CREATE ROLE vats_migrator WITH LOGIN PASSWORD 'vats_migrator_dev_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;

  GRANT vats_owner TO vats_migrator;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vats_api') THEN
    CREATE ROLE vats_api WITH LOGIN PASSWORD 'vats_api_dev_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vats_worker') THEN
    CREATE ROLE vats_worker WITH LOGIN PASSWORD 'vats_worker_dev_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
$$;

SELECT 'CREATE DATABASE vats_erp OWNER vats_owner'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'vats_erp')\gexec

SELECT 'CREATE DATABASE vats_erp_test OWNER vats_owner'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'vats_erp_test')\gexec

GRANT CONNECT ON DATABASE vats_erp TO vats_migrator, vats_api, vats_worker;
GRANT CONNECT ON DATABASE vats_erp_test TO vats_migrator, vats_api, vats_worker;
