import { execFileSync } from 'node:child_process';
import { TEST_DATABASE_URL } from './test-env.js';

/**
 * Applies the migrations to the test database once, before any test file runs.
 * The tests then run against the same schema the app runs against in production,
 * not a hand-made approximation of it.
 */
export default function setup(): void {
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: 'inherit',
  });
}
