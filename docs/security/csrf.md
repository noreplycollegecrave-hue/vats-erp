# CSRF Protection

- Synchronizer token + `Origin` allowlist verification (`createCsrfProtectionMiddleware`).
- State-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) require matching `X-CSRF-Token` header.
- Pre-authentication mutations validate HMAC-SHA256 signed `vats_csrf` tokens; authenticated mutations validate against the session's `csrf_token_hash` in `identity.sessions`.
