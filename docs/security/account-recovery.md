# Account Recovery & Activation

```mermaid
flowchart LR
  Req["POST /auth/forgot-password"] --> Gen["Generic 200 Response"]
  Req --> Token["Generate 256-bit Token + Store SHA-256 Digest (15m TTL)"]
  Token --> Email["Queue auth.email.send via pg-boss"]
  Email --> Reset["POST /auth/reset-password"]
  Reset --> Revoke["Consume Token Atomically + Revoke All Sessions"]
```

```mermaid
sequenceDiagram
  participant Admin as Admin CLI
  participant DB as PostgreSQL
  participant Emp as Employee

  Admin->>DB: pnpm auth:bootstrap-admin (invited user + 24h token)
  Emp->>DB: POST /auth/invitations/verify
  Emp->>DB: POST /auth/invitations/accept (set Argon2id password)
  DB-->>Emp: Membership & User Activated -> Redirect /login
```
