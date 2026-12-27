# Security Foundation

## Implemented in Phase 1

- **HTTP Hardening:** Helmet security headers, `x-powered-by` disabled, 1MB JSON body limits, 30s request timeouts.
- **CORS:** Strict origin allowlist (`CORS_ALLOWED_ORIGINS`); wildcard `*` with credentials is forbidden in production.
- **Rate Limiting:** Configurable window and max requests returning `429 RATE_LIMIT_EXCEEDED`.
- **Input & Output Validation:** Zod request validation returning `422 VALIDATION_ERROR`.
- **Secrets Redaction:** Pino redacts passwords, session IDs, cookies, authorization headers, API keys, and connection strings.
- **Error Handling:** Typed `AppError` hierarchy; raw PostgreSQL errors and stack traces are never returned to clients.

## Prepared for Phase 2

- Server-side session storage with HttpOnly cookies
- CSRF protection for cookie-authenticated mutations
- Password hashing, MFA, session rotation, and account lockout
