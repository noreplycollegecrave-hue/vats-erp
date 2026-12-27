# Security Events & Audit Logging

- Authentication and authorization outcomes emit both `identity.security_events` (user-visible security timeline) and append-only `audit.audit_logs` records.
- Failed login attempts are persisted in `identity.login_attempts` with masked IP references (`/24` or `/48`) and hashed identifier references.
- Sensitive metadata keys (`password`, `token`, `secret`, `cookie`, `authorization`, `apiKey`) are redacted by `sanitizeAuditMetadata()` and Pino redaction rules.
