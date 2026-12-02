import path from 'node:path';
import { configDefaults, defineConfig } from 'vitest/config';

// Integration tests read DATABASE_URL; CI sets it directly.
try {
  process.loadEnvFile('.env');
} catch {
  // no local .env
}

// The integration tests share one Postgres; on a busy CI runner a few took just over the 5 s
// default and failed with nothing broken. CI gets more room; locally the defaults stay.
const ON_CI = Boolean(process.env.CI);
const CI_TEST_MS = 20_000;
const CI_HOOK_MS = 30_000;

// Agent worktrees live under .claude/worktrees: their copies of the tests are not ours to run.
export default defineConfig({
  // The panel's `@/` imports, so its pure models can be tested from the root.
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'apps/web/src') } },
  test: {
    exclude: [...configDefaults.exclude, '.claude/**'],
    ...(ON_CI ? { testTimeout: CI_TEST_MS, hookTimeout: CI_HOOK_MS } : {}),
  },
});
