# Authorization Foundation

VATS ERP uses **deny-by-default** RBAC + ABAC evaluation in `apps/api/src/security/authorization/`:

- `requireAuthentication()` — rejects unauthenticated requests (`401`).
- `requireCompanyScope()` — verifies active company membership (`400`/`403`).
- `requirePermission(code)` — evaluates `evaluateAuthorization()` checking:
  - Active principal status
  - Active company membership
  - Matching company and plant scope
  - Validity period (`validFrom <= now < validUntil`)
  - Optional resource ownership
