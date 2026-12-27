# Session Management

```mermaid
stateDiagram-v2
  [*] --> Active: Login / MFA Verified
  Active --> Rotated: Company Switch / Reauth / Password Change
  Rotated --> Active: New Token Issued, Old Hash Replaced
  Active --> Revoked: Logout / Revoke Device / Password Reset
  Active --> Expired: Idle (30m) or Absolute (12h) Timeout
  Revoked --> [*]
  Expired --> [*]
```

- Session identifiers are 256-bit cryptographically random opaque tokens stored as SHA-256 digests in `identity.sessions`.
- Cookies are `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` + `__Host-` prefixed in production.
