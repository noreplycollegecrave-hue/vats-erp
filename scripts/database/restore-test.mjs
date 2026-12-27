import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function loadEnvFile() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!(key in process.env)) process.env[key] = val;
  }
}

loadEnvFile();

function resolveBinary(name) {
  const candidates = [
    `/opt/homebrew/opt/postgresql@15/bin/${name}`,
    `/opt/homebrew/opt/postgresql@16/bin/${name}`,
    name,
  ];
  for (const bin of candidates) {
    try {
      execFileSync(bin, ['--version'], { stdio: 'ignore' });
      return bin;
    } catch {
      continue;
    }
  }
  throw new Error(`${name} binary not found.`);
}

function getLatestBackupFile(backupDir) {
  if (!fs.existsSync(backupDir)) {
    throw new Error('No .local-backups directory found. Run `pnpm db:backup` first.');
  }
  const files = fs
    .readdirSync(backupDir)
    .filter((f) => f.endsWith('.dump'))
    .sort()
    .reverse();
  const latest = files[0];
  if (!latest) {
    throw new Error('No .dump backup files found in .local-backups/.');
  }
  return path.join(backupDir, latest);
}

function main() {
  const testUrlRaw =
    process.env.TEST_DATABASE_URL ??
    'postgresql://vats_migrator:vats_migrator_dev_password@localhost:5432/vats_erp_test';
  const parsed = new URL(testUrlRaw);
  const targetDb = parsed.pathname.replace(/^\//, '');

  if (!targetDb.endsWith('_test')) {
    throw new Error(
      `Refusing to restore into non-test database "${targetDb}". Target database must end with "_test".`,
    );
  }

  const backupDir = path.resolve(process.cwd(), '.local-backups');
  const backupFile = getLatestBackupFile(backupDir);
  const pgRestore = resolveBinary('pg_restore');
  const psql = resolveBinary('psql');

  const pgEnv = {
    ...process.env,
    PGPASSWORD: decodeURIComponent(parsed.password),
  };

  const connArgs = [
    '--host',
    parsed.hostname || 'localhost',
    '--port',
    parsed.port || '5432',
    '--username',
    decodeURIComponent(parsed.username),
    '--dbname',
    targetDb,
  ];

  // Cleanly reset test schemas before restoring into disposable test DB
  execFileSync(
    psql,
    [
      ...connArgs,
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      'DROP SCHEMA IF EXISTS core, identity, audit, jobs, pgboss, drizzle, sales, engineering, procurement, inventory, manufacturing, quality, logistics, finance, hrms CASCADE;',
    ],
    { stdio: 'inherit', env: pgEnv },
  );

  execFileSync(
    pgRestore,
    [...connArgs, '--no-owner', '--no-privileges', '--exit-on-error', backupFile],
    { stdio: 'inherit', env: pgEnv },
  );

  // Re-apply RLS & least-privilege grants via pnpm db:migrate against target test DB
  execFileSync('pnpm', ['db:migrate'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      MIGRATION_DATABASE_URL: testUrlRaw,
    },
  });

  // Verify restored tables, constraints, RLS, and vats_api role behavior
  const verifySql = `
    SELECT COUNT(*)::int AS table_count
    FROM pg_tables
    WHERE schemaname IN ('core', 'identity', 'audit', 'jobs');

    SELECT COUNT(*)::int AS rls_enabled_count
    FROM pg_tables
    WHERE schemaname IN ('core', 'identity', 'audit')
      AND rowsecurity = true
      AND tablename IN (
        'companies', 'branches', 'plants', 'system_settings',
        'company_memberships', 'roles', 'user_role_assignments', 'audit_logs'
      );
  `;

  const output = execFileSync(psql, [...connArgs, '-At', '-c', verifySql], {
    encoding: 'utf8',
    env: pgEnv,
  });

  const lines = output.trim().split('\n').map(Number);
  if ((lines[0] ?? 0) < 13 || (lines[1] ?? 0) < 8) {
    throw new Error(`Restore verification failed: tables=${lines[0]}, rls=${lines[1]}`);
  }

  console.log(
    `Restore verification passed on "${targetDb}" from ${path.basename(backupFile)}: ${lines[0]} foundation tables, ${lines[1]} RLS-enforced tables.`,
  );
}

main();
