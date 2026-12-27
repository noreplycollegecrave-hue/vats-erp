# Authentication Architecture

```mermaid
sequenceDiagram
  participant U as Employee Browser
  participant API as Express API
  participant DB as PostgreSQL (SECURITY DEFINER + RLS)

  U->>API: GET /api/v1/auth/csrf
  API-->>U: vats_csrf cookie + token
  U->>API: POST /api/v1/auth/login (companyCode, identifier, password)
  API->>DB: identity.resolve_login_identity(companyCode, identifier)
  API->>API: Argon2id verifyPassword
  alt MFA Active
    API-->>U: nextStep: mfa_required + short-lived challengeToken
  else Multiple Companies
    API-->>U: partial_company_select session -> /select-company
  else Authenticated
    API-->>U: vats_sid HttpOnly cookie -> /dashboard
  end
```
