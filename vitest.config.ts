import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const workspaceAliases = {
  '@vats/config': path.resolve(__dirname, 'packages/config/src/index.ts'),
  '@vats/contracts': path.resolve(__dirname, 'packages/contracts/src/index.ts'),
  '@vats/validation': path.resolve(__dirname, 'packages/validation/src/index.ts'),
  '@vats/logger': path.resolve(__dirname, 'packages/logger/src/index.ts'),
  '@vats/database': path.resolve(__dirname, 'packages/database/src/index.ts'),
  '@vats/api-client': path.resolve(__dirname, 'packages/api-client/src/index.ts'),
  '@vats/ui': path.resolve(__dirname, 'packages/ui/src/index.ts'),
  'pg-boss': path.resolve(__dirname, 'apps/worker/node_modules/pg-boss'),
  otpauth: path.resolve(__dirname, 'apps/api/node_modules/otpauth'),
};

export default defineConfig({
  resolve: {
    alias: workspaceAliases,
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['tests/unit/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          include: ['tests/integration/**/*.test.ts'],
          environment: 'node',
          testTimeout: 20000,
          hookTimeout: 20000,
          fileParallelism: false,
        },
      },
    ],
  },
});
