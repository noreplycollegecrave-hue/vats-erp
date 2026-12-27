# Database Migration Strategy

## Principles

1. All schema changes are version-controlled in `packages/database/migrations/`.
2. Never use `drizzle-kit push` in production.
3. Migrations run under `vats_migrator` using a PostgreSQL advisory lock (`pg_advisory_lock(74829103)`) so concurrent replicas never race.
4. `pnpm db:migrate` applies Drizzle SQL migrations followed by idempotent RLS and least-privilege grant policies.

## Commands

- `pnpm db:generate` — Generate SQL migration from Drizzle schema
- `pnpm db:migrate` — Apply pending migrations + RLS policies
- `pnpm db:status` — Inspect applied migrations

## Rollback / Forward-Recovery

- Prefer forward-recovery migrations for production data safety.
- Never drop production databases or run destructive `DROP` statements without explicit backup verification.

## Development Backup & Restore Verification

- `pnpm db:backup` creates a timestamped custom-format `pg_dump` archive in `.local-backups/` (gitignored, `0600` permissions, credentials excluded from logs).
- `pnpm db:restore:test` restores the latest backup exclusively into a disposable `*_test` database and verifies table counts and RLS enforcement.
- **Production DR Note:** Development backup/restore scripts verify logical dump/restore integrity; production disaster recovery will additionally require automated off-site encrypted backups, WAL archiving/PITR, and periodic restore drills.
