# Phase 2 — Authentication and Identity Management

## Summary

Phase 2 implements enterprise server-side authentication, Argon2id password hashing, TOTP MFA with recovery codes, PostgreSQL-backed HttpOnly sessions, CSRF protection, multi-company selection/switching, account activation, password recovery, Mailpit/worker email notifications, and initial admin CLI provisioning.

## Authentication Authorization Flow

```mermaid
flowchart TD
  Req["Browser Request"] --> Cookie["HttpOnly Session Cookie (vats_sid)"]
  Cookie --> SessionMW["createSessionAuthMiddleware"]
  SessionMW -->|"Valid & Active"| Principal["Resolve Principal + Memberships + Roles"]
  SessionMW -->|"Expired/Revoked/Missing"| Anon["Anonymous Context"]
  Principal --> CSRF["createCsrfProtectionMiddleware"]
  CSRF --> Route["Protected Route / Auth Policy"]
  Route --> DB["withTransaction(pool, { tenantContext: { companyId } })"]
```
