# Docker & Container Deployment

## Docker Network Architecture

```mermaid
flowchart LR
  Host["Host :8080"] --> Nginx["nginx (:8080)"]
  Nginx -->|"/"| Web["web (:3000)"]
  Nginx -->|"/api/v1/*"| Api["api (:4000)"]
  Api --> PG[("postgres (:5432)")]
  Worker["worker"] --> PG
```

## Worker Processing Flow

```mermaid
sequenceDiagram
  participant Web as Next.js UI
  participant Api as Express API
  participant PG as PostgreSQL (pgboss + jobs)
  participant W as @vats/worker

  Web->>Api: POST /api/v1/system/verification-job
  Api->>PG: Enqueue system.verification.ping (singletonKey)
  W->>PG: Poll & claim job
  W->>PG: INSERT INTO jobs.verification_executions ON CONFLICT DO NOTHING
  W->>PG: Upsert jobs.worker_heartbeats
```

## Running Full Stack in Docker (Mode B)

```bash
pnpm docker:up
pnpm docker:logs
pnpm docker:down
```
