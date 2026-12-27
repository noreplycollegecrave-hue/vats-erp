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

function resolvePgDumpBinary() {
  const candidates = [
    '/opt/homebrew/opt/postgresql@15/bin/pg_dump',
    '/opt/homebrew/opt/postgresql@16/bin/pg_dump',
    'pg_dump',
  ];
  for (const bin of candidates) {
    try {
      execFileSync(bin, ['--version'], { stdio: 'ignore' });
      return bin;
    } catch {
      continue;
    }
  }
  throw new Error('pg_dump binary not found. Install PostgreSQL client tools.');
}

function main() {
  const rawUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!rawUrl) {
    throw new Error('MIGRATION_DATABASE_URL or DATABASE_URL must be set');
  }

  const parsed = new URL(rawUrl);
  const dbName = parsed.pathname.replace(/^\//, '');
  const backupDir = path.resolve(process.cwd(), '.local-backups');
  fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });

  const now = new Date();
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '_');
  const outFile = path.join(backupDir, `${dbName}_${stamp}.dump`);

  const pgDump = resolvePgDumpBinary();
  execFileSync(
    pgDump,
    [
      '--format=custom',
      '--no-owner',
      '--no-privileges',
      '--host',
      parsed.hostname || 'localhost',
      '--port',
      parsed.port || '5432',
      '--username',
      decodeURIComponent(parsed.username),
      '--dbname',
      dbName,
      '--file',
      outFile,
    ],
    {
      stdio: 'inherit',
      env: {
        ...process.env,
        PGPASSWORD: decodeURIComponent(parsed.password),
      },
    },
  );

  fs.chmodSync(outFile, 0o600);
  console.log(`Backup created: ${path.relative(process.cwd(), outFile)}`);
}

main();
