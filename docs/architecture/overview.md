# System Architecture Overview

VATS ERP is a **Modular Monolith** built in a single `pnpm` workspace monorepo with strict separation between the Next.js frontend, Express.js REST API, `pg-boss` background worker, and PostgreSQL database.

```mermaid
flowchart LR
  Browser["Browser Client"] --> Nginx["Nginx Reverse Proxy (:8080)"]
  Nginx -->|"/"| Web["Next.js App Router (@vats/web :3000)"]
  Nginx -->|"/api/v1/*"| Api["Express REST API (@vats/api :4000)"]
  Web -->|"SSR / Rewrite /api/v1/*"| Api
  Api -->|"vats_api (RLS)"| Pg[("PostgreSQL 15 (:5432)")]
  Worker["pg-boss Worker (@vats/worker)"] -->|"vats_worker"| Pg
  Api -->|"Local / S3 Adapter"| Storage[("Private Object Storage")]
```

## API Request Lifecycle

```mermaid
sequenceDiagram
  participant C as Client
  participant M as Middleware (RequestID, Helmet, CORS, RateLimit)
  participant V as Zod Validator
  participant Auth as Authorization Policy
  participant S as Service & Transaction (RLS)
  participant DB as PostgreSQL

  C->>M: HTTP Request
  M->>V: Validate Params/Body
  V->>Auth: Evaluate Principal & Scope
  Auth->>S: Execute inside withTransaction(companyId)
  S->>DB: SET LOCAL app.current_company_id + SQL
  DB-->>S: Result
  S-->>C: Standard JSON Envelope { success, data, meta }
```
