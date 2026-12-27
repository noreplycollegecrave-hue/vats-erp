# Coding Standards

- Strict TypeScript across all workspaces (`strict`, `noImplicitAny`, `strictNullChecks`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`).
- No `any` types or unjustified `@ts-ignore` suppressions.
- ESLint (`eslint.config.mjs`) enforces import ordering, no-cycle, and frontend-backend boundaries.
- Prettier enforces consistent formatting (`pnpm format:check`).
