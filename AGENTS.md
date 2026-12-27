# AGENTS.md — AI-Assisted Development Guide for VATS ERP

**Mandatory:** Future AI coding agents must read this file before implementing any subsequent phase (Phases 2–38).

## 1. Project Identity & Purpose

- **Project:** VATS ERP (Enterprise Resource Planning for VATS Group)
- **Architecture:** Modular Monolith in a single `pnpm` workspace monorepo.
- **Current Foundation:** Phase 1 establishes the monorepo, TypeScript strictness, Express API, Next.js App Router frontend, PostgreSQL + Drizzle + RLS, pg-boss worker, storage adapters, and CI/testing gates.

## 2. Finalized Technology Stack (Do Not Replace)

- **Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS, shadcn/ui, Lucide React, TanStack Query, TanStack Table, React Hook Form, Zod.
- **Backend:** Node.js, Express.js, TypeScript, REST APIs (`/api/v1`), Zod, Swagger/OpenAPI.
- **Database:** PostgreSQL, Drizzle ORM, Drizzle Kit, `node-postgres` (`pg`), Row-Level Security (RLS).
- **Worker:** `pg-boss` (PostgreSQL-backed; **do not** introduce Redis).
- **Forbidden Technologies:** NestJS, Prisma ORM, MongoDB, Firebase, Redis, Kubernetes, Microservices, JWT-based authentication, Next.js API routes for ERP business logic.

## 3. Architectural & Module Boundaries

- **Frontend-Backend Boundary:** `apps/web` must **never** import `@vats/database`, `@vats/config`, `@vats/logger`, `pg`, or `drizzle-orm` (enforced by ESLint `no-restricted-imports`).
- **Source of Truth:** All ERP business logic lives in `apps/api/src/modules/<module-name>/`.
- **Module Structure Convention:**
  ```
  module-name/
  ├── module.routes.ts
  ├── module.controller.ts
  ├── module.service.ts
  ├── module.repository.ts
  ├── module.schema.ts
  ├── module.policy.ts
  ├── module.types.ts
  └── module.test.ts
  ```
- **API Response Format:** Always use `sendSuccess()`, `sendError()`, and `sendNoContent()` from `apps/api/src/common/responses/api-response.ts`.

## 4. TypeScript & Code Quality Rules

- Strict TypeScript flags (`strict`, `noImplicitAny`, `strictNullChecks`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `useUnknownInCatchVariables`) are mandatory.
- Never use `any`. Never suppress TypeScript errors without explicit justification.
- Preserve existing working functionality and unrelated code/comments.

## 5. Database, Tenant Isolation & Audit Rules

- **Migrations:** Always generate versioned SQL via `pnpm db:generate` and apply via `pnpm db:migrate`. Never use `drizzle-kit push` in production.
- **Monetary & Quantity Types:** Always use PostgreSQL `NUMERIC` (never floating-point types).
- **Timestamps:** Store UTC (`withTimezone: true`), display in `Asia/Kolkata`.
- **Tenant Isolation (RLS):** All tenant-scoped queries must run inside `withTransaction(pool, { tenantContext: { companyId, actorUserId } }, ...)` so `app.current_company_id` is set transaction-locally. Never trust `company_id` or role headers from browser clients.
- **Audit Logging:** `audit.audit_logs` is append-only for runtime roles (`vats_api`, `vats_worker`). Never grant `UPDATE` or `DELETE` on `audit.audit_logs`.

## 6. Security & Testing Standards

- Never log passwords, session IDs, cookies, authorization headers, API keys, or secret env vars.
- All new features require unit tests, real PostgreSQL integration tests (against `*_test` DB), and Playwright E2E tests where UI is affected.
- Run `pnpm verify` before completing any phase.
