# Multi-Factor Authentication (TOTP & Recovery Codes)

```mermaid
sequenceDiagram
  participant U as User
  participant API as Express API
  participant DB as PostgreSQL

  U->>API: POST /api/v1/auth/reauthenticate
  U->>API: POST /api/v1/auth/mfa/setup
  API->>API: Generate TOTP secret + local QR DataURL + AES-256-GCM encrypt
  API->>DB: Save pending factor in identity.mfa_factors
  API-->>U: QR Code + manualEntryKey
  U->>API: POST /api/v1/auth/mfa/confirm (6-digit code)
  API->>DB: Activate factor + store 10 SHA-256 recovery codes
  API-->>U: Display 10 recovery codes once
```

```mermaid
flowchart LR
  Login["Password Verified"] --> Challenge["mfa_login Challenge (5m TTL)"]
  Challenge -->|"6-digit TOTP"| StepCheck{"timeStep > lastAcceptedTimeStep?"}
  StepCheck -->|"Yes"| Session["Create MFA Session"]
  StepCheck -->|"No (Replay)"| Reject["401 Rejected"]
  Challenge -->|"Recovery Code"| AtomicConsume["Consume Code Atomically"]
  AtomicConsume --> Session
```
