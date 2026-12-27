# Tenant Isolation & Row-Level Security (RLS)

All tenant-scoped tables use `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY`.

```mermaid
flowchart LR
  Req["API Request"] --> Tx["withTransaction(pool, { tenantContext })"]
  Tx -->|"SELECT set_config('app.current_company_id', $1, true)"| PG["PostgreSQL Transaction"]
  PG -->|"RLS Policy: company_id = core.current_company_id()"| Rows["Only Target Company Rows"]
  PG -->|"COMMIT / ROLLBACK"| Reset["Local GUC Automatically Cleared"]
```

## Fail-Closed Guarantees

- When `app.current_company_id` is unset or empty, `core.current_company_id()` returns `NULL`.
- `company_id = NULL` evaluates to `UNKNOWN` (false), returning 0 rows on `SELECT` and rejecting `INSERT`/`UPDATE`/`DELETE`.
- `set_config(..., true)` is transaction-local (`is_local = true`), preventing context leakage across pooled connections.
- Composite foreign keys (`(company_id, branch_id)`, `(company_id, membership_id)`, `(company_id, role_id)`, `(company_id, plant_id)`) prevent cross-company relationships at the schema level.
