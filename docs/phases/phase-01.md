# Phase 1 — Project Foundation and System Architecture

## Scope Delivered

- `pnpm` workspace monorepo (`apps/web`, `apps/api`, `apps/worker`, and 8 `packages/*`)
- Strict TypeScript, ESLint boundary rules, and Prettier formatting
- PostgreSQL 15 schema (`core`, `identity`, `audit`, `jobs`, `pgboss`) with Drizzle ORM & migrations
- Least-privilege PostgreSQL roles (`vats_migrator`, `vats_api`, `vats_worker`) and fail-closed RLS
- Express REST API (`/api/v1`) with Helmet, CORS, rate limiting, Zod validation, Pino logger, and OpenAPI/Swagger
- `pg-boss` background worker with heartbeat monitoring and idempotent verification job
- Local and S3 storage adapters
- Next.js App Router frontend with Phase 1 System Status screen
- Dockerfiles (`migrator`, `api`, `worker`, `web`), Docker Compose, Nginx reverse proxy, and GitHub Actions CI
- Phase 1.1 Hardening: `drizzle-orm` patched to `0.45.4`, `postcss`/`tinypool` overrides, `vats_owner` role separation, `pnpm db:backup` & `pnpm db:restore:test`, production endpoint restrictions, audit metadata sanitization, and full Docker Compose runtime verification via Colima
