import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const envPath = path.join(rootDir, '.env');
const examplePath = path.join(rootDir, '.env.example');

function main() {
  if (!fs.existsSync(examplePath)) {
    console.error('.env.example not found');
    process.exit(1);
  }

  if (fs.existsSync(envPath)) {
    console.log('.env already exists; skipping overwrite.');
  } else {
    let content = fs.readFileSync(examplePath, 'utf8');
    const devSessionSecret = crypto.randomBytes(32).toString('hex');
    content = content.replace(
      'SESSION_SECRET=replace-with-local-dev-secret-at-least-32-chars',
      `SESSION_SECRET=${devSessionSecret}`,
    );
    fs.writeFileSync(envPath, content, 'utf8');
    console.log('Created .env from .env.example with a generated local SESSION_SECRET.');
  }

  const localStorageDir = path.join(rootDir, '.local-storage');
  if (!fs.existsSync(localStorageDir)) {
    fs.mkdirSync(localStorageDir, { recursive: true });
    console.log('Created .local-storage directory.');
  }
}

main();
