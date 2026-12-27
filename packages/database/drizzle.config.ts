import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

const connectionString =
  process.env.MIGRATION_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgresql://vats_migrator:vats_migrator_dev_password@localhost:5432/vats_erp';

export default defineConfig({
  schema: './dist/schema/index.js',
  out: './migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: connectionString,
  },
  verbose: true,
  strict: true,
});
