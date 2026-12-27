# Testing Strategy

- **Unit Tests (`pnpm test:unit`):** Vitest tests for environment validation, RBAC/ABAC evaluator, logger redaction, API error/response formatting, and local storage adapter.
- **Integration Tests (`pnpm test:integration`):** Real PostgreSQL (`vats_erp_test`) tests for RLS tenant isolation, composite FKs, transaction rollback, append-only audit logs, Supertest API endpoints, and `pg-boss` worker jobs/heartbeats.
- **End-to-End Tests (`pnpm test:e2e`):** Playwright tests verifying frontend-to-backend-to-worker flow and controlled outage recovery.
