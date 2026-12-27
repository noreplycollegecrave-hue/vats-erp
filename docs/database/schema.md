# Database Schema Foundation

## Schemas

- **Active in Phase 1:** `core`, `identity`, `audit`, `jobs`, `pgboss`
- **Reserved for Future Phases:** `sales`, `engineering`, `procurement`, `inventory`, `manufacturing`, `quality`, `logistics`, `finance`, `hrms`

## Global vs Tenant-Scoped Entities

- **Global Entities:** `identity.users`, `identity.permissions`, `identity.role_permissions`
- **Tenant-Scoped Entities (RLS Enforced):** `core.companies`, `core.branches`, `core.plants`, `core.system_settings`, `identity.company_memberships`, `identity.roles`, `identity.user_role_assignments`, `audit.audit_logs`

## Entity Relationships

```mermaid
erDiagram
  COMPANIES ||--o{ BRANCHES : has
  COMPANIES ||--o{ PLANTS : owns
  BRANCHES ||--o{ PLANTS : groups
  COMPANIES ||--o{ COMPANY_MEMBERSHIPS : has
  USERS ||--o{ COMPANY_MEMBERSHIPS : joins
  COMPANIES ||--o{ ROLES : defines
  ROLES ||--o{ ROLE_PERMISSIONS : grants
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : mapped_in
  COMPANY_MEMBERSHIPS ||--o{ USER_ROLE_ASSIGNMENTS : receives
  ROLES ||--o{ USER_ROLE_ASSIGNMENTS : assigned_as
  PLANTS ||--o{ USER_ROLE_ASSIGNMENTS : scopes
```
