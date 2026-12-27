# Identity Database Schema

```mermaid
erDiagram
  USERS ||--o| USER_CREDENTIALS : has
  USERS ||--o{ COMPANY_MEMBERSHIPS : holds
  COMPANY_MEMBERSHIPS ||--o| EMPLOYEE_IDENTIFIERS : identified_by
  USERS ||--o{ SESSIONS : owns
  USERS ||--o{ MFA_FACTORS : enrolls
  USERS ||--o{ MFA_RECOVERY_CODES : holds
  USERS ||--o{ PASSWORD_RESET_TOKENS : requests
  USERS ||--o{ ACCOUNT_INVITATIONS : receives
  USERS ||--o{ AUTHENTICATION_CHALLENGES : solves
  USERS ||--o{ LOGIN_ATTEMPTS : logs
  USERS ||--o{ SECURITY_EVENTS : records
```

## Company Switching Flow

```mermaid
sequenceDiagram
  participant U as Authenticated User
  participant API as Express API
  participant DB as PostgreSQL

  U->>API: POST /api/v1/auth/switch-company { companyId }
  API->>DB: Verify active membership via get_user_active_memberships
  API->>DB: Rotate session_token_hash & csrf_token_hash + set active_company_id
  API-->>U: Set rotated cookies -> Clear TanStack Query cache
```
