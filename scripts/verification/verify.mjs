import { execSync } from 'node:child_process';

const pnpmVersion = execSync('pnpm -v', { encoding: 'utf8' }).trim();
console.log(`Runtime verification: Node.js ${process.version}, pnpm ${pnpmVersion}`);

const steps = [
  { name: 'Format check', cmd: 'pnpm format:check' },
  { name: 'ESLint', cmd: 'pnpm lint' },
  { name: 'TypeScript typecheck', cmd: 'pnpm typecheck' },
  { name: 'Unit tests', cmd: 'pnpm test:unit' },
  { name: 'Integration tests', cmd: 'pnpm test:integration' },
  { name: 'Production builds', cmd: 'pnpm build' },
];

for (const step of steps) {
  console.log(`\n=== Running: ${step.name} ===`);
  execSync(step.cmd, { stdio: 'inherit' });
}

console.log('\nAll Phase 1 verification checks passed.');
