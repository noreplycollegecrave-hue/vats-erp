# Architectural Decision Records (ADRs)

## ADR-001: Modular Monolith over Microservices

- **Decision:** Single `pnpm` monorepo with `apps/web`, `apps/api`, and `apps/worker`.
- **Rationale:** Maintainable by a single developer initially while preserving clean module boundaries for future teams.

## ADR-002: Express.js + Drizzle ORM + node-postgres

- **Decision:** Use Express 5, Drizzle ORM, and `pg` instead of NestJS or Prisma.
- **Rationale:** Explicit SQL control, composite foreign keys, PostgreSQL RLS compatibility, and minimal framework overhead.

## ADR-003: PostgreSQL-Backed Queue (pg-boss) over Redis

- **Decision:** Use `pg-boss` for background jobs.
- **Rationale:** Eliminates Redis operational dependency while providing transactional job persistence and retries in PostgreSQL.

## ADR-004: Server-Side Sessions (Phase 2) over JWT

- **Decision:** Prepare architecture for HttpOnly server-side sessions in Phase 2; forbid JWT auth.
- **Rationale:** Immediate session revocation, MFA enforcement, and reduced token leakage risk for enterprise ERP.
