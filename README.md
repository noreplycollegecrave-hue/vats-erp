# VATS ERP

Enterprise Resource Planning system for **VATS Group** — supporting Steel Fabrication, Pre-Engineered Buildings (PEB), Structural Steel, Sandwich Panels, PUF/PIR, LGSF Manufacturing, Industrial Construction, and Project-Based Manufacturing.

## Technology Stack

- **Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS, Lucide React, TanStack Query, TanStack Table, React Hook Form, Zod
- **Backend:** Node.js, Express.js, TypeScript, REST APIs (`/api/v1`), Zod validation, OpenAPI 3.1 + Swagger UI
- **Database:** PostgreSQL 15, Drizzle ORM, Drizzle Kit, `node-postgres` (`pg`), Row-Level Security (RLS)
- **Worker & Storage:** PostgreSQL-backed `pg-boss` background worker, Local & AWS S3 storage adapters
- **Security:** Helmet, strict CORS allowlist, rate limiting, Pino structured logging with secret redaction, least-privilege DB roles
- **Testing:** Vitest, Supertest, Playwright, real PostgreSQL integration tests
- **Infrastructure:** Docker, Docker Compose, Nginx, GitHub Actions CI

## Architecture

VATS ERP is built as a **Modular Monolith** inside a single `pnpm` workspace monorepo:

- `apps/web` (`@vats/web`): Next.js App Router frontend (never imports `@vats/database` or server secrets)
- `apps/api` (`@vats/api`): Express REST API (source of truth for all ERP business logic)
- `apps/worker` (`@vats/worker`): PostgreSQL-backed background job worker (`pg-boss`)
- `packages/contracts`: Shared TypeScript interfaces & DTOs
- `packages/validation`: Shared Zod schemas
- `packages/api-client`: Browser-safe typed REST client
- `packages/config`: Server-side Zod environment configuration
- `packages/logger`: Pino structured logger with secret redaction
- `packages/database`: Drizzle schema, connection pool, transaction helpers, RLS policies, migrations, seeds
- `packages/ui`: Shared browser-safe UI utilities and design tokens
- `packages/typescript-config`: Shared strict TypeScript configurations

## Prerequisites

- **Node.js:** `>= 22.0.0` (Standardized on **Node.js 22 LTS** in `.nvmrc`, Docker, and CI; tested locally on Node.js `26.5.0`)
- **pnpm:** `>= 9.0.0` (Lockfile managed with pnpm `12.29.0`)
- **PostgreSQL 15+** (or Docker + Docker Compose)

## Installation & Local Setup

```bash
# 1. Install dependencies
pnpm install

# 2. Generate local .env and storage directories
pnpm setup:local

# 3. Start PostgreSQL (Docker or local PostgreSQL 15)
pnpm docker:db

# 4. Initialize roles & databases (if not using Docker initdb)
psql -d postgres -f infrastructure/postgres/init.sql

# 5. Apply migrations and RLS policies
pnpm db:migrate

# 6. Seed synthetic development data
pnpm db:seed
```

## Local Development Commands

```bash
pnpm dev          # Run web, api, and worker in parallel
pnpm dev:web      # Run Next.js frontend (port 3000)
pnpm dev:api      # Run Express API (port 4000)
pnpm dev:worker   # Run pg-boss background worker
```

## Database & Migration Commands

```bash
pnpm db:generate  # Generate Drizzle SQL migrations from schema
pnpm db:migrate   # Apply migrations + RLS policies with advisory lock
pnpm db:status    # Check applied migrations
pnpm db:seed      # Run idempotent synthetic development seed
pnpm db:studio    # Launch Drizzle Studio
pnpm db:backup    # Create timestamped pg_dump backup in .local-backups/
pnpm db:restore:test  # Restore latest backup into disposable *_test DB and verify RLS/tables
pnpm auth:bootstrap-admin --company <CODE> --name "<Name>" --email <email> --employee-id <EMP_ID>
pnpm auth:seed:dev        # Seed synthetic dev credentials (non-production only)
```

## Testing & Verification Commands

```bash
pnpm test:unit         # Run Vitest unit tests
pnpm test:integration  # Run PostgreSQL + Supertest + Worker integration tests
pnpm test:e2e          # Run Playwright E2E tests
pnpm test:coverage     # Run unit test coverage
pnpm lint              # Run ESLint across workspace
pnpm format:check      # Check Prettier formatting
pnpm typecheck         # Run strict TypeScript checks across all packages
pnpm build             # Build all packages and apps
pnpm verify            # Run full quality + test + build gate
```

## Docker Commands

```bash
pnpm docker:db    # Start PostgreSQL container only (Mode A: Host Development)
pnpm docker:up    # Start full stack: Postgres, API, Worker, Web, Nginx (Mode B)
pnpm docker:down  # Stop all containers
pnpm docker:logs  # Tail container logs
```

## Local URLs

- **Frontend (Direct):** `http://localhost:3000`
- **Backend API (Direct):** `http://localhost:4000/api/v1`
- **Swagger UI:** `http://localhost:4000/api/v1/docs`
- **OpenAPI Spec:** `http://localhost:4000/api/v1/openapi.json`
- **Nginx Reverse Proxy:** `http://localhost:8080`

## Troubleshooting

- **Missing `.env`:** Run `pnpm setup:local` to generate `.env` from `.env.example`.
- **PostgreSQL role errors:** Ensure `infrastructure/postgres/init.sql` has been executed on your PostgreSQL instance.
- **RLS policy error during manual queries:** Tenant-scoped tables fail closed when `app.current_company_id` is unset. Always use `withTransaction(pool, { tenantContext: { companyId } }, ...)`.
