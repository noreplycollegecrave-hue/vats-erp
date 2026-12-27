# Local Development Setup

## Mode A: Host Development (Recommended)

1. `pnpm install`
2. `pnpm setup:local`
3. Start PostgreSQL (`pnpm docker:db` or `brew services start postgresql@15`)
4. Initialize roles & DBs (`psql -d postgres -f infrastructure/postgres/init.sql`)
5. Run migrations (`pnpm db:migrate`)
6. Run synthetic seed (`pnpm db:seed`)
7. Start all apps (`pnpm dev`)
