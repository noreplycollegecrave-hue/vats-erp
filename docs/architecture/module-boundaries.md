# Monorepo Package & Module Boundaries

## Workspace Dependency Graph

```mermaid
flowchart TD
  Web["@vats/web"] --> ApiClient["@vats/api-client"]
  Web --> UI["@vats/ui"]
  Web --> Contracts["@vats/contracts"]
  Web --> Validation["@vats/validation"]

  Api["@vats/api"] --> Database["@vats/database"]
  Api --> Config["@vats/config"]
  Api --> Logger["@vats/logger"]
  Api --> Contracts
  Api --> Validation

  Worker["@vats/worker"] --> Database
  Worker --> Config
  Worker --> Logger

  Database --> Config
  Database --> Contracts
  ApiClient --> Contracts
  ApiClient --> Validation
  Validation --> Contracts
```

## Boundary Enforcement

- ESLint `no-restricted-imports` prevents `@vats/web` from importing `@vats/database`, `@vats/config`, `@vats/logger`, `pg`, or `drizzle-orm`.
- All ERP business logic must live in `apps/api/src/modules/<module>/`, never in Next.js API routes or React components.
